import { describe, expect, expectTypeOf, it } from "vitest";
import { SETTINGS_VERSION } from "./settings/types";
import type { ReaderProps, ReaderSettings, ReaderSource } from "./types";

describe("public types", () => {
  it("keeps the settings version literal", () => {
    expect(SETTINGS_VERSION).toBe(1);
  });

  it("accepts a minimal source", () => {
    const source: ReaderSource = {
      loadChapter: async () => ({ id: "c1", pages: [] }),
      resolvePageUrl: () => "about:blank",
    };
    expectTypeOf(source).toMatchTypeOf<ReaderSource>();
  });

  it("requires source on props", () => {
    type Props = ReaderProps;
    expectTypeOf<Props["source"]>().toMatchTypeOf<ReaderSource>();
  });

  it("types the settings mode union", () => {
    expectTypeOf<ReaderSettings["mode"]>().toEqualTypeOf<"single" | "double" | "strip">();
  });
});
