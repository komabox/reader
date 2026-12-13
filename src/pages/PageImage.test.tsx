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

  it("shows a circular loading indicator with hidden loading text", () => {
    const { container } = render(<PageImage {...props} src={null} state="loading" />);
    const status = container.querySelector(".kx-page__status");
    const spinner = status?.querySelector(".kx-page__spinner");
    expect(spinner).not.toBeNull();
    expect(spinner).toHaveAttribute("aria-hidden", "true");
    const label = screen.getByText("Loading page 1");
    expect(label).toHaveClass("kx-sr-only");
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

  it("keeps the image mounted and offers retry when a stalled page has a URL", async () => {
    const onLoad = vi.fn();
    const onRetry = vi.fn();
    render(<PageImage {...props} state="stalled" onLoad={onLoad} onRetry={onRetry} />);

    const img = screen.getByAltText("page 1");
    expect(img).toHaveAttribute("src", "blob:one");
    fireEvent.load(img);
    expect(onLoad).toHaveBeenCalledOnce();

    await userEvent.click(screen.getByRole("button", { name: "Retry" }));
    expect(onRetry).toHaveBeenCalledOnce();
  });

  it("announces status and errors by default", () => {
    const { container, rerender } = render(<PageImage {...props} src={null} state="loading" />);
    expect(container.querySelector(".kx-page__status")).toHaveAttribute("aria-live", "polite");

    rerender(<PageImage {...props} src={null} state="error" />);
    expect(screen.getByRole("alert")).toHaveTextContent("Page 1 couldn't load");
  });

  it("keeps visible status text and retry without its own announcements when announce is false", () => {
    const { container, rerender } = render(
      <PageImage {...props} src={null} state="loading" announce={false} />,
    );
    expect(screen.getByText("Loading page 1")).toBeInTheDocument();
    expect(container.querySelector(".kx-page__status")).not.toHaveAttribute("aria-live");
    expect(container.querySelector('[role="alert"]')).toBeNull();

    rerender(<PageImage {...props} src={null} state="error" announce={false} />);
    expect(screen.getByText("Page 1 couldn't load")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Retry" })).toBeInTheDocument();
    expect(container.querySelector('[role="alert"]')).toBeNull();
    expect(container.querySelector("[aria-live]")).toBeNull();
  });
});
