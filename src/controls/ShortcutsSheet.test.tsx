// Copyright 2026 The Komabox Authors
// SPDX-License-Identifier: MIT

import { fireEvent, render, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { ShortcutsSheet } from "./ShortcutsSheet";

describe("ShortcutsSheet", () => {
  it("renders the Appendix A keymap as a modal dialog table", () => {
    render(<ShortcutsSheet onClose={() => {}} />);

    const dialog = screen.getByRole("dialog", { name: "Keyboard shortcuts" });
    expect(dialog).toHaveAttribute("aria-modal", "true");
    expect(within(dialog).getByRole("table")).toBeInTheDocument();
    expect(screen.getAllByText("Space").length).toBeGreaterThan(0);
    expect(screen.getAllByRole("rowheader", { name: "All" }).length).toBeGreaterThan(0);
    expect(screen.queryByRole("rowheader", { name: "Everywhere" })).toBeNull();
    expect(screen.getByText("Fullscreen")).toBeInTheDocument();
    expect(screen.getByText("Close a panel")).toBeInTheDocument();
  });

  it("orders contexts paged, long strip, then all", () => {
    render(<ShortcutsSheet onClose={() => {}} />);

    const contexts = screen.getAllByRole("rowheader").map((cell) => cell.textContent?.trim() ?? "");

    expect(contexts[0]).toBe("Paged");
    expect(contexts.indexOf("Long strip")).toBeGreaterThan(contexts.lastIndexOf("Paged"));
    expect(contexts.indexOf("All")).toBeGreaterThan(contexts.lastIndexOf("Long strip"));
    expect(contexts.slice(contexts.indexOf("All")).every((context) => context === "All")).toBe(
      true,
    );
  });

  it("omits rows listed in hiddenRows", () => {
    render(<ShortcutsSheet onClose={() => {}} hiddenRows={["open-comments"]} />);

    expect(screen.queryByText("Comments")).not.toBeInTheDocument();
    expect(screen.getByText("Settings")).toBeInTheDocument();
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

  it("overrides table headings and row copy through labels", () => {
    render(
      <ShortcutsSheet
        onClose={() => {}}
        labels={{
          headings: { context: "Contexte", keys: "Touches", action: "Action" },
          rows: {
            "open-settings": { context: "Partout", action: "Réglages" },
          },
        }}
      />,
    );

    expect(screen.getByRole("columnheader", { name: "Contexte" })).toBeInTheDocument();
    expect(screen.getByRole("columnheader", { name: "Touches" })).toBeInTheDocument();
    expect(screen.getByRole("rowheader", { name: "Partout" })).toBeInTheDocument();
    expect(screen.getByText("Réglages")).toBeInTheDocument();

    // Untouched rows keep the English defaults.
    expect(screen.getAllByRole("rowheader", { name: "Long strip" }).length).toBeGreaterThan(0);
    expect(screen.getByText("Jump to the top or bottom")).toBeInTheDocument();
  });
});
