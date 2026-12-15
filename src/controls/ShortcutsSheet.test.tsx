// Copyright 2026 The Komabox Authors
// SPDX-License-Identifier: MIT

import { fireEvent, render, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { ShortcutsSheet } from "./ShortcutsSheet";

describe("ShortcutsSheet", () => {
  it("renders the keymap inside a keyboard shortcuts section of the Help dialog", () => {
    render(<ShortcutsSheet onClose={() => {}} />);

    const dialog = screen.getByRole("dialog", { name: "Help" });
    expect(dialog).toHaveAttribute("aria-modal", "true");
    expect(within(dialog).getByRole("heading", { level: 2, name: "Help" })).toBeInTheDocument();

    const shortcuts = within(dialog).getByRole("region", { name: "Keyboard shortcuts" });
    expect(within(shortcuts).getByRole("table")).toBeInTheDocument();
    expect(within(shortcuts).getAllByText("Space").length).toBeGreaterThan(0);
    expect(within(shortcuts).getAllByRole("rowheader", { name: "All" }).length).toBeGreaterThan(0);
    expect(within(shortcuts).queryByRole("rowheader", { name: "Everywhere" })).toBeNull();
    expect(within(shortcuts).getByText("Fullscreen")).toBeInTheDocument();
    expect(within(shortcuts).getByText("Close a panel")).toBeInTheDocument();
    expect(
      within(shortcuts).getByText(
        "Double tap in the middle of the page to hide or show the controls.",
      ),
    ).toBeInTheDocument();
  });

  it("renders the Komabox Reader section with version, license, and links", () => {
    render(<ShortcutsSheet onClose={() => {}} />);

    const dialog = screen.getByRole("dialog", { name: "Help" });
    const about = within(dialog).getByRole("region", { name: "Komabox Reader" });

    expect(within(about).getByRole("heading", { name: "Komabox Reader" })).toBeInTheDocument();
    const meta = within(about)
      .getByText(/^Version \d+\.\d+\.\d+/)
      .closest("p");
    expect(meta).not.toBeNull();
    expect(meta).toHaveTextContent(/MIT License/);
    expect(within(about).getByRole("link", { name: "GitHub" })).toHaveAttribute(
      "href",
      "https://github.com/komabox/reader",
    );
    expect(within(about).getByRole("link", { name: "Documentation" })).toHaveAttribute(
      "href",
      "https://komabox.github.io/reader/",
    );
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

  it("uses host messages for the title, section heading, and close button", () => {
    render(
      <ShortcutsSheet
        messages={{ help: "Aide", shortcuts: "Raccourcis clavier", close: "Fermer" }}
        onClose={() => {}}
      />,
    );

    expect(screen.getByRole("dialog", { name: "Aide" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { level: 2, name: "Aide" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Raccourcis clavier" })).toBeInTheDocument();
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
          note: "Double tapez au milieu pour masquer les contrôles.",
        }}
      />,
    );

    expect(screen.getByRole("columnheader", { name: "Contexte" })).toBeInTheDocument();
    expect(screen.getByRole("columnheader", { name: "Touches" })).toBeInTheDocument();
    expect(screen.getByRole("rowheader", { name: "Partout" })).toBeInTheDocument();
    expect(screen.getByText("Réglages")).toBeInTheDocument();
    expect(
      screen.getByText("Double tapez au milieu pour masquer les contrôles."),
    ).toBeInTheDocument();

    // Untouched rows keep the English defaults.
    expect(screen.getAllByRole("rowheader", { name: "Long strip" }).length).toBeGreaterThan(0);
    expect(screen.getByText("Jump to the top or bottom")).toBeInTheDocument();
  });

  it("overrides the Komabox Reader section copy through labels", () => {
    render(
      <ShortcutsSheet
        onClose={() => {}}
        labels={{
          about: {
            heading: "À propos",
            versionLabel: "v{version}",
            license: "Licence MIT",
            docs: "Docs",
            repository: "Dépôt",
          },
        }}
      />,
    );

    const about = screen.getByRole("region", { name: "À propos" });
    expect(within(about).getByRole("heading", { name: "À propos" })).toBeInTheDocument();
    const meta = within(about)
      .getByText(/^v\d+\.\d+\.\d+/)
      .closest("p");
    expect(meta).toHaveTextContent(/Licence MIT/);
    expect(within(about).getByText("Licence MIT")).toBeInTheDocument();
    expect(within(about).getByRole("link", { name: "Docs" })).toBeInTheDocument();
    expect(within(about).getByRole("link", { name: "Dépôt" })).toBeInTheDocument();
  });
});
