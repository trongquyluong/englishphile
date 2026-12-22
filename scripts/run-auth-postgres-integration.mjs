#!/usr/bin/env node

import { spawn } from "node:child_process";
import { access, mkdtemp, readFile, readdir, rm, writeFile } from "node:fs/promises";
import { createServer } from "node:net";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const loopbackAddress = "127.0.0.1";
const disposableConfirmation = "I_CONFIRM_THIS_IS_A_DISPOSABLE_AUTH_TEST_DATABASE";
const expectedPgliteVersion = "0.4.3";
const expectedSocketVersion = "0.1.3";
const expectedPgVersion = "8.16.3";
const repositoryRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const migrationDirectory = path.join(repositoryRoot, "prisma", "migrations");
const vitestCli = path.join(repositoryRoot, "node_modules", "vitest", "vitest.mjs");
const integrationTest = "src/lib/auth/email-auth.postgres.test.ts";

let ownedServer = null;
let activeChild = null;
let reportDirectory = null;

async function findRandomLoopbackPort() {
  const reservation = createServer();
  await new Promise((resolve, reject) => {
    reservation.once("error", reject);
    reservation.listen(0, loopbackAddress, resolve);
  });
  const address = reservation.address();
  if (!address || typeof address === "string") {
    reservation.close();
    throw new Error("Port reservation failed.");
  }
  await new Promise((resolve, reject) => reservation.close((error) => (error ? reject(error) : resolve())));
  return address.port;
}

async function resolvePinnedPgliteServer() {
  const pathEntries = (process.env.PATH ?? "").split(path.delimiter).filter(Boolean);
  for (const binDirectory of pathEntries) {
    const packageRoot = path.resolve(binDirectory, "..");
    const socketRoot = path.join(packageRoot, "@electric-sql", "pglite-socket");
    const serverScript = path.join(socketRoot, "dist", "scripts", "server.js");
    try {
      await access(serverScript);
      const [socketPkg, pglitePkg, pgPkg] = await Promise.all([
        readFile(path.join(socketRoot, "package.json"), "utf8").then(JSON.parse),
        readFile(path.join(packageRoot, "@electric-sql", "pglite", "package.json"), "utf8").then(JSON.parse),
        readFile(path.join(packageRoot, "pg", "package.json"), "utf8").then(JSON.parse),
      ]);
      if (
        socketPkg.version !== expectedSocketVersion ||
        pglitePkg.version !== expectedPgliteVersion ||
        pgPkg.version !== expectedPgVersion
      ) {
        continue;
      }
      const pgModule = await import(pathToFileURL(path.join(packageRoot, "pg", "lib", "index.js")).href);
      const PgClient = pgModule.Client ?? pgModule.default?.Client;
      if (typeof PgClient !== "function") continue;
      return { serverScript, PgClient };
    } catch {
      // keep scanning PATH
    }
  }
  throw new Error(
    "Pinned PGlite packages not found on PATH. Run via: npx --yes -p @electric-sql/pglite@0.4.3 -p @electric-sql/pglite-socket@0.1.3 -p pg@8.16.3 -- node scripts/run-auth-postgres-integration.mjs",
  );
}

async function stopOwnedChild(child) {
  if (!child || child.exitCode !== null || child.signalCode !== null) return;
  child.kill("SIGTERM");
  await Promise.race([
    new Promise((resolve) => child.once("exit", resolve)),
    new Promise((resolve) => setTimeout(resolve, 3_000)),
  ]);
  if (child.exitCode === null && child.signalCode === null) {
    child.kill("SIGKILL");
  }
}

async function startOwnedPglite(serverScript, port) {
  let stdout = "";
  const child = spawn(
    process.execPath,
    [serverScript, "--db=memory://", `--host=${loopbackAddress}`, `--port=${port}`, "--max-connections=10"],
    { cwd: repositoryRoot, stdio: ["ignore", "pipe", "pipe"], windowsHide: true },
  );
  child.stdout.on("data", (chunk) => {
    stdout += chunk.toString("utf8");
  });
  await new Promise((resolve, reject) => {
    child.once("spawn", resolve);
    child.once("error", reject);
  });
  const deadline = Date.now() + 15_000;
  while (Date.now() < deadline) {
    if (child.exitCode !== null) throw new Error("Disposable PGlite exited unexpectedly.");
    if (stdout.includes("PGlite database initialized") && stdout.includes("PGLiteSocketServer listening")) {
      return child;
    }
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
  throw new Error("Disposable PGlite did not become ready in time.");
}

async function applyMigrationChain(databaseUrl, PgClient) {
  const entries = await readdir(migrationDirectory, { withFileTypes: true });
  const dirs = entries.filter((entry) => entry.isDirectory()).map((entry) => entry.name).sort();
  const client = new PgClient({ connectionString: databaseUrl, ssl: false });
  await client.connect();
  try {
    for (const dir of dirs) {
      const sql = await readFile(path.join(migrationDirectory, dir, "migration.sql"), "utf8");
      await client.query(sql);
    }
  } finally {
    await client.end().catch(() => undefined);
  }
  console.log(`Applied ${dirs.length} migrations on disposable PGlite.`);
}

async function run() {
  const port = await findRandomLoopbackPort();
  const { serverScript, PgClient } = await resolvePinnedPgliteServer();
  const target = new URL("postgresql://integration:integration@127.0.0.1/postgres");
  target.port = String(port);
  target.searchParams.set("sslmode", "disable");
  target.searchParams.set("connection_limit", "1");
  const databaseUrl = target.toString();

  try {
    ownedServer = await startOwnedPglite(serverScript, port);
    await applyMigrationChain(databaseUrl, PgClient);

    reportDirectory = await mkdtemp(path.join(tmpdir(), "englishphile-auth-integration-"));
    const configFile = path.join(reportDirectory, "vitest.config.mjs");
    const setupFile = path.join(reportDirectory, "vitest.setup.mjs");
    await writeFile(
      setupFile,
      [
        `process.env.DATABASE_URL = ${JSON.stringify(databaseUrl)};`,
        `process.env.DIRECT_URL = ${JSON.stringify(databaseUrl)};`,
        'process.env.RUN_AUTH_POSTGRES_INTEGRATION = "1";',
        `process.env.CONFIRM_DISPOSABLE_AUTH_DATABASE = ${JSON.stringify(disposableConfirmation)};`,
        'process.env.NODE_ENV = "test";',
        "",
      ].join("\n"),
      "utf8",
    );
    const integrationConfig = {
      test: {
        globals: true,
        environment: "node",
        include: [integrationTest],
        pool: "forks",
        setupFiles: [setupFile],
      },
      resolve: { alias: { "@": path.join(repositoryRoot, "src") } },
    };
    await writeFile(configFile, `export default ${JSON.stringify(integrationConfig)};\n`, "utf8");

    const exitCode = await new Promise((resolve, reject) => {
      const child = spawn(process.execPath, [vitestCli, "run", integrationTest, `--config=${configFile}`], {
        cwd: repositoryRoot,
        env: {
          ...process.env,
          DATABASE_URL: databaseUrl,
          DIRECT_URL: databaseUrl,
          RUN_AUTH_POSTGRES_INTEGRATION: "1",
          CONFIRM_DISPOSABLE_AUTH_DATABASE: disposableConfirmation,
          NODE_ENV: "test",
        },
        stdio: "inherit",
        windowsHide: true,
      });
      activeChild = child;
      child.once("error", reject);
      child.once("close", (code) => {
        activeChild = null;
        resolve(code ?? 1);
      });
    });

    if (exitCode !== 0) {
      process.exitCode = exitCode;
    }
  } finally {
    await stopOwnedChild(activeChild);
    await stopOwnedChild(ownedServer);
    if (reportDirectory) {
      await rm(reportDirectory, { recursive: true, force: true }).catch(() => undefined);
    }
  }
}

run().catch((error) => {
  console.error(error instanceof Error ? error.message : "Auth PostgreSQL integration failed.");
  process.exitCode = 1;
});
