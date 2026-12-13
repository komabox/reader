// Copyright 2026 The Komabox Authors
// SPDX-License-Identifier: MIT

import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { defaultSettingsFor, SETTINGS_KEY } from "../settings/defaults";
import { createMemoryStorage, saveSettings } from "../settings/storage";
import { makeSource, readerRoot } from "../test/readerFixtures";
import { Reader } from "./Reader";

describe("Reader settings", () => {
  it("applies controlled settings over defaults and does not write storage", async () => {
    const storage = createMemoryStorage();
    const setItem = vi.spyOn(storage, "setItem");
    const source = makeSource();
    const { container } = render(
      <Reader
        source={source}
        storage={storage}
        settings={{ mode: "single", direction: "rtl" }}
        theme="light"
      />,
    );

    await screen.findByAltText("page-1.jpg");

    const root = readerRoot(container);
    expect(root).toHaveAttribute("data-mode", "single");
    expect(root).toHaveAttribute("data-direction", "rtl");
    expect(root).toHaveAttribute("data-theme", "light");
    expect(setItem).not.toHaveBeenCalled();

    expect(container.querySelectorAll('[data-spread="0"] .kx-page')).toHaveLength(1);
  });

  it("uses stored settings when settings are not controlled", async () => {
    const storage = createMemoryStorage();
    saveSettings(storage, SETTINGS_KEY, {
      ...defaultSettingsFor("desktop"),
      mode: "single",
      direction: "rtl",
    });
    const source = makeSource();
    const { container } = render(<Reader source={source} storage={storage} />);

    const root = readerRoot(container);
    await waitFor(() => expect(root).toHaveAttribute("data-mode", "single"));
    expect(root).toHaveAttribute("data-direction", "rtl");
  });

  it("layers defaultSettings over device defaults before stored values", async () => {
    const storage = createMemoryStorage();
    // A partial stored object: missing fields must still come from defaultSettings.
    storage.setItem(SETTINGS_KEY, JSON.stringify({ gap: 8 }));
    const source = makeSource();
    const { container } = render(
      <Reader source={source} storage={storage} defaultSettings={{ gap: 20, direction: "rtl" }} />,
    );

    const root = readerRoot(container);
    await waitFor(() => expect(root).toHaveAttribute("data-direction", "rtl"));
    expect(root.style.getPropertyValue("--kx-gap")).toBe("8px");
  });

  it("opens the settings panel from the rail and persists a mode change", async () => {
    const storage = createMemoryStorage();
    const source = makeSource();
    const { container } = render(<Reader source={source} storage={storage} />);

    await screen.findByAltText("page-1.jpg");
    const root = readerRoot(container);

    fireEvent.click(await screen.findByRole("button", { name: "Settings" }));

    expect(root).toHaveAttribute("data-panel", "settings");
    expect(await screen.findByRole("heading", { name: "Layout" })).toBeInTheDocument();
    const mode = screen.getByRole("radiogroup", { name: "Reading mode" });
    expect(within(mode).getByRole("radio", { name: "Double page" })).toBeChecked();

    fireEvent.click(within(mode).getByRole("radio", { name: "Single page" }));

    expect(root).toHaveAttribute("data-mode", "single");
    await waitFor(() => {
      const stored = storage.getItem(SETTINGS_KEY);
      expect(stored).not.toBeNull();
      expect(JSON.parse(stored ?? "{}")).toMatchObject({ mode: "single" });
    });
  });

  it("passes host messages into the settings panel", async () => {
    const source = makeSource();
    render(
      <Reader
        source={source}
        storage={null}
        messages={{ settings: "Réglages", close: "Fermer" }}
      />,
    );

    await screen.findByAltText("page-1.jpg");

    fireEvent.click(await screen.findByRole("button", { name: "Réglages" }));

    expect(screen.getByRole("dialog", { name: "Réglages" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Réglages" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Fermer" })).toBeInTheDocument();
  });

  it("passes host settings labels into the settings panel", async () => {
    render(
      <Reader
        source={makeSource()}
        storage={null}
        labels={{
          settings: {
            groups: { Layout: "Disposition" },
            fields: { mode: "Mode de lecture" },
          },
        }}
      />,
    );

    await screen.findByAltText("page-1.jpg");
    fireEvent.keyDown(window, { key: "s" });

    expect(await screen.findByRole("heading", { name: "Disposition" })).toBeInTheDocument();
    const mode = screen.getByRole("radiogroup", { name: "Mode de lecture" });
    expect(within(mode).getByRole("radio", { name: "Double page" })).toBeChecked();
    expect(screen.queryByRole("heading", { name: "Layout" })).not.toBeInTheDocument();
  });
});
