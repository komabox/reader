export interface ComicPage {
  index: number;
  name: string;
}

export interface ComicArchive {
  title: string;
  pages: readonly ComicPage[];
  readPage(index: number, signal?: AbortSignal): Promise<Blob>;
}
