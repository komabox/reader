// Copyright 2026 The Komabox Authors
// SPDX-License-Identifier: MIT

import { fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { defaultSettingsFor } from "../settings/defaults";
import type { ReaderSettings, SettingsCaps } from "../settings/types";
import { SettingsPanel } from "./SettingsPanel";

const DESKTOP: SettingsCaps = { rotationLock: true, coarsePointer: false };

type SettingsOverrides = Partial<Omit<ReaderSettings, "autoScroll" | "scrollStep">> & {
  autoScroll?: Partial<ReaderSettings["autoScroll"]>;
  scrollStep?: Partial<ReaderSettings["scrollStep"]>;
};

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
});
