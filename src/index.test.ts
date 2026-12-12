import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { version } from "./index";

const packageJson = JSON.parse(readFileSync(resolve(process.cwd(), "package.json"), "utf8")) as {
  version: string;
};

describe("package", () => {
  it("exposes a semver version", () => {
    expect(version).toMatch(/^\d+\.\d+\.\d+$/);
  });

  it("matches the version in package.json", () => {
    expect(version).toBe(packageJson.version);
  });
});
