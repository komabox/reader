// Copyright 2026 The Komabox Authors
// SPDX-License-Identifier: MIT

/**
 * Adds explicit `.js` extensions to relative imports in the emitted
 * declarations. TypeScript keeps source specifiers verbatim, so extensionless
 * imports such as `./reader/Reader` fail under `node16`/`nodenext` resolution
 * even though the files exist. The JavaScript output is bundled by Vite and
 * needs no equivalent pass.
 */

import { readdir, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const distDirectory = fileURLToPath(new URL("../dist", import.meta.url));
const relativeSpecifier = /(\bfrom\s*|\bimport\s*\(\s*)(["'])(\.{1,2}\/[^"']+)\2/g;
const hasExtension = /\.[a-z0-9]+$/i;

async function declarationFiles(directory) {
  const entries = await readdir(directory, { withFileTypes: true });
  const files = [];
  for (const entry of entries) {
    const path = join(directory, entry.name);
    if (entry.isDirectory()) files.push(...(await declarationFiles(path)));
    else if (entry.name.endsWith(".d.ts")) files.push(path);
  }
  return files;
}

let rewritten = 0;
for (const file of await declarationFiles(distDirectory)) {
  const source = await readFile(file, "utf8");
  const next = source.replaceAll(relativeSpecifier, (match, prefix, quote, specifier) => {
    if (hasExtension.test(specifier)) return match;
    rewritten += 1;
    return `${prefix}${quote}${specifier}.js${quote}`;
  });
  if (next !== source) await writeFile(file, next);
}

console.log(`fix-dts-imports: added .js to ${rewritten} declaration imports`);
