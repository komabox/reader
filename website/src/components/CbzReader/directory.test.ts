import { describe, expect, it } from "vitest";
import { directoryFromRelativeFiles, openImageDirectory, readDirectoryEntry } from "./directory";

function blob(data: string, type = ""): Blob {
  return new Blob([data], { type });
}

function relativeFile(name: string, relativePath: string): File {
  const file = new File([name], name);
  Object.defineProperty(file, "webkitRelativePath", { value: relativePath });
  return file;
}

function catchError(run: () => unknown): unknown {
  try {
    run();
  } catch (error) {
    return error;
  }
  throw new Error("Expected function to throw");
}

function fileEntry(name: string, file: File): FileSystemFileEntry {
  return {
    isFile: true,
    isDirectory: false,
    name,
    file: (resolve: (file: File) => void) => resolve(file),
  } as unknown as FileSystemFileEntry;
}

function directoryEntry(name: string, batches: FileSystemEntry[][]): FileSystemDirectoryEntry {
  const remaining = [...batches];
  return {
    isFile: false,
    isDirectory: true,
    name,
    createReader: () => ({
      readEntries: (resolve: (entries: FileSystemEntry[]) => void) => {
        resolve(remaining.shift() ?? []);
      },
    }),
  } as unknown as FileSystemDirectoryEntry;
}

describe("openImageDirectory", () => {
  it("filters, normalizes, and naturally sorts image entries", () => {
    const archive = openImageDirectory(
      [
        { path: "10.jpg", file: blob("10") },
        { path: "2.png", file: blob("2") },
        { path: "1.JPG", file: blob("1") },
        { path: String.raw`sub\3.webp`, file: blob("3") },
        { path: "notes.txt", file: blob("notes") },
        { path: "__MACOSX/._1.JPG", file: blob("junk") },
        { path: ".hidden.jpg", file: blob("hidden") },
        { path: "sub/._3.webp", file: blob("junk") },
        { path: "sub/", file: blob("") },
      ],
      "My Comic",
    );
    expect(archive.title).toBe("My Comic");
    expect(archive.pages).toEqual([
      { index: 0, name: "1.JPG" },
      { index: 1, name: "2.png" },
      { index: 2, name: "10.jpg" },
      { index: 3, name: "sub/3.webp" },
    ]);
  });

  it("falls back to a generic title", () => {
    expect(openImageDirectory([{ path: "1.jpg", file: blob("1") }], "   ").title).toBe(
      "Selected folder",
    );
  });

  it("returns page Blobs with MIME types and honours abort", async () => {
    const jpegFile = blob("jpeg-bytes", "image/jpeg");
    const archive = openImageDirectory(
      [
        { path: "1.png", file: blob("png-bytes") },
        { path: "2.jpg", file: jpegFile },
      ],
      "Comic",
    );

    const png = await archive.readPage(0);
    expect(png.type).toBe("image/png");
    expect(new TextDecoder().decode(await png.arrayBuffer())).toBe("png-bytes");

    const jpg = await archive.readPage(1);
    expect(jpg.type).toBe("image/jpeg");
    expect(new TextDecoder().decode(await jpg.arrayBuffer())).toBe("jpeg-bytes");

    await expect(archive.readPage(99)).rejects.toMatchObject({
      name: "CbzError",
      code: "page-failed",
    });
    const controller = new AbortController();
    controller.abort();
    await expect(archive.readPage(0, controller.signal)).rejects.toMatchObject({
      name: "AbortError",
    });
  });

  it("rejects folders with no images", () => {
    expect(
      catchError(() => openImageDirectory([{ path: "notes.txt", file: blob("x") }], "Empty")),
    ).toMatchObject({ name: "CbzError", code: "no-images" });
    expect(catchError(() => openImageDirectory([], "Empty"))).toMatchObject({
      name: "CbzError",
      code: "no-images",
    });
  });
});

describe("directoryFromRelativeFiles", () => {
  it("strips the root folder and keeps relative paths", () => {
    const selection = directoryFromRelativeFiles([
      relativeFile("10.jpg", "MyComic/10.jpg"),
      relativeFile("2.jpg", "MyComic/2.jpg"),
      relativeFile("1.png", "MyComic/sub/1.png"),
      relativeFile("notes.txt", "MyComic/notes.txt"),
    ]);
    expect(selection.folderName).toBe("MyComic");
    expect(selection.entries.map((entry) => entry.path)).toEqual([
      "10.jpg",
      "2.jpg",
      "sub/1.png",
      "notes.txt",
    ]);
  });

  it("falls back when the browser omits relative paths", () => {
    const selection = directoryFromRelativeFiles([relativeFile("loose.jpg", "")]);
    expect(selection.folderName).toBe("Selected folder");
    expect(selection.entries.map((entry) => entry.path)).toEqual(["loose.jpg"]);
  });
});

describe("readDirectoryEntry", () => {
  it("walks dropped directories recursively and skips hidden folders", async () => {
    const nested = directoryEntry("sub", [[fileEntry("1.png", relativeFile("1.png", ""))]]);
    const hidden = directoryEntry(".cache", [
      [fileEntry("skip.jpg", relativeFile("skip.jpg", ""))],
    ]);
    const root = directoryEntry("MyComic", [
      [fileEntry("2.jpg", relativeFile("2.jpg", "")), nested],
      [hidden, fileEntry("notes.txt", relativeFile("notes.txt", ""))],
      [],
    ]);

    const selection = await readDirectoryEntry(root);
    expect(selection.folderName).toBe("MyComic");
    expect(selection.entries.map((entry) => entry.path)).toEqual(["2.jpg", "sub/1.png"]);
  });
});
