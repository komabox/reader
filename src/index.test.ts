import { describe, expect, it } from "vitest";
import { version } from "./index";

describe("package", () => {
  it("exposes a semver version", () => {
    expect(version).toMatch(/^\d+\.\d+\.\d+$/);
  });
});
