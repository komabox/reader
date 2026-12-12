// Copyright 2026 The Komabox Authors
// SPDX-License-Identifier: MIT

import { describe, expect, it } from "vitest";
import { defaultSettingsFor } from "../settings/defaults";
import { readerCssVars } from "./cssVars";

describe("readerCssVars", () => {
  it("exposes the tunables as kx variables", () => {
    const s = { ...defaultSettingsFor("desktop"), gap: 12, stripWidth: 55 };
    expect(readerCssVars(s, {})).toMatchObject({
      "--kx-gap": "12px",
      "--kx-strip-width": "55%",
      "--kx-page-aspect": "2 / 3",
      "--kx-zoom": "1",
    });
  });

  it("uses a measured aspect ratio when given", () => {
    const v = readerCssVars(defaultSettingsFor("desktop"), { pageAspect: 0.7 });
    expect(v["--kx-page-aspect"]).toBe("0.7");
  });

  it("returns static chrome sizes and an unmeasured natural width", () => {
    expect(readerCssVars(defaultSettingsFor("desktop"), {})).toMatchObject({
      "--kx-natural-width": "0px",
      "--kx-bar-size": "44px",
      "--kx-chrome-size": "48px",
    });
  });

  it("uses a measured strip width in pixels when given", () => {
    const v = readerCssVars(defaultSettingsFor("desktop"), { stripWidthPx: 640 });
    expect(v["--kx-strip-width"]).toBe("640px");
  });
});
