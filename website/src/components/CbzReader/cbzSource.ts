import type { ReaderPage, ReaderSource } from "komabox-reader";
import type { ComicArchive } from "./archive";
import { CbzError } from "./cbz";

export const CBZ_CHAPTER_ID = "cbz";

function throwIfAborted(signal: AbortSignal): void {
  if (signal.aborted) throw new DOMException("Aborted", "AbortError");
}

export function createCbzSource(archive: ComicArchive): ReaderSource {
  return {
    async loadChapter({ chapterId, signal }) {
      throwIfAborted(signal);
      return {
        id: chapterId ?? CBZ_CHAPTER_ID,
        number: 1,
        name: archive.title,
        pages: archive.pages.map(({ index, name }) => ({ index, name })),
      };
    },
    resolvePageUrl: (page: ReaderPage) => `cbz://page/${page.index}`,
    async fetchPage(url, { signal }) {
      throwIfAborted(signal);
      const match = /^cbz:\/\/page\/(\d+)(?:[?#].*)?$/.exec(url);
      if (match === null) throw new CbzError("page-failed", "Unknown CBZ page");
      const index = Number.parseInt(match[1] ?? "", 10);
      if (!Number.isInteger(index) || index < 0 || index >= archive.pages.length) {
        throw new CbzError("page-failed", "Unknown CBZ page");
      }
      return archive.readPage(index, signal);
    },
  };
}
