// Copyright 2026 The Komabox Authors
// SPDX-License-Identifier: MIT

/**
 * Guards against version drift in the published artifacts. The runtime value is
 * injected by Vite, while the declaration is emitted by `tsc`; this script
 * checks the JavaScript bundle at runtime and keeps the emitted declaration
 * literal in sync with `package.json`.
 */

import { readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const root = fileURLToPath(new URL("..", import.meta.url));
const manifest = JSON.parse(await readFile(join(root, "package.json"), "utf8"));
const version = manifest.version;

const entryPath = join(root, "dist", "index.js");
const declarationPath = join(root, "dist", "index.d.ts");

const module = await import(pathToFileURL(entryPath).href);
if (module.version !== version) {
  throw new Error(`dist/index.js exports ${module.version}, expected ${version}`);
}

const literal = `export declare const version = ${JSON.stringify(version)};`;
let declaration = await readFile(declarationPath, "utf8");
if (!declaration.includes(literal)) {
  declaration = declaration.replace(
    /export declare const version(?:\s*:\s*string)?(?:\s*=\s*[^;]+)?;/,
    literal,
  );
  await writeFile(declarationPath, declaration);
}
if (!declaration.includes(literal)) {
  throw new Error(`dist/index.d.ts does not declare version as ${version}`);
}

console.log(`check-version: dist/index.js and dist/index.d.ts report ${version}`);
