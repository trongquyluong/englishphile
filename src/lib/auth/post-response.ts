import "server-only";

import { after } from "next/server";
import { logSafeAuthError } from "@/lib/auth/safe-log";

type PostResponseRunner = (task: () => Promise<void>) => void;

let testRunnerOverride: PostResponseRunner | null = null;

/**
 * Test hook to observe or await post-response tasks deterministically.
 */
export function setPostResponseRunnerForTests(runner: PostResponseRunner | null): void {
  testRunnerOverride = runner;
}

/**
 * Schedule work to complete after the HTTP response is flushed using Next.js
 * `after()` (Vercel waitUntil-backed). Never relies on unawaited detached
 * promises on Vercel.
 *
 * Outside a Next.js request scope (e.g., direct unit/integration calls without
 * an explicit test runner), awaits inline only when explicitly awaited via
 * `runPostResponseTask`, or falls back to the injected test runner.
 */
export function schedulePostResponseTask(event: string, task: () => Promise<void>): Promise<void> | void {
  const safeTask = async () => {
    try {
      await task();
    } catch (error) {
      logSafeAuthError(event, error);
    }
  };

  if (testRunnerOverride) {
    testRunnerOverride(safeTask);
    return;
  }

  try {
    after(safeTask);
  } catch {
    // Outside a Next.js request scope (e.g., vitest/CLI): return promise so callers
    // in non-Next environments do not lose execution.
    return safeTask();
  }
}
