import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { App } from "./App";
import { createFixtureSource } from "./fixtures";

describe("basic example", () => {
  it("serves the two-chapter, six-page fixture", async () => {
    const source = createFixtureSource();
    const { signal } = new AbortController();

    const chapters = (await source.loadChapterList?.(signal)) ?? [];
    expect(chapters).toHaveLength(2);

    const pageCounts = await Promise.all(
      chapters.map(async ({ id }) => {
        const chapter = await source.loadChapter({ chapterId: id, signal });
        return chapter.pages.length;
      }),
    );

    expect(pageCounts).toEqual([3, 3]);
    expect(pageCounts.reduce((total, count) => total + count, 0)).toBe(6);
  });

  it("renders the reader with the fixture chapter and host controls", async () => {
    render(<App />);

    expect(screen.getByRole("region", { name: /comic reader/i })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /switch chapter/i })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /toggle rtl/i })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /toggle mode/i })).toBeInTheDocument();
    expect(screen.getByTestId("settings-readout")).toHaveTextContent('"mode": "double"');

    await waitFor(() => {
      expect(screen.getByRole("region", { name: /comic reader/i })).toHaveAttribute(
        "aria-busy",
        "false",
      );
    });
    expect(screen.getByRole("button", { name: /jump to page 1/i })).toBeInTheDocument();
  });

  it("keeps the controlled settings in sync with the host readout", () => {
    render(<App />);

    fireEvent.click(screen.getByRole("button", { name: /toggle rtl/i }));

    expect(screen.getByRole("region", { name: /comic reader/i })).toHaveAttribute(
      "data-direction",
      "rtl",
    );
    expect(screen.getByTestId("settings-readout")).toHaveTextContent('"direction": "rtl"');
  });
});
