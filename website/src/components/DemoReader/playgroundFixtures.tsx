import type { ReaderSource } from "komabox-reader";
import { createDemoSource } from "./fixtures";

export type PlaygroundScenario = "normal" | "transfer" | "page-error" | "empty";

export function createPlaygroundSource(scenario: PlaygroundScenario): ReaderSource {
  const base = createDemoSource();
  const failingUrl =
    scenario === "page-error"
      ? base.resolvePageUrl({ index: 0, name: "" }, { id: "chapter-1", pages: [] })
      : null;
  let transferTicks = 0;

  return {
    async loadChapter(req) {
      const chapter = await base.loadChapter(req);
      if (scenario === "empty") return { ...chapter, pages: [], ready: true };
      if (scenario !== "transfer") return chapter;

      transferTicks = 0;
      return {
        ...chapter,
        pages: [],
        ready: false,
        transfer: {
          state: "downloading",
          progress: 0.32,
          speedBps: 1_850_000,
          peers: 6,
          seeders: 2,
        },
      };
    },

    async refreshChapter(req) {
      const chapter = await base.loadChapter(req);
      if (scenario !== "transfer") return chapter;

      transferTicks += 1;
      if (transferTicks > 1) return { ...chapter, ready: true };
      return {
        ...chapter,
        pages: [],
        ready: false,
        transfer: {
          state: "downloading",
          progress: 0.74,
          speedBps: 2_420_000,
          peers: 8,
          seeders: 3,
        },
      };
    },

    resolvePageUrl: (page, chapter) => base.resolvePageUrl(page, chapter),

    async fetchPage(url, init) {
      const cleanUrl = url.replace(/[?&]retry=\d+$/, "");
      if (failingUrl !== null && cleanUrl === url && cleanUrl === failingUrl) {
        throw new Error("Simulated network error on page 1 — click Retry to recover");
      }
      if (base.fetchPage !== undefined) return base.fetchPage(cleanUrl, init);
      const response = await fetch(cleanUrl, init);
      return response.blob();
    },

    loadChapterList: async (signal) =>
      base.loadChapterList === undefined ? [] : base.loadChapterList(signal),
  };
}
