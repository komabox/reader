// Copyright 2026 The Komabox Authors
// SPDX-License-Identifier: MIT

/**
 * Guards the `publish` command handed to changesets/action.
 *
 * The action executes its `publish` input through @actions/exec without a
 * shell, so a value such as `pnpm build && changeset publish` is split into
 * arguments (`&&`, `changeset`, ...) and never publishes. The workflow must
 * therefore pass exactly one command (`pnpm run <script>`), and that script is
 * responsible for the shell expression.
 */

import { readFile } from "node:fs/promises";

const read = (path) => readFile(new URL(path, import.meta.url), "utf8");

const packageJson = JSON.parse(await read("../package.json"));
const workflow = await read("../.github/workflows/release.yml");

const publishLine = workflow.match(/^\s*publish:\s*(.+?)\s*$/m);
if (!publishLine) {
  throw new Error("check-release-command: release workflow has no `publish:` input");
}

const publish = publishLine[1];
const command = /^pnpm run ([A-Za-z0-9:_-]+)$/.exec(publish);
if (!command) {
  throw new Error(
    `check-release-command: publish must be a single "pnpm run <script>" command, got: ${publish}`,
  );
}

const scriptName = command[1];
const script = packageJson.scripts?.[scriptName];
if (typeof script !== "string") {
  throw new Error(
    `check-release-command: publish runs "${scriptName}", but package.json has no such script`,
  );
}

const buildAt = script.search(/\bpnpm build\b/);
const publishAt = script.search(/\bchangeset publish\b/);
if (buildAt === -1 || publishAt === -1 || buildAt > publishAt) {
  throw new Error(
    `check-release-command: "${scriptName}" must run \`pnpm build\` before \`changeset publish\`, got: ${script}`,
  );
}

console.log(`check-release-command: publish "${publish}" -> "${scriptName}": ${script}`);
