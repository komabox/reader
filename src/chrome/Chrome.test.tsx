// Copyright 2026 The Komabox Authors
// SPDX-License-Identifier: MIT

import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { Chrome } from "./Chrome";

describe("Chrome", () => {
  it("exposes visibility and renders header, slots and children", () => {
    const { container, rerender } = render(
      <Chrome
        visible
        header={<h1>Chapter 1</h1>}
        progress={<div>progress</div>}
        toolbar={<div>toolbar</div>}
      >
        <p>child content</p>
      </Chrome>,
    );

    const chrome = container.querySelector(".kx-chrome");
    if (chrome === null) throw new Error("chrome not rendered");
    expect(chrome).toHaveAttribute("data-visible", "true");
    expect(screen.getByRole("heading", { name: "Chapter 1" })).toBeInTheDocument();
    expect(screen.getByText("progress")).toBeInTheDocument();
    expect(screen.getByText("toolbar")).toBeInTheDocument();
    expect(screen.getByText("child content")).toBeInTheDocument();

    rerender(<Chrome visible={false}>child</Chrome>);
    expect(chrome).toHaveAttribute("data-visible", "false");
  });
});
