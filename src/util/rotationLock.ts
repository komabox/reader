// Copyright 2026 The Komabox Authors
// SPDX-License-Identifier: MIT

/**
 * Result of attempting to lock the screen orientation.
 *
 * @example
 * ```ts
 * const result: RotationLockResult = { ok: false, reason: "unsupported" };
 * ```
 */
export type RotationLockResult = { ok: true } | { ok: false; reason: string };

interface LockableOrientation {
  lock?: ((mode: string) => Promise<void>) | undefined;
  unlock?: (() => void) | undefined;
}

function currentOrientation(): LockableOrientation | undefined {
  if (typeof screen === "undefined") return undefined;
  return (screen as Screen & { orientation?: LockableOrientation | undefined }).orientation;
}

function failureReason(error: unknown): string {
  if (typeof error === "string" && error.length > 0) return error;
  if (error instanceof Error && error.message.length > 0) return error.message;
  return String(error);
}

/**
 * Ask the browser to lock the screen orientation to `mode`.
 *
 * Feature-detects `screen.orientation.lock`; when it is missing the result is
 * `{ ok: false, reason: "unsupported" }`. Rejections are caught and reported as
 * `{ ok: false, reason }`, never thrown.
 *
 * @example
 * ```ts
 * const result = await requestRotationLock("portrait");
 * if (!result.ok) showInlineError(result.reason);
 * ```
 */
export async function requestRotationLock(mode: string): Promise<RotationLockResult> {
  const orientation = currentOrientation();
  const lock = orientation?.lock;
  if (typeof lock !== "function") return { ok: false, reason: "unsupported" };

  try {
    await lock.call(orientation, mode);
    return { ok: true };
  } catch (error) {
    return { ok: false, reason: failureReason(error) };
  }
}

/**
 * Release an orientation lock when the browser supports it. Best-effort and
 * never throws.
 *
 * @example
 * ```ts
 * unlockRotation();
 * ```
 */
export function unlockRotation(): void {
  const orientation = currentOrientation();
  const unlock = orientation?.unlock;
  if (typeof unlock !== "function") return;

  try {
    unlock.call(orientation);
  } catch {
    // Some browsers reject unlock outside fullscreen; ignore it.
  }
}
