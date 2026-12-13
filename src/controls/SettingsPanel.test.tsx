// Copyright 2026 The Komabox Authors
// SPDX-License-Identifier: MIT

import { fireEvent, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { defaultSettingsFor } from "../settings/defaults";
import type { ReaderMessages, ReaderSettings, SettingsCaps } from "../settings/types";
import { SettingsPanel } from "./SettingsPanel";
import type { SettingsPanelLabels } from "./SettingsPanel";

const DESKTOP: SettingsCaps = { rotationLock: true, coarsePointer: false };

const noop = () => {};

type SettingsOverrides = Partial<Omit<ReaderSettings, "autoScroll" | "scrollStep">> & {
  autoScroll?: Partial<ReaderSettings["autoScroll"]>;
  scrollStep?: Partial<ReaderSettings["scrollStep"]>;
};

interface PanelExtras {
  messages?: Pick<ReaderMessages, "settings" | "close">;
  labels?: SettingsPanelLabels;
}

function makeSettings(overrides: SettingsOverrides = {}): ReaderSettings {
  const base = defaultSettingsFor("desktop");
  const { autoScroll, scrollStep, ...rest } = overrides;
  return {
    ...base,
    ...rest,
    autoScroll: { ...base.autoScroll, ...autoScroll },
    scrollStep: { ...base.scrollStep, ...scrollStep },
  };
}

function renderPanel(
  settings: ReaderSettings = makeSettings(),
  caps: SettingsCaps = DESKTOP,
  extras: PanelExtras = {},
): {
  onChange: ReturnType<typeof vi.fn>;
  onClose: ReturnType<typeof vi.fn>;
  rerenderPanel: (next: ReaderSettings, nextCaps?: SettingsCaps) => void;
} {
  const onChange = vi.fn();
  const onClose = vi.fn();
  const { rerender } = render(
    <SettingsPanel
      settings={settings}
      device="desktop"
      caps={caps}
      onChange={onChange}
      onClose={onClose}
      {...extras}
    />,
  );
  return {
    onChange,
    onClose,
    rerenderPanel: (next, nextCaps = caps) =>
      rerender(
        <SettingsPanel
          settings={next}
          device="desktop"
          caps={nextCaps}
          onChange={onChange}
          onClose={onClose}
          {...extras}
        />,
      ),
  };
}

describe("SettingsPanel", () => {
  it("renders group headings and labelled controls", () => {
    renderPanel();

    expect(screen.getByRole("heading", { name: "Layout" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Auto scroll" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Controls" })).toBeInTheDocument();

    const mode = screen.getByRole("radiogroup", { name: "Reading mode" });
    expect(within(mode).getByRole("radio", { name: "Double page" })).toBeChecked();
    expect(
      within(screen.getByRole("radiogroup", { name: "Page order" })).getByRole("radio", {
        name: "Left to right",
      }),
    ).toBeChecked();
    expect(screen.getByLabelText("Speed")).toHaveValue("120");
    expect(
      within(screen.getByRole("radiogroup", { name: "Progress bar position" })).getByRole("radio", {
        name: "Left",
      }),
    ).toBeChecked();
  });

  it("keeps icon-only progress bar choices labelled for assistive tech", () => {
    renderPanel();

    const group = screen.getByRole("radiogroup", { name: "Progress bar position" });
    for (const name of ["Left", "Top", "Right", "Bottom", "Off"]) {
      expect(within(group).getByRole("radio", { name })).toBeInTheDocument();
    }
  });

  it("marks the dialog as modal", () => {
    renderPanel();

    expect(screen.getByRole("dialog", { name: "Settings" })).toHaveAttribute("aria-modal", "true");
  });

  it("renders a rotation-lock failure as an alert", () => {
    render(
      <SettingsPanel
        settings={makeSettings()}
        device="desktop"
        caps={DESKTOP}
        messages={{ settings: "Settings", close: "Close" }}
        rotationError="Couldn't lock the screen orientation: denied"
        onChange={vi.fn()}
        onClose={vi.fn()}
      />,
    );

    const alert = screen.getByRole("alert");
    expect(alert).toHaveTextContent("Couldn't lock the screen orientation: denied");
  });

  it("renders toggles as real checkboxes and notifies changes", async () => {
    const user = userEvent.setup();
    const { onChange } = renderPanel();

    const offset = screen.getByRole("checkbox", { name: "Offset double pages" });
    expect(offset).toHaveProperty("type", "checkbox");
    expect(offset).not.toBeChecked();

    await user.click(offset);

    expect(onChange).toHaveBeenCalledWith(expect.objectContaining({ offsetDoublePage: true }));
  });

  it("reflects controlled updates across each control type", () => {
    const { rerenderPanel } = renderPanel(makeSettings({ mode: "double" }));

    rerenderPanel(makeSettings({ mode: "strip", stripWidth: 70, gap: 4 }));

    expect(
      within(screen.getByRole("radiogroup", { name: "Reading mode" })).getByRole("radio", {
        name: "Long strip",
      }),
    ).toBeChecked();
    expect(screen.getByLabelText<HTMLInputElement>("Gap between pages").value).toBe("4");
    expect(screen.getByText("4px")).toBeInTheDocument();
    expect(screen.getByLabelText<HTMLInputElement>("Strip width").value).toBe("70");
    expect(screen.getByText("70%")).toBeInTheDocument();

    rerenderPanel(makeSettings({ mode: "strip", stripWidth: 45, gap: 4 }));

    expect(screen.getByLabelText<HTMLInputElement>("Strip width").value).toBe("45");
    expect(screen.getByText("45%")).toBeInTheDocument();

    rerenderPanel(makeSettings({ mode: "double", offsetDoublePage: true }));

    expect(
      within(screen.getByRole("radiogroup", { name: "Reading mode" })).getByRole("radio", {
        name: "Double page",
      }),
    ).toBeChecked();
    expect(screen.getByRole("checkbox", { name: "Offset double pages" })).toBeChecked();
  });

  it("notifies range changes with normalized settings", () => {
    const { onChange } = renderPanel();

    fireEvent.change(screen.getByLabelText("Speed"), { target: { value: "300" } });

    expect(onChange).toHaveBeenCalledWith(
      expect.objectContaining({
        autoScroll: expect.objectContaining({ speed: 300 }),
      }),
    );
  });

  it("notifies choice changes with normalized settings and preserves peers", async () => {
    const user = userEvent.setup();
    const { onChange } = renderPanel();

    await user.click(screen.getByRole("radio", { name: "Single page" }));

    expect(onChange).toHaveBeenCalledWith(
      expect.objectContaining({
        mode: "single",
        direction: "ltr",
        autoScroll: expect.objectContaining({ style: "continuous", speed: 120 }),
      }),
    );
  });

  it("shows only fields whose visibility rules pass", () => {
    const { rerenderPanel } = renderPanel(makeSettings({ mode: "double" }));

    expect(screen.queryByLabelText("Gap between pages")).not.toBeInTheDocument();
    expect(screen.queryByLabelText("Strip width")).not.toBeInTheDocument();
    expect(
      screen.queryByRole("radiogroup", { name: "Image size (strip)" }),
    ).not.toBeInTheDocument();
    expect(screen.queryByLabelText("Turn the page every")).toBeInTheDocument();

    rerenderPanel(makeSettings({ mode: "strip", stripImageSize: "fit-width" }));

    expect(screen.getByLabelText("Gap between pages")).toBeInTheDocument();
    expect(screen.getByLabelText("Strip width")).toBeInTheDocument();
    expect(screen.getByRole("radiogroup", { name: "Image size (strip)" })).toBeInTheDocument();
    expect(screen.queryByLabelText("Offset double pages")).not.toBeInTheDocument();
  });

  it("calls onClose from the close button", async () => {
    const user = userEvent.setup();
    const { onClose } = renderPanel();

    await user.click(screen.getByRole("button", { name: "Close" }));

    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it("uses host messages for the dialog title and close button", () => {
    renderPanel(makeSettings(), DESKTOP, {
      messages: { settings: "Réglages", close: "Fermer" },
    });

    expect(screen.getByRole("dialog", { name: "Réglages" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Réglages" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Fermer" })).toBeInTheDocument();
  });

  it("applies group, field and option label overrides", () => {
    renderPanel(makeSettings({ mode: "double" }), DESKTOP, {
      labels: {
        groups: { Layout: "Disposition" },
        fields: { mode: "Mode de lecture", offsetDoublePage: "Décaler les doubles pages" },
        options: { double: "Double page", single: "Page simple" },
      },
    });

    expect(screen.getByRole("heading", { name: "Disposition" })).toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: "Layout" })).not.toBeInTheDocument();
    const mode = screen.getByRole("radiogroup", { name: "Mode de lecture" });
    expect(within(mode).getByRole("radio", { name: "Double page" })).toBeChecked();
    expect(within(mode).getByRole("radio", { name: "Page simple" })).not.toBeChecked();
    expect(screen.getByRole("checkbox", { name: "Décaler les doubles pages" })).toBeInTheDocument();
  });

  it("uses unique control ids for multiple panels on one page", () => {
    const settings = makeSettings({ mode: "double" });

    render(
      <>
        <SettingsPanel
          settings={settings}
          device="desktop"
          caps={DESKTOP}
          onChange={noop}
          onClose={noop}
        />
        <SettingsPanel
          settings={settings}
          device="desktop"
          caps={DESKTOP}
          onChange={noop}
          onClose={noop}
        />
      </>,
    );

    const modes = screen.getAllByRole("radiogroup", { name: "Reading mode" });
    const first = modes[0];
    const second = modes[1];

    expect(modes).toHaveLength(2);
    if (!first || !second) throw new Error("expected two reading-mode groups");

    const firstId = within(first).getByRole("radio", { name: "Double page" }).id;
    const secondId = within(second).getByRole("radio", { name: "Double page" }).id;

    expect(firstId).toBeTruthy();
    expect(secondId).toBeTruthy();
    expect(firstId).not.toBe(secondId);
  });
});
