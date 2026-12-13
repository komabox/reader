// Copyright 2026 The Komabox Authors
// SPDX-License-Identifier: MIT

import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { useAnnouncer } from "./a11y";

function AnnouncerFixture() {
  const [announce, node] = useAnnouncer();
  return (
    <div>
      <button type="button" onClick={() => announce("Page 2 of 4")}>
        Announce page
      </button>
      <button type="button" onClick={() => announce("Page 2 of 4")}>
        Announce again
      </button>
      {node}
    </div>
  );
}

describe("useAnnouncer", () => {
  it("keeps a mounted, visually hidden polite live region", () => {
    const { container } = render(<AnnouncerFixture />);

    const region = container.querySelector("[data-kx-announcer]");
    if (region === null) throw new Error("announcer region not rendered");
    expect(region).toHaveAttribute("aria-live", "polite");
    expect(region).toHaveAttribute("aria-atomic", "true");
    expect(region).toHaveClass("kx-sr-only");
  });

  it("updates the region text, even when the same message repeats", () => {
    const { container } = render(<AnnouncerFixture />);
    const region = container.querySelector("[data-kx-announcer]");
    if (region === null) throw new Error("announcer region not rendered");

    fireEvent.click(screen.getByRole("button", { name: "Announce page" }));
    expect(region).toHaveTextContent("Page 2 of 4");
    const firstAnnouncement = region.textContent;

    fireEvent.click(screen.getByRole("button", { name: "Announce again" }));
    // The region text changes even for identical messages so the update is
    // announced; the exact invisible nonce is an implementation detail.
    expect(region).toHaveTextContent("Page 2 of 4");
    expect(region.textContent).not.toBe(firstAnnouncement);
  });
});
