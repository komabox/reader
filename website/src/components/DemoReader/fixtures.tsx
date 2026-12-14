import type { ChapterRef, ReaderChapter, ReaderPage, ReaderSource } from "@erid3/komabox-reader";
import ChapterRow from "./ChapterRow";

const PAGE_WIDTH = 900;
const PAGE_HEIGHT = 1300;

interface DemoChapter {
  id: string;
  number: string;
  name: string;
  pageCount: number;
}

const CHAPTERS: readonly DemoChapter[] = [
  { id: "chapter-1", number: "1", name: "Ichi", pageCount: 4 },
  { id: "chapter-2", number: "2", name: "Ni", pageCount: 4 },
  { id: "chapter-3", number: "3", name: "San", pageCount: 4 },
];

function refFor(chapter: DemoChapter): ChapterRef {
  return { id: chapter.id, number: chapter.number, name: chapter.name };
}

function pageSvg(chapter: DemoChapter, pageIndex: number): string {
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
    <text x="${center}" y="${PAGE_HEIGHT / 2 + 110}" fill="${muted}" font-family="system-ui, sans-serif" font-size="28" text-anchor="middle">Chapter ${chapter.number} · ${chapter.name}</text>
  </svg>`;
}

function dataUrl(svg: string): string {
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}

const urls = new Map<string, string>();
const pages = new Map<string, ReaderPage[]>();

for (const chapter of CHAPTERS) {
  const entries: ReaderPage[] = [];
  for (let index = 0; index < chapter.pageCount; index += 1) {
    entries.push({
      index,
      name: `${chapter.id}-${String(index + 1).padStart(2, "0")}.svg`,
      width: PAGE_WIDTH,
      height: PAGE_HEIGHT,
    });
    urls.set(`${chapter.id}:${index}`, dataUrl(pageSvg(chapter, index)));
  }
  pages.set(chapter.id, entries);
}

function chapterFor(id: string | undefined): ReaderChapter | undefined {
  const chapter = CHAPTERS.find((entry) => entry.id === (id ?? "chapter-1"));
  if (chapter === undefined) return undefined;
  const chapterIndex = CHAPTERS.indexOf(chapter);
  const previousChapter = chapterIndex > 0 ? CHAPTERS[chapterIndex - 1] : undefined;
  const nextChapter = chapterIndex < CHAPTERS.length - 1 ? CHAPTERS[chapterIndex + 1] : undefined;
  return {
    id: chapter.id,
    number: chapter.number,
    name: chapter.name,
    pages: pages.get(chapter.id) ?? [],
    ready: true,
    prev: previousChapter === undefined ? null : refFor(previousChapter),
    next: nextChapter === undefined ? null : refFor(nextChapter),
  };
}

function dataUrlToBlob(value: string): Blob {
  const comma = value.indexOf(",");
  if (!value.startsWith("data:") || comma === -1) {
    throw new Error("Demo page is not a data URL");
  }
  const metadata = value.slice(5, comma);
  const payload = value.slice(comma + 1);
  const mimeType = metadata.split(";")[0] ?? "image/svg+xml";
  return new Blob([decodeURIComponent(payload)], { type: mimeType });
}

export function createDemoSource(): ReaderSource {
  return {
    async loadChapter({ chapterId, signal }) {
      if (signal.aborted) throw new DOMException("Aborted", "AbortError");
      const chapter = chapterFor(chapterId);
      if (chapter === undefined) throw new Error(`Unknown demo chapter: ${chapterId ?? "default"}`);
      return { ...chapter, pages: chapter.pages.map((page) => ({ ...page })) };
    },

    resolvePageUrl(page, chapter) {
      const url = urls.get(`${chapter.id}:${page.index}`);
      if (url === undefined) throw new Error(`Missing demo page ${chapter.id}/${page.index}`);
      return url;
    },

    async fetchPage(url, { signal }) {
      if (signal.aborted) throw new DOMException("Aborted", "AbortError");
      return dataUrlToBlob(url);
    },

    async loadChapterList(signal) {
      if (signal.aborted) throw new DOMException("Aborted", "AbortError");
      // `content` is host-rendered markup: the demo rows show the chapter
      // number next to the name, while the flat label stays accessible.
      return CHAPTERS.map((chapter) => ({
        ...refFor(chapter),
        content: <ChapterRow number={chapter.number} name={chapter.name} />,
      }));
    },
  };
}
