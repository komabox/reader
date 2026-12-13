import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

/** Read and validate the package version used by Vite and Vitest configs. */
export function readPackageVersion(): string {
  const payload: unknown = JSON.parse(
    readFileSync(fileURLToPath(new URL("../package.json", import.meta.url)), "utf8"),
  );
  if (
    typeof payload !== "object" ||
    payload === null ||
    !("version" in payload) ||
    typeof payload.version !== "string"
  ) {
    throw new Error("package.json must contain a string version");
  }
  return payload.version;
}
