import type { ComicArchive, ComicPage } from "./archive";
import { CbzError } from "./cbz";
import { isImagePath, mimeTypeFor, naturalCompare } from "./imagePaths";

export interface ImageFileEntry {
  path: string;
  file: Blob;
}

export interface DirectorySelection {
  folderName: string;
  entries: readonly ImageFileEntry[];
}

function normalizePath(path: string): string {
  return path.replaceAll("\\", "/").replace(/^(?:\.\/|\/)+/, "");
}

function abortError(): DOMException {
  return new DOMException("Aborted", "AbortError");
}

export function openImageDirectory(
  entries: readonly ImageFileEntry[],
  folderName: string,
): ComicArchive {
  const imageEntries: { name: string; file: Blob }[] = [];
  for (const entry of entries) {
    const name = normalizePath(entry.path);
    if (isImagePath(name)) imageEntries.push({ name, file: entry.file });
  }
  imageEntries.sort((left, right) => naturalCompare(left.name, right.name));

  if (imageEntries.length === 0) {
    throw new CbzError("no-images", "Folder contains no readable images");
  }

  const pages: ComicPage[] = imageEntries.map((entry, index) => ({
    index,
    name: entry.name,
  }));

  async function readPage(index: number, signal?: AbortSignal): Promise<Blob> {
    if (signal?.aborted) throw abortError();
    const entry = imageEntries[index];
    if (entry === undefined) {
      throw new CbzError("page-failed", `Page ${index + 1} does not exist`);
    }
    if (entry.file.type.startsWith("image/")) return entry.file;
    return new Blob([entry.file], { type: mimeTypeFor(entry.name) });
  }

  return {
    title: folderName.trim() || "Selected folder",
    pages,
    readPage,
  };
}

export function directoryFromRelativeFiles(files: readonly File[]): DirectorySelection {
  let folderName = "";
  const entries: ImageFileEntry[] = [];

  for (const file of files) {
    const relative = normalizePath(file.webkitRelativePath || file.name);
    const slashIndex = relative.indexOf("/");
    if (slashIndex > 0) {
      const root = relative.slice(0, slashIndex);
      if (folderName === "") folderName = root;
      entries.push({ path: relative.slice(slashIndex + 1), file });
    } else {
      entries.push({ path: relative, file });
    }
  }

  return { folderName: folderName || "Selected folder", entries };
}

function isDirectoryEntry(entry: FileSystemEntry): entry is FileSystemDirectoryEntry {
  return entry.isDirectory;
}

function isFileEntry(entry: FileSystemEntry): entry is FileSystemFileEntry {
  return entry.isFile;
}

function readFileEntry(fileEntry: FileSystemFileEntry): Promise<File> {
  return new Promise((resolve, reject) => {
    fileEntry.file(resolve, reject);
  });
}

function readDirectoryBatch(reader: FileSystemDirectoryReader): Promise<FileSystemEntry[]> {
  return new Promise((resolve, reject) => {
    reader.readEntries(resolve, reject);
  });
}

async function collectDirectoryEntries(
  directory: FileSystemDirectoryEntry,
  prefix: string,
  collected: ImageFileEntry[],
): Promise<void> {
  const reader = directory.createReader();
  for (;;) {
    const batch = await readDirectoryBatch(reader);
    if (batch.length === 0) break;

    for (const child of batch) {
      const path = prefix === "" ? child.name : `${prefix}/${child.name}`;
      if (isDirectoryEntry(child)) {
        if (child.name.startsWith(".") || child.name === "__MACOSX") continue;
        await collectDirectoryEntries(child, path, collected);
      } else if (isFileEntry(child) && isImagePath(path)) {
        const file = await readFileEntry(child);
        collected.push({ path, file });
      }
    }
  }
}

export async function readDirectoryEntry(
  root: FileSystemDirectoryEntry,
): Promise<DirectorySelection> {
  const entries: ImageFileEntry[] = [];
  await collectDirectoryEntries(root, "", entries);
  return { folderName: root.name.trim() || "Selected folder", entries };
}
