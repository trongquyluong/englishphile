import { execFile } from "node:child_process";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { promisify } from "node:util";

import { expect, it } from "vitest";

import { readCanonicalListeningSnapshot } from "@/lib/listening-review/snapshot";

const execFileAsync = promisify(execFile);
const repositoryRoot = process.cwd();
const packDirectory = "content-packs/phase2-listening-pilot-001";
const packFiles = ["manifest.json", "01-listening-mcq.json", "02-listening-short-answer.json"];
const routeEntries = [
  "admin/listening-review/page",
  "admin/listening-review/[sessionId]/page",
  "api/admin/listening-review/registry/[sessionId]/route",
];

function isNativeEvidenceDependency(file: string): boolean {
  const normalized = file.replaceAll("\\", "/");
  return normalized.includes("/node_modules/sharp/") || normalized.includes("/node_modules/@img/sharp-");
}

it("recognizes native evidence dependencies in Windows-formatted Next trace paths", () => {
  expect(isNativeEvidenceDependency(String.raw`..\node_modules\sharp\build\Release\sharp.node`)).toBe(true);
});

// Only platform mechanics survive. No application/provider credentials or env
// files enter this build, and the only database target is unreachable loopback.
function buildEnvironment(): NodeJS.ProcessEnv {
  const environment: NodeJS.ProcessEnv = { NODE_ENV: "production" };
  for (const name of ["PATH", "Path", "SystemRoot", "WINDIR", "TEMP", "TMP", "COMSPEC", "PATHEXT"]) {
    if (process.env[name] !== undefined) environment[name] = process.env[name];
  }
  return {
    ...environment,
    NODE_ENV: "production",
    NEXT_TELEMETRY_DISABLED: "1",
    DATABASE_URL: "postgresql://synthetic:synthetic@127.0.0.1:1/synthetic?connect_timeout=1",
    DIRECT_URL: "postgresql://synthetic:synthetic@127.0.0.1:1/synthetic?connect_timeout=1",
    SESSION_SECRET: "artifact-test-synthetic-session-secret-only",
    LISTENING_REVIEW_WORKFLOW_ENABLED: "0",
  };
}

it("packages the canonical Listening snapshot at each review consumer filesystem path", async () => {
  // Removing a tracing include must fail here even while the source pack exists.
  const temporaryRoot = await fs.mkdtemp(path.join(os.tmpdir(), "englishphile-listening-artifact-"));
  const buildRoot = path.join(temporaryRoot, "application");
  try {
    await fs.mkdir(buildRoot);
    for (const input of ["src", "public", "scripts", "package.json", "tsconfig.json", "next-env.d.ts", "next.config.ts", "postcss.config.mjs"]) {
      await fs.cp(path.join(repositoryRoot, input), path.join(buildRoot, input), {
        recursive: true,
        filter: (sourcePath) => !path.basename(sourcePath).startsWith(".env"),
      });
    }
    // The default compiler requires a physical dependency tree inside its root.
    // Copy installed packages only; exclude environment files and local cache.
    if (process.platform === "win32") {
      try {
        await execFileAsync("robocopy.exe", [path.join(repositoryRoot, "node_modules"), path.join(buildRoot, "node_modules"),
          "/E", "/R:0", "/W:0", "/MT:16", "/XJ", "/XF", ".env*", "/XD", ".cache", "/NFL", "/NDL", "/NJH", "/NJS", "/NP"], {
          env: buildEnvironment(), maxBuffer: 1024 * 1024,
        });
      } catch (error) {
        const code = (error as { code?: unknown }).code;
        // Robocopy reports successful copies with differences using 1..7.
        if (typeof code !== "number" || code > 7) throw new Error("Isolated dependency copy failed.");
      }
    } else {
      await fs.cp(path.join(repositoryRoot, "node_modules"), path.join(buildRoot, "node_modules"), {
        recursive: true,
        filter: (sourcePath) => !path.basename(sourcePath).startsWith(".env") && path.basename(sourcePath) !== ".cache",
      });
    }
    await fs.mkdir(path.join(buildRoot, packDirectory), { recursive: true });
    for (const file of packFiles) {
      await fs.copyFile(path.join(repositoryRoot, packDirectory, file), path.join(buildRoot, packDirectory, file));
    }
    const unrelatedPack = path.join(buildRoot, "content-packs", "artifact-unrelated-pack");
    await fs.mkdir(unrelatedPack, { recursive: true });
    await fs.writeFile(path.join(unrelatedPack, "manifest.json"), "{}\n");
    const fontFixture = path.join(buildRoot, "font-responses.cjs");
    await fs.writeFile(fontFixture, `module.exports = ${JSON.stringify(Object.fromEntries(
      [["Lexend", "optional"], ["Geist Mono", "swap"]].map(([family, display]) => [
        `https://fonts.googleapis.com/css2?family=${family.replaceAll(" ", "+")}:wght@100..900&display=${display}`,
        `/* latin */\n@font-face { font-family: "${family}"; src: local("Arial"); font-weight: 100 900; }`,
      ]),
    ))};\n`);
    const environment = { ...buildEnvironment(), NEXT_FONT_GOOGLE_MOCKED_RESPONSES: fontFixture };
    await execFileAsync(process.execPath, [path.join(buildRoot, "node_modules/next/dist/bin/next"), "build"], {
      cwd: buildRoot,
      env: environment,
      maxBuffer: 4 * 1024 * 1024,
      timeout: 240_000,
    });

    const actions = JSON.parse(await fs.readFile(path.join(buildRoot, ".next/server/server-reference-manifest.json"), "utf8"));
    expect(Object.values(actions.node).some((action) =>
      Object.keys((action as { workers: Record<string, unknown> }).workers).some((worker) => worker.includes("admin/listening-review")),
    )).toBe(true);

    for (const [index, entry] of routeEntries.entries()) {
      const tracePath = path.join(buildRoot, `.next/server/app/${entry}.js.nft.json`);
      const trace = JSON.parse(await fs.readFile(tracePath, "utf8")) as { version: number; files: string[] };
      expect(trace.version).toBe(1);
      if (entry === "admin/listening-review/[sessionId]/page") {
        // The detail page only renders review state. Evidence inspection and
        // upload actions must be independently packaged, otherwise native
        // image validation is traced into the RSC render artifact.
        expect(trace.files.some(isNativeEvidenceDependency), "detail render artifact must not trace native evidence dependencies").toBe(false);
      }
      const artifactRoot = path.join(temporaryRoot, `function-${index}`);
      await fs.mkdir(artifactRoot);
      const packagedEntry = path.join(artifactRoot, `.next/server/app/${entry}.js`);
      await fs.mkdir(path.dirname(packagedEntry), { recursive: true });
      await fs.copyFile(tracePath.slice(0, -".nft.json".length), packagedEntry);
      // The artifact contains only files selected by Next's real route trace.
      // Never supplement it with source-pack copies after tracing.
      const packagedPackFiles: string[] = [];
      for (const relativeFile of trace.files) {
        const sourcePath = path.resolve(path.dirname(tracePath), relativeFile);
        let artifactPath = path.relative(buildRoot, sourcePath);
        if (artifactPath.startsWith(`..${path.sep}`)) {
          const dependencyPath = path.relative(path.join(repositoryRoot, "node_modules"), sourcePath);
          if (dependencyPath.startsWith(`..${path.sep}`) || path.isAbsolute(dependencyPath)) {
            throw new Error("Route trace references an unexpected external input.");
          }
          artifactPath = path.join("node_modules", dependencyPath);
        }
        const destination = path.join(artifactRoot, artifactPath);
        // Materialize directory entries and copy individually traced files.
        if ((await fs.stat(sourcePath)).isDirectory()) {
          await fs.mkdir(destination, { recursive: true });
          continue;
        }
        await fs.mkdir(path.dirname(destination), { recursive: true });
        await fs.copyFile(sourcePath, destination);
        if (artifactPath.replaceAll(path.sep, "/").startsWith("content-packs/")) {
          packagedPackFiles.push(artifactPath.replaceAll(path.sep, "/"));
        }
      }
      for (const file of packFiles) {
        const runtimePath = path.join(artifactRoot, packDirectory, file);
        // Failure output includes only the missing path / ENOENT, not contents.
        await fs.access(runtimePath, fs.constants.R_OK);
      }
      expect(packagedPackFiles.sort()).toEqual(packFiles.map((file) => `${packDirectory}/${file}`).sort());
      const snapshot = await readCanonicalListeningSnapshot({ rootDir: artifactRoot, gitCommitSha: "a".repeat(40) });
      expect(snapshot.packId).toBe("phase2-listening-pilot-001");
      expect(snapshot.questions).toHaveLength(8);
      console.info(`Artifact verified: ${entry}; 3 canonical files readable; 8 snapshot questions; no unrelated content packs.`);
    }
    for (const entry of [
      "admin/page",
      "api/admin/listening-review/evidence/[evidenceId]/route",
      "api/admin/listening-review/evidence/upload/route",
    ]) {
      const trace = JSON.parse(await fs.readFile(path.join(buildRoot, `.next/server/app/${entry}.js.nft.json`), "utf8")) as { files: string[] };
      expect(trace.files.filter((file) => file.includes("phase2-listening-pilot-001")), `${entry} must exclude the canonical pack`).toEqual([]);
    }
  } finally {
    // Only this test-created absolute temp directory is removed.
    if (!path.isAbsolute(temporaryRoot) || path.dirname(temporaryRoot) !== path.resolve(os.tmpdir())
      || !path.basename(temporaryRoot).startsWith("englishphile-listening-artifact-")) {
      throw new Error("Unsafe temporary cleanup target.");
    }
    await fs.rm(temporaryRoot, { recursive: true, force: true });
  }
}, 300_000);
