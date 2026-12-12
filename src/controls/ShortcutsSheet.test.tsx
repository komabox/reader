// Copyright 2026 The Komabox Authors
// SPDX-License-Identifier: MIT

import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { ShortcutsSheet } from "./ShortcutsSheet";

describe("ShortcutsSheet", () => {
  it("renders the Appendix A keymap as a modal dialog table", () => {
    render(<ShortcutsSheet onClose={() => {}} />);

    const dialog = screen.getByRole("dialog", { name: "Keyboard shortcuts" });
    expect(dialog).toHaveAttribute("aria-modal", "true");
    expect(screen.getByRole("table")).toBeInTheDocument();
    expect(screen.getAllByText("Space").length).toBeGreaterThan(0);
    expect(screen.getByText("Fullscreen")).toBeInTheDocument();
    expect(screen.getByText("Close a panel")).toBeInTheDocument();
  });

  it("uses host messages for the title and close button", () => {
    render(
      <ShortcutsSheet messages={{ shortcuts: "Raccourcis", close: "Fermer" }} onClose={() => {}} />,
    );

    expect(screen.getByRole("dialog", { name: "Raccourcis" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Raccourcis" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Fermer" })).toBeInTheDocument();
  });

  it("calls onClose from the close button", () => {
    const onClose = vi.fn();
    render(<ShortcutsSheet onClose={onClose} />);

    fireEvent.click(screen.getByRole("button", { name: "Close" }));

    expect(onClose).toHaveBeenCalledTimes(1);
  });
});
