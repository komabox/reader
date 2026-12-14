// Copyright 2026 The Komabox Authors
// SPDX-License-Identifier: MIT

export { default, Reader } from "./reader/Reader";
export * from "./settings/types";
export * from "./types";

declare const __KOMABOX_VERSION__: string | undefined;

/**
 * Published package version, injected from `package.json` by Vite at build and
 * test time. Direct source imports that skip the build pipeline get a safe
 * development fallback instead of a stale hardcoded release number.
 *
 * @example
 * ```ts
 * import { version } from "@erid3/komabox-reader";
 * console.log(version); // the published package version
 * ```
 */
export const version: string =
  typeof __KOMABOX_VERSION__ === "string" ? __KOMABOX_VERSION__ : "0.0.0-dev";
