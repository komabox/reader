// Copyright 2026 The Komabox Authors
// SPDX-License-Identifier: MIT

import { fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { defaultSettingsFor } from "../settings/defaults";
import type { ReaderMessages, ReaderSettings, SettingsCaps } from "../settings/types";
import { SettingsPanel } from "./SettingsPanel";
import type { SettingsPanelLabels } from "./SettingsPanel";

const DESKTOP: SettingsCaps = { rotationLock: true, coarsePointer: false };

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

    expect(screen.getByLabelText("Reading mode")).toHaveValue("double");
    expect(screen.getByLabelText("Page order")).toHaveValue("ltr");
    expect(screen.getByLabelText("Speed")).toHaveValue("120");
    expect(screen.getByLabelText("Progress bar position")).toHaveValue("left");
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

  it("shows range values with units and updates when settings change", () => {
    const settings = makeSettings({ mode: "strip", stripWidth: 70, gap: 4 });
    const { rerenderPanel } = renderPanel(settings);

    expect((screen.getByLabelText("Strip width") as HTMLInputElement).value).toBe("70");
    expect(screen.getByText("70%")).toBeInTheDocument();
    expect(screen.getByText("4px")).toBeInTheDocument();

    rerenderPanel(makeSettings({ mode: "strip", stripWidth: 45, gap: 4 }));

    expect((screen.getByLabelText("Strip width") as HTMLInputElement).value).toBe("45");
    expect(screen.getByText("45%")).toBeInTheDocument();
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

  it("notifies select changes with normalized settings and preserves peers", async () => {
    const user = userEvent.setup();
    const { onChange } = renderPanel();

    await user.selectOptions(screen.getByLabelText("Reading mode"), "single");

    expect(onChange).toHaveBeenCalledWith(
      expect.objectContaining({
        mode: "single",
        direction: "ltr",
        autoScroll: expect.objectContaining({ style: "continuous", speed: 120 }),
      }),
    );
  });

  it("hides fields whose visibility rules fail", () => {
    renderPanel(makeSettings({ mode: "double" }));

    expect(screen.queryByLabelText("Gap between pages")).not.toBeInTheDocument();
    expect(screen.queryByLabelText("Strip width")).not.toBeInTheDocument();
    expect(screen.queryByLabelText("Image size (strip)")).not.toBeInTheDocument();
    expect(screen.queryByLabelText("Turn the page every")).toBeInTheDocument();
  });

  it("renders strip-only fields after the mode changes", () => {
    const { rerenderPanel } = renderPanel(makeSettings({ mode: "double" }));

    rerenderPanel(makeSettings({ mode: "strip", stripImageSize: "fit-width" }));

    expect(screen.getByLabelText("Gap between pages")).toBeInTheDocument();
    expect(screen.getByLabelText("Strip width")).toBeInTheDocument();
    expect(screen.getByLabelText("Image size (strip)")).toBeInTheDocument();
    expect(screen.queryByLabelText("Offset double pages")).not.toBeInTheDocument();
  });

  it("reflects controlled setting updates in each control type", () => {
    const { rerenderPanel } = renderPanel(makeSettings({ mode: "double" }));

    rerenderPanel(makeSettings({ mode: "strip", offsetDoublePage: false, gap: 12 }));

    expect(screen.getByLabelText("Reading mode")).toHaveValue("strip");
    expect((screen.getByLabelText("Gap between pages") as HTMLInputElement).value).toBe("12");

    rerenderPanel(makeSettings({ mode: "double", offsetDoublePage: true }));

    expect(screen.getByRole("checkbox", { name: "Offset double pages" })).toBeChecked();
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
    expect(screen.getByLabelText("Mode de lecture")).toHaveValue("double");
    expect(screen.getByRole("checkbox", { name: "Décaler les doubles pages" })).toBeInTheDocument();
    expect(screen.getByRole("option", { name: "Double page" })).toHaveAttribute("value", "double");
    expect(screen.getByRole("option", { name: "Page simple" })).toHaveAttribute("value", "single");
  });

  it("uses unique control ids for multiple panels on one page", () => {
    const settings = makeSettings({ mode: "double" });
    const noop = () => {};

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

    const modes = screen.getAllByLabelText("Reading mode") as HTMLSelectElement[];
    const first = modes[0];
    const second = modes[1];

    expect(modes).toHaveLength(2);
    expect(first?.id).toBeTruthy();
    expect(second?.id).toBeTruthy();
    expect(first?.id).not.toBe(second?.id);
  });
});
