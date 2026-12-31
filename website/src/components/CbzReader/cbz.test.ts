import { DecompressionStream as NodeDecompressionStream } from "node:stream/web";
import { deflateRawSync } from "node:zlib";
import { beforeAll, describe, expect, it } from "vitest";
import { openCbz } from "./cbz";

interface ZipFixtureEntry {
  name: string;
  data: string | Uint8Array;
  method?: number;
  flags?: number;
  localSizes?: "zero";
}

interface ZipFixtureOptions {
  comment?: Uint8Array;
  zip64?: boolean;
  disk?: number;
  truncateCentralDirBy?: number;
  badLocalSignature?: boolean;
  truncateDataBy?: number;
}

const encoder = new TextEncoder();

function bytesOf(data: string | Uint8Array): Uint8Array {
  return typeof data === "string" ? encoder.encode(data) : data;
}

function concat(parts: readonly Uint8Array[]): Uint8Array {
  const total = parts.reduce((sum, part) => sum + part.length, 0);
  const output = new Uint8Array(total);
  let offset = 0;
  for (const part of parts) {
    output.set(part, offset);
    offset += part.length;
  }
  return output;
}

function u16(value: number): Uint8Array {
  const buffer = new Uint8Array(2);
  new DataView(buffer.buffer).setUint16(0, value, true);
  return buffer;
}

function u32(value: number): Uint8Array {
  const buffer = new Uint8Array(4);
  new DataView(buffer.buffer).setUint32(0, value, true);
  return buffer;
}

function buildZip(entries: readonly ZipFixtureEntry[], options: ZipFixtureOptions = {}): Blob {
  const localParts: Uint8Array[] = [];
  const centralParts: Uint8Array[] = [];
  let localOffset = 0;

  for (const entry of entries) {
    const nameBytes = encoder.encode(entry.name);
    const raw = bytesOf(entry.data);
    const method = entry.method ?? 8;
    const flags = entry.flags ?? 0;
    const payload = method === 8 ? new Uint8Array(deflateRawSync(raw)) : raw;
    const storedSize = entry.localSizes === "zero" ? 0 : payload.length;
    const uncompressedSize = entry.localSizes === "zero" ? 0 : raw.length;

    const localHeader = concat([
      u32(options.badLocalSignature === true ? 0xde_ad_be_ef : 0x04_03_4b_50),
      u16(20),
      u16(flags | (entry.localSizes === "zero" ? 0x8 : 0)),
      u16(method),
      u16(0),
      u16(0),
      u32(0),
      u32(storedSize),
      u32(uncompressedSize),
      u16(nameBytes.length),
      u16(0),
      nameBytes,
    ]);

    const centralHeader = concat([
      u32(0x02_01_4b_50),
      u16(20),
      u16(20),
      u16(flags),
      u16(method),
      u16(0),
      u16(0),
      u32(0),
      u32(options.truncateDataBy !== undefined ? 0x7f_ff_ff_ff : payload.length),
      u32(raw.length),
      u16(nameBytes.length),
      u16(0),
      u16(0),
      u16(0),
      u16(0),
      u32(0),
      u32(localOffset),
      nameBytes,
    ]);

    localParts.push(localHeader, payload);
    centralParts.push(centralHeader);
    localOffset += localHeader.length + payload.length;
  }

  const centralDirectory = concat(centralParts);
  const comment = options.comment ?? new Uint8Array(0);
  const zip64 = options.zip64 === true;

  const eocd = concat([
    u32(0x06_05_4b_50),
    u16(options.disk ?? 0),
    u16(0),
    u16(entries.length),
    u16(zip64 ? 0xff_ff : entries.length),
    u32(zip64 ? 0xff_ff_ff_ff : centralDirectory.length),
    u32(zip64 ? 0xff_ff_ff_ff : localOffset),
    u16(comment.length),
    comment,
  ]);

  let archive = concat([...localParts, centralDirectory, eocd]);
  if (options.truncateCentralDirBy !== undefined) {
    archive = archive.subarray(0, archive.length - options.truncateCentralDirBy);
  }
  return new Blob([new Uint8Array(archive)]);
}

function image(name: string, overrides: Partial<ZipFixtureEntry> = {}): ZipFixtureEntry {
  return { name, data: `image:${name}`, ...overrides };
}

beforeAll(() => {
  if (globalThis.DecompressionStream === undefined) {
    globalThis.DecompressionStream =
      NodeDecompressionStream as unknown as typeof DecompressionStream;
  }
});

describe("openCbz", () => {
  it("strips the archive extension from the title", async () => {
    const zip = buildZip([image("1.jpg")]);
    expect((await openCbz(zip, "My Comic.CBZ")).title).toBe("My Comic");
    expect((await openCbz(zip, "archive.zip")).title).toBe("archive");
    expect((await openCbz(zip, "")).title).toBe("Untitled comic");
  });

  it("keeps image entries, normalizes paths, and sorts naturally", async () => {
    const archive = await openCbz(
      buildZip([
        image("page10.jpg"),
        image("page2.jpg"),
        image("page1.JPG"),
        image(String.raw`folder\page3.PNG`),
        image("notes.txt"),
        image("__MACOSX/._page1.JPG"),
        image("folder/._page3.PNG"),
        image("folder/.hidden.jpg"),
        { name: "folder/", data: "" },
        image("readme.jpeg"),
      ]),
      "comic.cbz",
    );
    expect(archive.pages).toEqual([
      { index: 0, name: "folder/page3.PNG" },
      { index: 1, name: "page1.JPG" },
      { index: 2, name: "page2.jpg" },
      { index: 3, name: "page10.jpg" },
      { index: 4, name: "readme.jpeg" },
    ]);
  });

  it("handles a trailing EOCD comment containing a fake signature", async () => {
    const comment = encoder.encode("junkPK\u0005\u0006junk");
    const archive = await openCbz(buildZip([image("1.jpg")], { comment }), "c.cbz");
    expect(archive.pages.map((page) => page.name)).toEqual(["1.jpg"]);
  });

  it.each([
    ["not a zip", new Blob(["hello"]), "invalid-zip"],
    ["no images", buildZip([{ name: "notes.txt", data: "x" }]), "no-images"],
    ["encrypted image", buildZip([image("1.jpg", { flags: 1 })]), "encrypted"],
    ["unsupported method", buildZip([image("1.jpg", { method: 9 })]), "unsupported-compression"],
    ["zip64", buildZip([image("1.jpg")], { zip64: true }), "zip64"],
    ["multi-disk", buildZip([image("1.jpg")], { disk: 1 }), "invalid-zip"],
    [
      "truncated directory",
      buildZip([image("1.jpg")], { truncateCentralDirBy: 10 }),
      "invalid-zip",
    ],
  ])("rejects %s", async (_label, blob, code) => {
    await expect(openCbz(blob, "x.cbz")).rejects.toMatchObject({ name: "CbzError", code });
  });

  it("extracts stored and deflated pages with the right MIME type", async () => {
    const stored = new Uint8Array([1, 2, 3]);
    const deflated = new TextEncoder().encode("deflated image bytes ".repeat(20));
    const archive = await openCbz(
      buildZip([
        { name: "1.png", data: stored, method: 0 },
        { name: "2.jpg", data: deflated, method: 8 },
      ]),
      "comic.cbz",
    );
    const png = await archive.readPage(0);
    expect(png.type).toBe("image/png");
    expect(new Uint8Array(await png.arrayBuffer())).toEqual(stored);
    const jpg = await archive.readPage(1);
    expect(jpg.type).toBe("image/jpeg");
    expect(new TextDecoder().decode(await jpg.arrayBuffer())).toBe(
      "deflated image bytes ".repeat(20),
    );
  });

  it("reads entries that rely on a data descriptor", async () => {
    const archive = await openCbz(buildZip([image("1.webp", { localSizes: "zero" })]), "c.cbz");
    expect((await archive.readPage(0)).type).toBe("image/webp");
  });

  it("rejects corrupt local data with page-failed", async () => {
    for (const options of [{ badLocalSignature: true }, { truncateDataBy: 4 }]) {
      const archive = await openCbz(buildZip([image("1.jpg")], options), "c.cbz");
      await expect(archive.readPage(0)).rejects.toMatchObject({
        name: "CbzError",
        code: "page-failed",
      });
    }
    const archive = await openCbz(buildZip([image("1.jpg")]), "c.cbz");
    await expect(archive.readPage(99)).rejects.toMatchObject({
      name: "CbzError",
      code: "page-failed",
    });
  });

  it("rejects deflated archives with unsupported-browser when raw deflate is unavailable", async () => {
    const saved = globalThis.DecompressionStream;
    try {
      // @ts-expect-error deliberately remove the API
      globalThis.DecompressionStream = undefined;
      await expect(
        openCbz(buildZip([{ name: "1.jpg", data: "deflated ".repeat(30), method: 8 }]), "c.cbz"),
      ).rejects.toMatchObject({ name: "CbzError", code: "unsupported-browser" });
      await expect(
        openCbz(
          buildZip([
            { name: "1.png", data: "stored", method: 0 },
            { name: "2.jpg", data: "deflated ".repeat(30), method: 8 },
          ]),
          "c.cbz",
        ),
      ).rejects.toMatchObject({ name: "CbzError", code: "unsupported-browser" });

      const stored = await openCbz(
        buildZip([{ name: "1.png", data: "stored", method: 0 }]),
        "c.cbz",
      );
      expect(new TextDecoder().decode(await (await stored.readPage(0)).arrayBuffer())).toBe(
        "stored",
      );
    } finally {
      globalThis.DecompressionStream = saved;
    }
  });

  it("maps a DecompressionStream constructor failure to unsupported-browser", async () => {
    const saved = globalThis.DecompressionStream;
    class UnsupportedDecompressionStream {
      constructor() {
        throw new TypeError("Unsupported compression format: deflate-raw");
      }
    }
    try {
      globalThis.DecompressionStream =
        UnsupportedDecompressionStream as unknown as typeof DecompressionStream;
      await expect(
        openCbz(buildZip([{ name: "1.jpg", data: "deflated ".repeat(30), method: 8 }]), "c.cbz"),
      ).rejects.toMatchObject({ name: "CbzError", code: "unsupported-browser" });
    } finally {
      globalThis.DecompressionStream = saved;
    }
  });

  it("rejects page reads with unsupported-browser if the API disappears after opening", async () => {
    const archive = await openCbz(
      buildZip([{ name: "1.jpg", data: "deflated ".repeat(30), method: 8 }]),
      "c.cbz",
    );
    const saved = globalThis.DecompressionStream;
    try {
      // @ts-expect-error deliberately remove the API
      globalThis.DecompressionStream = undefined;
      await expect(archive.readPage(0)).rejects.toMatchObject({
        name: "CbzError",
        code: "unsupported-browser",
      });
    } finally {
      globalThis.DecompressionStream = saved;
    }
  });

  it("rejects aborted page reads with AbortError", async () => {
    const archive = await openCbz(buildZip([image("1.jpg")]), "c.cbz");
    const controller = new AbortController();
    controller.abort();
    await expect(archive.readPage(0, controller.signal)).rejects.toMatchObject({
      name: "AbortError",
    });
  });
});
