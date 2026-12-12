import type { ChapterRef, ReaderChapter, ReaderPage, ReaderSource } from "@erid3/komabox-reader";

const PAGE_WIDTH = 800;
const PAGE_HEIGHT = 1200;

export const CHAPTER_IDS: readonly string[] = ["chapter-1", "chapter-2"];
export const FIRST_CHAPTER_ID = "chapter-1";

interface ChapterSeed {
  readonly id: string;
  readonly number: string;
  readonly name: string;
  readonly hue: number;
  readonly pageCount: number;
}

const CHAPTER_SEEDS: readonly ChapterSeed[] = [
  { id: "chapter-1", number: "1", name: "The Arrival", hue: 205, pageCount: 3 },
  { id: "chapter-2", number: "2", name: "Nightfall", hue: 330, pageCount: 3 },
];

function toRef(seed: ChapterSeed): ChapterRef {
  return { id: seed.id, number: seed.number, name: seed.name };
}

function svgDataUrl(seed: ChapterSeed, pageIndex: number): string {
  const page = pageIndex + 1;
  const hue = seed.hue;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${PAGE_WIDTH}" height="${PAGE_HEIGHT}" viewBox="0 0 ${PAGE_WIDTH} ${PAGE_HEIGHT}">
  <defs>
    <linearGradient id="bg" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="hsl(${hue} 65% 42%)"/>
      <stop offset="1" stop-color="hsl(${(hue + 40) % 360} 55% 14%)"/>
    </linearGradient>
  </defs>
  <rect width="${PAGE_WIDTH}" height="${PAGE_HEIGHT}" fill="url(#bg)"/>
  <circle cx="400" cy="470" r="190" fill="rgba(255,255,255,0.08)"/>
  <circle cx="400" cy="470" r="140" fill="rgba(255,255,255,0.08)"/>
  <text x="400" y="500" fill="#ffffff" font-family="system-ui, sans-serif" font-size="150" font-weight="700" text-anchor="middle">${seed.number}</text>
  <text x="400" y="640" fill="#ffffff" font-family="system-ui, sans-serif" font-size="44" font-weight="600" text-anchor="middle">Page ${page} of ${seed.pageCount}</text>
  <text x="400" y="704" fill="rgba(255,255,255,0.78)" font-family="system-ui, sans-serif" font-size="34" text-anchor="middle">${seed.name}</text>
  <text x="400" y="1120" fill="rgba(255,255,255,0.55)" font-family="system-ui, sans-serif" font-size="24" text-anchor="middle">${PAGE_WIDTH} x ${PAGE_HEIGHT} generated SVG</text>
</svg>`;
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
    urlsByPage.set(`${seed.id}:${index}`, svgDataUrl(seed, index));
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
 * Builds an offline {@link ReaderSource}: two generated-SVG chapters, six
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
