import { invoke } from "@tauri-apps/api/core";

/** Slightly above Rust per-file catalog timeout (30s) × skill file count. */
export const GEM_DATA_INVOKE_TIMEOUT_MS = 130_000;

/** Default for single catalog / reminder invokes. */
export const CATALOG_INVOKE_TIMEOUT_MS = 40_000;

export class InvokeTimeoutError extends Error {
  readonly command: string;
  readonly timeoutMs: number;

  constructor(command: string, timeoutMs: number) {
    super(`invoke ${command} timed out after ${timeoutMs}ms`);
    this.name = "InvokeTimeoutError";
    this.command = command;
    this.timeoutMs = timeoutMs;
  }
}

export async function invokeWithTimeout<T>(
  command: string,
  args?: Record<string, unknown>,
  timeoutMs = CATALOG_INVOKE_TIMEOUT_MS,
): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => {
      reject(new InvokeTimeoutError(command, timeoutMs));
    }, timeoutMs);
  });

  try {
    return await Promise.race([invoke<T>(command, args), timeout]);
  } finally {
    if (timer !== undefined) {
      clearTimeout(timer);
    }
  }
}

export function logInvokeFailure(command: string, error: unknown) {
  const message = error instanceof Error ? error.message : String(error);
  console.error(`[poe2-overlay] ${command} failed:`, message);
}
