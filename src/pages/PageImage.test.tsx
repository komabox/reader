// Copyright 2026 The Komabox Authors
// SPDX-License-Identifier: MIT

import { fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { DEFAULT_MESSAGES } from "../util/i18n";
import { PageImage } from "./PageImage";

const props = {
  src: "blob:one",
  state: "loaded" as const,
  alt: "page 1",
  pageNumber: 1,
  fit: "fit-screen" as const,
  stretch: false,
  messages: DEFAULT_MESSAGES,
  onRetry: vi.fn(),
  onLoad: vi.fn(),
  onError: vi.fn(),
};

describe("PageImage", () => {
  it("renders the image and calls onLoad", () => {
    const onLoad = vi.fn();
    render(<PageImage {...props} onLoad={onLoad} />);
    const img = screen.getByAltText("page 1");
    expect(img).toHaveAttribute("src", "blob:one");
    fireEvent.load(img);
    expect(onLoad).toHaveBeenCalledOnce();
  });

  it("shows a loading message while loading", () => {
    render(<PageImage {...props} src={null} state="loading" />);
    expect(screen.getByText("Loading page 1")).toBeInTheDocument();
  });

  it("shows a retry button on error", async () => {
    const onRetry = vi.fn();
    render(<PageImage {...props} src={null} state="error" onRetry={onRetry} />);
    await userEvent.click(screen.getByRole("button", { name: "Retry" }));
    expect(onRetry).toHaveBeenCalledOnce();
  });

  it("shows the stalled copy", () => {
    render(<PageImage {...props} src={null} state="stalled" />);
    expect(screen.getByText("Page 1 is taking too long")).toBeInTheDocument();
  });
});
