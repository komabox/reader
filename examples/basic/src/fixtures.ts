import type { ChapterRef, ReaderChapter, ReaderPage, ReaderSource } from "komabox-reader";

const PAGE_WIDTH = 900;
const PAGE_HEIGHT = 1300;

export const CHAPTER_IDS: readonly string[] = [
  "chapter-1",
  "chapter-2",
  "chapter-3",
  "chapter-4",
  "chapter-5",
  "chapter-6",
];
export const FIRST_CHAPTER_ID = "chapter-1";

interface ChapterSeed {
  readonly id: string;
  readonly number: string;
  readonly name: string;
  readonly pageCount: number;
}

const CHAPTER_SEEDS: readonly ChapterSeed[] = [
  { id: "chapter-1", number: "1", name: "Exposition", pageCount: 6 },
  { id: "chapter-2", number: "2", name: "Conflict", pageCount: 7 },
  { id: "chapter-3", number: "3", name: "Rising Action", pageCount: 5 },
  { id: "chapter-4", number: "4", name: "Climax", pageCount: 8 },
  { id: "chapter-5", number: "5", name: "Falling Action", pageCount: 6 },
  { id: "chapter-6", number: "6", name: "Resolution", pageCount: 7 },
];

function toRef(seed: ChapterSeed): ChapterRef {
  return { id: seed.id, number: seed.number, name: seed.name };
}

function pageSvg(seed: ChapterSeed, pageIndex: number): string {
  const page = pageIndex + 1;
  const paper = "#f4f1e8";
  const ink = "#171a18";
  const muted = "#6f6a5e";
  const line = "#d8d3c6";
  const center = PAGE_WIDTH / 2;

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${PAGE_WIDTH}" height="${PAGE_HEIGHT}" viewBox="0 0 ${PAGE_WIDTH} ${PAGE_HEIGHT}">
    <rect width="${PAGE_WIDTH}" height="${PAGE_HEIGHT}" fill="${paper}"/>
    <rect x="48" y="48" width="${PAGE_WIDTH - 96}" height="${PAGE_HEIGHT - 96}" fill="none" stroke="${line}" stroke-width="2"/>
    <text x="${center}" y="${PAGE_HEIGHT / 2 + 20}" fill="${ink}" font-family="system-ui, sans-serif" font-size="180" font-weight="700" text-anchor="middle">${page}</text>
    <text x="${center}" y="${PAGE_HEIGHT / 2 + 110}" fill="${muted}" font-family="system-ui, sans-serif" font-size="28" text-anchor="middle">Chapter ${seed.number} · ${seed.name}</text>
  </svg>`;
}

function dataUrl(svg: string): string {
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}

const urlsByPage = new Map<string, string>();
const pagesByChapter = new Map<string, ReaderPage[]>();

for (const seed of CHAPTER_SEEDS) {
  const pages: ReaderPage[] = [];
  for (let index = 0; index < seed.pageCount; index += 1) {
    pages.push({
      index,
      name: `${seed.id}-${String(index + 1).padStart(2, "0")}.svg`,
      width: PAGE_WIDTH,
      height: PAGE_HEIGHT,
    });
    urlsByPage.set(`${seed.id}:${index}`, dataUrl(pageSvg(seed, index)));
  }
  pagesByChapter.set(seed.id, pages);
}

const chaptersById = new Map<string, ReaderChapter>();
CHAPTER_SEEDS.forEach((seed, seedIndex) => {
  const previous = CHAPTER_SEEDS[seedIndex - 1];
  const next = CHAPTER_SEEDS[seedIndex + 1];
  chaptersById.set(seed.id, {
    id: seed.id,
    number: seed.number,
    name: seed.name,
    pages: pagesByChapter.get(seed.id) ?? [],
    ready: true,
    prev: previous === undefined ? null : toRef(previous),
    next: next === undefined ? null : toRef(next),
  });
});

function abortError(): Error {
  return new DOMException("Fixture request was aborted", "AbortError");
}

function dataUrlToBlob(dataUrl: string): Blob {
  const comma = dataUrl.indexOf(",");
  if (!dataUrl.startsWith("data:") || comma === -1) {
    throw new Error("Fixture page is not a data URL");
  }

  const metadata = dataUrl.slice(5, comma);
  const payload = dataUrl.slice(comma + 1);
  const separator = metadata.indexOf(";");
  const mimeType = separator === -1 ? metadata : metadata.slice(0, separator);

  if (metadata.includes(";base64")) {
    const binary = atob(payload);
    const bytes = new Uint8Array(binary.length);
    for (let index = 0; index < binary.length; index += 1) {
      bytes[index] = binary.charCodeAt(index);
    }
    return new Blob([bytes], { type: mimeType });
  }

  return new Blob([decodeURIComponent(payload)], { type: mimeType });
}

/**
 * Builds an offline {@link ReaderSource}: six generated-SVG chapters, 39
 * pages in total, and a `fetchPage` that turns each data URL into a `Blob`.
 */
export function createFixtureSource(): ReaderSource {
  return {
    async loadChapter({ chapterId, signal }) {
      if (signal.aborted) throw abortError();
      const chapter = chaptersById.get(chapterId ?? FIRST_CHAPTER_ID);
      if (chapter === undefined) {
        throw new Error(`Unknown fixture chapter: ${chapterId ?? "(default)"}`);
      }
      return { ...chapter, pages: chapter.pages.map((page) => ({ ...page })) };
    },

    resolvePageUrl(page, chapter) {
      const url = urlsByPage.get(`${chapter.id}:${page.index}`);
      if (url === undefined) {
        throw new Error(`Missing fixture page ${chapter.id}/${page.index}`);
      }
      return url;
    },

    async fetchPage(url, { signal }) {
      if (signal.aborted) throw abortError();
      return dataUrlToBlob(url);
    },

    async loadChapterList(signal) {
      if (signal.aborted) return [];
      return CHAPTER_SEEDS.map(toRef);
    },
  };
}
