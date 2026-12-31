import type { ComicArchive, ComicPage } from "./archive";
import { isImagePath, mimeTypeFor, naturalCompare } from "./imagePaths";

export type CbzErrorCode =
  | "invalid-zip"
  | "zip64"
  | "encrypted"
  | "unsupported-compression"
  | "no-images"
  | "unsupported-browser"
  | "page-failed";

export interface CbzErrorOptions {
  cause?: unknown;
}

export class CbzError extends Error {
  readonly code: CbzErrorCode;

  constructor(code: CbzErrorCode, message: string, options?: CbzErrorOptions) {
    super(message, options);
    this.name = "CbzError";
    this.code = code;
  }
}

interface ZipEntry {
  name: string;
  method: number;
  compressedSize: number;
  localHeaderOffset: number;
}

const EOCD_SIGNATURE = 0x06_05_4b_50;
const ZIP64_LOCATOR_SIGNATURE = 0x07_06_4b_50;
const CENTRAL_DIRECTORY_SIGNATURE = 0x02_01_4b_50;
const LOCAL_FILE_SIGNATURE = 0x04_03_4b_50;
const EOCD_MIN_SIZE = 22;
const MAX_COMMENT_SIZE = 0xff_ff;
const MAX_TAIL_SIZE = EOCD_MIN_SIZE + MAX_COMMENT_SIZE;

function invalidZip(message = "Not a valid ZIP archive"): CbzError {
  return new CbzError("invalid-zip", message);
}

function titleFromFileName(fileName: string): string {
  const stripped = fileName
    .trim()
    .replace(/\.(?:cbz|zip)$/i, "")
    .trim();
  return stripped || "Untitled comic";
}

function abortError(): DOMException {
  return new DOMException("Aborted", "AbortError");
}

function throwIfAborted(signal: AbortSignal | undefined): void {
  if (signal?.aborted) throw abortError();
}

function isAbortError(error: unknown): boolean {
  return error instanceof Error && error.name === "AbortError";
}

function concatChunks(chunks: readonly Uint8Array[], totalLength: number): Uint8Array<ArrayBuffer> {
  const output = new Uint8Array(totalLength);
  let offset = 0;
  for (const chunk of chunks) {
    output.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return output;
}

function rawDeflateStream(): DecompressionStream {
  if (typeof DecompressionStream === "undefined") {
    throw new CbzError("unsupported-browser", "This browser cannot decompress deflate data");
  }

  try {
    return new DecompressionStream("deflate-raw");
  } catch (error) {
    throw new CbzError("unsupported-browser", "This browser cannot decompress deflate data", {
      cause: error,
    });
  }
}

async function inflateRaw(
  compressed: Uint8Array<ArrayBuffer>,
  signal: AbortSignal | undefined,
): Promise<Uint8Array<ArrayBuffer>> {
  const stream = rawDeflateStream();
  const writer = stream.writable.getWriter();
  const reader = stream.readable.getReader();
  const chunks: Uint8Array[] = [];
  let totalLength = 0;

  const writePromise = (async () => {
    await writer.write(compressed);
    await writer.close();
  })();
  writePromise.catch(() => {});

  try {
    for (;;) {
      throwIfAborted(signal);
      const { done, value } = await reader.read();
      if (done) break;
      if (value !== undefined) {
        chunks.push(value);
        totalLength += value.byteLength;
      }
    }
    await writePromise;
  } catch (error) {
    await writer.abort().catch(() => {});
    throw error;
  } finally {
    reader.releaseLock();
  }

  throwIfAborted(signal);
  return concatChunks(chunks, totalLength);
}

export async function openCbz(file: Blob, fileName: string): Promise<ComicArchive> {
  if (file.size < EOCD_MIN_SIZE) throw invalidZip();

  const tailLength = Math.min(file.size, MAX_TAIL_SIZE);
  const tailStart = file.size - tailLength;
  const tailBytes = new Uint8Array(await file.slice(tailStart).arrayBuffer());
  const tailView = new DataView(tailBytes.buffer, tailBytes.byteOffset, tailBytes.byteLength);

  let eocdOffset = -1;
  for (let offset = tailBytes.length - EOCD_MIN_SIZE; offset >= 0; offset -= 1) {
    if (tailView.getUint32(offset, true) !== EOCD_SIGNATURE) continue;
    const commentLength = tailView.getUint16(offset + 20, true);
    if (offset + EOCD_MIN_SIZE + commentLength === tailBytes.length) {
      eocdOffset = offset;
      break;
    }
  }
  if (eocdOffset < 0) throw invalidZip("End of central directory record not found");

  const disk = tailView.getUint16(eocdOffset + 4, true);
  const centralDirectoryDisk = tailView.getUint16(eocdOffset + 6, true);
  const entriesOnDisk = tailView.getUint16(eocdOffset + 8, true);
  const totalEntries = tailView.getUint16(eocdOffset + 10, true);
  const centralDirectorySize = tailView.getUint32(eocdOffset + 12, true);
  const centralDirectoryOffset = tailView.getUint32(eocdOffset + 16, true);

  const absoluteEocdOffset = tailStart + eocdOffset;
  let hasZip64Locator = false;
  if (absoluteEocdOffset >= 20) {
    const locatorBytes = new Uint8Array(
      await file.slice(absoluteEocdOffset - 20, absoluteEocdOffset - 16).arrayBuffer(),
    );
    hasZip64Locator =
      new DataView(locatorBytes.buffer, locatorBytes.byteOffset, 4).getUint32(0, true) ===
      ZIP64_LOCATOR_SIGNATURE;
  }
  if (
    hasZip64Locator ||
    totalEntries === 0xff_ff ||
    centralDirectorySize === 0xff_ff_ff_ff ||
    centralDirectoryOffset === 0xff_ff_ff_ff
  ) {
    throw new CbzError("zip64", "ZIP64 archives are not supported");
  }

  if (disk !== 0 || centralDirectoryDisk !== 0 || entriesOnDisk !== totalEntries) {
    throw invalidZip("Multi-disk ZIP archives are not supported");
  }

  if (centralDirectoryOffset + centralDirectorySize > absoluteEocdOffset) {
    throw invalidZip("Central directory range is out of bounds");
  }

  const centralBytes = new Uint8Array(
    await file
      .slice(centralDirectoryOffset, centralDirectoryOffset + centralDirectorySize)
      .arrayBuffer(),
  );
  const centralView = new DataView(
    centralBytes.buffer,
    centralBytes.byteOffset,
    centralBytes.byteLength,
  );
  const decoder = new TextDecoder("utf-8");
  const imageEntries: ZipEntry[] = [];
  let cursor = 0;

  for (let index = 0; index < totalEntries; index += 1) {
    if (cursor + 46 > centralBytes.length) throw invalidZip("Central directory is truncated");
    if (centralView.getUint32(cursor, true) !== CENTRAL_DIRECTORY_SIGNATURE) {
      throw invalidZip("Central directory entry is malformed");
    }

    const flags = centralView.getUint16(cursor + 8, true);
    const method = centralView.getUint16(cursor + 10, true);
    const compressedSize = centralView.getUint32(cursor + 20, true);
    const uncompressedSize = centralView.getUint32(cursor + 24, true);
    const nameLength = centralView.getUint16(cursor + 28, true);
    const extraLength = centralView.getUint16(cursor + 30, true);
    const commentLength = centralView.getUint16(cursor + 32, true);
    const diskStart = centralView.getUint16(cursor + 34, true);
    const localHeaderOffset = centralView.getUint32(cursor + 42, true);

    const nameStart = cursor + 46;
    const nameEnd = nameStart + nameLength;
    const recordEnd = nameEnd + extraLength + commentLength;
    if (recordEnd > centralBytes.length) throw invalidZip("Central directory entry is truncated");

    const name = decoder.decode(centralBytes.subarray(nameStart, nameEnd)).replaceAll("\\", "/");
    cursor = recordEnd;

    if ((flags & 0x1) !== 0) {
      throw new CbzError("encrypted", "Encrypted ZIP archives are not supported");
    }
    if (diskStart !== 0) throw invalidZip("Multi-disk ZIP archives are not supported");
    if (
      compressedSize === 0xff_ff_ff_ff ||
      uncompressedSize === 0xff_ff_ff_ff ||
      localHeaderOffset === 0xff_ff_ff_ff
    ) {
      throw new CbzError("zip64", "ZIP64 archives are not supported");
    }

    if (!isImagePath(name)) continue;
    if (method !== 0 && method !== 8) {
      throw new CbzError("unsupported-compression", `Unsupported ZIP compression method ${method}`);
    }

    imageEntries.push({ name, method, compressedSize, localHeaderOffset });
  }

  imageEntries.sort((left, right) => naturalCompare(left.name, right.name));
  if (imageEntries.length === 0) {
    throw new CbzError("no-images", "Archive contains no readable images");
  }
  if (imageEntries.some((entry) => entry.method === 8)) {
    rawDeflateStream();
  }

  const pages: ComicPage[] = imageEntries.map((entry, index) => ({ index, name: entry.name }));

  async function readPage(index: number, signal?: AbortSignal): Promise<Blob> {
    throwIfAborted(signal);
    const entry = imageEntries[index];
    if (entry === undefined) {
      throw new CbzError("page-failed", `Page ${index + 1} does not exist`);
    }

    try {
      const headerBytes = new Uint8Array(
        await file.slice(entry.localHeaderOffset, entry.localHeaderOffset + 30).arrayBuffer(),
      );
      throwIfAborted(signal);
      if (headerBytes.length < 30) {
        throw new CbzError("page-failed", `Local header for ${entry.name} is truncated`);
      }
      const headerView = new DataView(
        headerBytes.buffer,
        headerBytes.byteOffset,
        headerBytes.byteLength,
      );
      if (headerView.getUint32(0, true) !== LOCAL_FILE_SIGNATURE) {
        throw new CbzError("page-failed", `Local header for ${entry.name} is invalid`);
      }

      const nameLength = headerView.getUint16(26, true);
      const extraLength = headerView.getUint16(28, true);
      const dataStart = entry.localHeaderOffset + 30 + nameLength + extraLength;
      const dataEnd = dataStart + entry.compressedSize;
      if (dataEnd > file.size) {
        throw new CbzError("page-failed", `Data for ${entry.name} is out of bounds`);
      }

      const compressedBytes = new Uint8Array(await file.slice(dataStart, dataEnd).arrayBuffer());
      throwIfAborted(signal);

      const bytes =
        entry.method === 0 ? compressedBytes : await inflateRaw(compressedBytes, signal);
      throwIfAborted(signal);
      return new Blob([new Uint8Array(bytes)], { type: mimeTypeFor(entry.name) });
    } catch (error) {
      if (error instanceof CbzError || isAbortError(error)) throw error;
      throw new CbzError("page-failed", `Could not read page ${entry.name}`, { cause: error });
    }
  }

  return {
    title: titleFromFileName(fileName),
    pages,
    readPage,
  };
}
