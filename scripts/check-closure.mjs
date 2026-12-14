// Copyright 2026 The Komabox Authors
// SPDX-License-Identifier: MIT

/**
 * Measures the mandatory initial-JavaScript closure of the main entry: the
 * entry bundle plus every chunk it imports statically. React is external and
 * sourcemaps are ignored. The budget keeps the reader's unavoidable payload
 * honest; optional panels load through dynamic imports and are not counted.
 */

import { statSync } from "node:fs";
import { readdir, readFile } from "node:fs/promises";
import { dirname, join, normalize } from "node:path";
import { fileURLToPath } from "node:url";

const BUDGET = 47_500;
const dist = fileURLToPath(new URL("../dist", import.meta.url));
const seen = new Set();

async function closure(file) {
  const relative = normalize(file);
  if (seen.has(relative)) return 0;
  seen.add(relative);

  const source = await readFile(join(dist, relative), "utf8");
  let total = Buffer.byteLength(source);
  // Count static imports in every minified form: `from"..."`, `from "..."`,
  // `export ... from "..."`, and side-effect imports `import"..."`. Dynamic
  // imports (`import("...")`) stay deferred and are deliberately not counted.
  for (const match of source.matchAll(/\b(?:from|import)\s*["']([^"']+)["']/g)) {
    const specifier = match[1];
    if (specifier?.startsWith(".")) {
      total += await closure(join(dirname(relative), specifier));
    }
  }
  return total;
}

const entry = "index.js";
const entryBytes = statSync(join(dist, entry)).size;
const closureBytes = await closure(entry);

const chunks = (await readdir(dist))
  .filter((file) => file.endsWith(".js"))
  .sort()
  .map((file) => `${file} ${statSync(join(dist, file)).size}`);

console.log(`check-closure: entry ${entryBytes} B, initial closure ${closureBytes} B`);
console.log(`check-closure: statically imported chunks: ${[...seen].join(", ")}`);
for (const chunk of chunks) console.log(`  ${chunk}`);

if (closureBytes > BUDGET) {
  throw new Error(
    `initial JavaScript closure is ${closureBytes} B (${BUDGET} B budget): ${[...seen].join(", ")}`,
  );
}
