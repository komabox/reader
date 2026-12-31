import { describe, expect, it, vi } from "vitest";
import type { ComicArchive } from "./archive";
import { CBZ_CHAPTER_ID, createCbzSource } from "./cbzSource";

function makeArchive(): ComicArchive {
  return {
    title: "My Comic",
    pages: [
      { index: 0, name: "1.jpg" },
      { index: 1, name: "2.jpg" },
    ],
    readPage: vi.fn(async () => new Blob(["page"], { type: "image/jpeg" })),
  };
}

describe("createCbzSource", () => {
  it("loads one chapter with the archive's pages", async () => {
    const source = createCbzSource(makeArchive());
    const chapter = await source.loadChapter({ signal: new AbortController().signal });
    expect(chapter).toEqual({
      id: CBZ_CHAPTER_ID,
      number: 1,
      name: "My Comic",
      pages: [
        { index: 0, name: "1.jpg" },
        { index: 1, name: "2.jpg" },
      ],
    });
    const named = await source.loadChapter({
      chapterId: "custom",
      signal: new AbortController().signal,
    });
    expect(named.id).toBe("custom");
  });

  it("round-trips page URLs through fetchPage", async () => {
    const archive = makeArchive();
    const source = createCbzSource(archive);
    const fetchPage = source.fetchPage;
    if (fetchPage === undefined) throw new Error("fetchPage is missing");

    const chapter = await source.loadChapter({ signal: new AbortController().signal });
    const page = chapter.pages[0];
    if (page === undefined) throw new Error("page is missing");
    const url = source.resolvePageUrl(page, chapter);
    expect(url).toBe("cbz://page/0");

    const blob = await fetchPage(url, { signal: new AbortController().signal });
    expect(blob).toBeInstanceOf(Blob);
    expect(archive.readPage).toHaveBeenCalledWith(0, expect.any(AbortSignal));

    await expect(
      fetchPage("cbz://page/9", { signal: new AbortController().signal }),
    ).rejects.toMatchObject({ name: "CbzError", code: "page-failed" });
    await expect(
      fetchPage("nonsense", { signal: new AbortController().signal }),
    ).rejects.toMatchObject({ name: "CbzError", code: "page-failed" });
  });

  it("accepts cache-busted retry URLs", async () => {
    const archive = makeArchive();
    const source = createCbzSource(archive);
    const fetchPage = source.fetchPage;
    if (fetchPage === undefined) throw new Error("fetchPage is missing");

    const blob = await fetchPage("cbz://page/1?retry=2", {
      signal: new AbortController().signal,
    });
    expect(blob).toBeInstanceOf(Blob);
    expect(archive.readPage).toHaveBeenCalledWith(1, expect.any(AbortSignal));
  });

  it("honours abort", async () => {
    const source = createCbzSource(makeArchive());
    const fetchPage = source.fetchPage;
    if (fetchPage === undefined) throw new Error("fetchPage is missing");
    const controller = new AbortController();
    controller.abort();
    await expect(source.loadChapter({ signal: controller.signal })).rejects.toMatchObject({
      name: "AbortError",
    });
    await expect(fetchPage("cbz://page/0", { signal: controller.signal })).rejects.toMatchObject({
      name: "AbortError",
    });
  });
});
