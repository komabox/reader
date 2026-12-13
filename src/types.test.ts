import { describe, expect, expectTypeOf, it } from "vitest";
import { SETTINGS_VERSION } from "./settings/types";
import type { ReaderSettings } from "./types";

describe("public types", () => {
  it("keeps the settings version literal", () => {
    expect(SETTINGS_VERSION).toBe(1);
  });

  it("types the settings mode union", () => {
    expectTypeOf<ReaderSettings["mode"]>().toEqualTypeOf<"single" | "double" | "strip">();
  });
});
