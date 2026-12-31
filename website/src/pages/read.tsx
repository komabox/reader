import Head from "@docusaurus/Head";
import Link from "@docusaurus/Link";
import useDocusaurusContext from "@docusaurus/useDocusaurusContext";
import Layout from "@theme/Layout";
import type { ReaderSource } from "komabox-reader";
import { lazy, Suspense, useCallback, useEffect, useRef, useState } from "react";
import type { ChangeEvent, DragEvent as ReactDragEvent } from "react";
import type { ComicArchive } from "../components/CbzReader/archive";
import { CbzError, openCbz } from "../components/CbzReader/cbz";
import type { CbzErrorCode } from "../components/CbzReader/cbz";
import { CBZ_CHAPTER_ID, createCbzSource } from "../components/CbzReader/cbzSource";
import {
  directoryFromRelativeFiles,
  openImageDirectory,
  readDirectoryEntry,
} from "../components/CbzReader/directory";
import type { DirectorySelection } from "../components/CbzReader/directory";
import {
  READ_CBZ_DESCRIPTION,
  READ_CBZ_FAQ,
  READ_CBZ_TITLE,
  buildReadCbzJsonLd,
  serializeJsonLd,
  siteRootUrl,
} from "../components/CbzReader/seo";
import styles from "./read.module.css";

const ReaderView = lazy(() => import("../components/CbzReader/ReaderView"));

type ReadState =
  | { kind: "idle" }
  | { kind: "opening"; fileName: string }
  | { kind: "error"; message: string }
  | { kind: "reading"; archive: ComicArchive; source: ReaderSource };

const ERROR_MESSAGES: Record<CbzErrorCode, string> = {
  "invalid-zip": "That file isn't a valid CBZ or ZIP archive.",
  zip64: "This archive uses ZIP64, which isn't supported here yet.",
  encrypted: "This archive is encrypted, so it can't be opened here.",
  "unsupported-compression": "This archive uses a compression method this reader doesn't support.",
  "no-images":
    "This file or folder doesn't contain any readable images (JPG, PNG, WebP, GIF, AVIF, BMP).",
  "unsupported-browser":
    "This browser can't unzip CBZ files. Try a recent version of Chrome, Firefox, or Safari.",
  "page-failed": "A page in this archive couldn't be read.",
};

function messageForError(error: unknown): string {
  if (error instanceof CbzError) return ERROR_MESSAGES[error.code];
  return "Couldn't open this file or folder.";
}

function isDirectoryEntry(
  entry: FileSystemEntry | null | undefined,
): entry is FileSystemDirectoryEntry {
  return entry !== null && entry !== undefined && entry.isDirectory;
}

function useSiteTheme(): "dark" | "light" {
  const [theme, setTheme] = useState<"dark" | "light">("dark");

  useEffect(() => {
    const root = document.documentElement;
    const sync = () => setTheme(root.dataset.theme === "light" ? "light" : "dark");
    sync();
    const observer = new MutationObserver(sync);
    observer.observe(root, { attributes: true, attributeFilter: ["data-theme"] });
    return () => observer.disconnect();
  }, []);

  return theme;
}

function hasDraggedFiles(event: ReactDragEvent<HTMLElement>): boolean {
  return Array.from(event.dataTransfer.types).includes("Files");
}

export default function ReadPage() {
  const [state, setState] = useState<ReadState>({ kind: "idle" });
  const { siteConfig } = useDocusaurusContext();
  const [dragActive, setDragActive] = useState(false);
  const siteTheme = useSiteTheme();
  const requestIdRef = useRef(0);
  const dragDepthRef = useRef(0);
  const focusDropZoneRef = useRef(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const folderInputRef = useRef<HTMLInputElement>(null);
  const dropButtonRef = useRef<HTMLButtonElement>(null);

  useEffect(
    () => () => {
      requestIdRef.current += 1;
    },
    [],
  );

  const openFile = useCallback(async (file: File) => {
    const requestId = requestIdRef.current + 1;
    requestIdRef.current = requestId;
    dragDepthRef.current = 0;
    setDragActive(false);
    setState({ kind: "opening", fileName: file.name });

    try {
      const archive = await openCbz(file, file.name);
      if (requestIdRef.current !== requestId) return;
      const source = createCbzSource(archive);
      setState({ kind: "reading", archive, source });
    } catch (error) {
      if (requestIdRef.current !== requestId) return;
      setState({ kind: "error", message: messageForError(error) });
    }
  }, []);

  const openFiles = useCallback(
    (files: readonly File[]) => {
      if (files.length === 0) return;
      if (files.length > 1) {
        setState({ kind: "error", message: "Drop one .cbz file or folder at a time." });
        return;
      }
      const file = files[0];
      if (file !== undefined) void openFile(file);
    },
    [openFile],
  );

  const openDirectory = useCallback(
    async (
      loadSelection: () => DirectorySelection | Promise<DirectorySelection>,
      label: string,
    ) => {
      const requestId = requestIdRef.current + 1;
      requestIdRef.current = requestId;
      dragDepthRef.current = 0;
      setDragActive(false);
      setState({ kind: "opening", fileName: label });

      try {
        const selection = await loadSelection();
        if (requestIdRef.current !== requestId) return;
        const archive = openImageDirectory(selection.entries, selection.folderName);
        const source = createCbzSource(archive);
        setState({ kind: "reading", archive, source });
      } catch (error) {
        if (requestIdRef.current !== requestId) return;
        setState({ kind: "error", message: messageForError(error) });
      }
    },
    [],
  );

  const handleFileChange = (event: ChangeEvent<HTMLInputElement>) => {
    if (event.target.files !== null) openFiles(Array.from(event.target.files));
    event.target.value = "";
  };

  const handleFolderChange = (event: ChangeEvent<HTMLInputElement>) => {
    if (event.target.files !== null && event.target.files.length > 0) {
      const selection = directoryFromRelativeFiles(Array.from(event.target.files));
      void openDirectory(() => selection, selection.folderName);
    }
    event.target.value = "";
  };

  const handleDragEnter = (event: ReactDragEvent<HTMLDivElement>) => {
    if (!hasDraggedFiles(event)) return;
    event.preventDefault();
    dragDepthRef.current += 1;
    setDragActive(true);
  };

  const handleDragOver = (event: ReactDragEvent<HTMLDivElement>) => {
    if (!hasDraggedFiles(event)) return;
    event.preventDefault();
    event.dataTransfer.dropEffect = "copy";
    setDragActive(true);
  };

  const handleDragLeave = () => {
    dragDepthRef.current = Math.max(0, dragDepthRef.current - 1);
    if (dragDepthRef.current === 0) setDragActive(false);
  };

  const handleDrop = (event: ReactDragEvent<HTMLDivElement>) => {
    if (!hasDraggedFiles(event)) return;
    event.preventDefault();
    dragDepthRef.current = 0;
    setDragActive(false);

    const items = Array.from(event.dataTransfer.items).filter((item) => item.kind === "file");
    const entries = items.map((item) => item.webkitGetAsEntry());
    if (entries.length === 1) {
      const entry = entries[0];
      if (isDirectoryEntry(entry)) {
        void openDirectory(() => readDirectoryEntry(entry), entry.name || "Selected folder");
        return;
      }
    }
    openFiles(Array.from(event.dataTransfer.files));
  };

  const reading = state.kind === "reading";
  const suppressWindowDrops = state.kind === "opening" || reading;

  useEffect(() => {
    if (!suppressWindowDrops) return;

    const preventFileDrop = (event: DragEvent) => {
      if (event.dataTransfer?.types.includes("Files") === true) event.preventDefault();
    };

    window.addEventListener("dragover", preventFileDrop);
    window.addEventListener("drop", preventFileDrop);
    return () => {
      window.removeEventListener("dragover", preventFileDrop);
      window.removeEventListener("drop", preventFileDrop);
    };
  }, [suppressWindowDrops]);

  useEffect(() => {
    if (!reading) return;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = previousOverflow;
    };
  }, [reading]);

  useEffect(() => {
    if (state.kind !== "idle" || !focusDropZoneRef.current) return;
    focusDropZoneRef.current = false;
    dropButtonRef.current?.focus();
  }, [state.kind]);

  const handleOpenAnother = () => {
    requestIdRef.current += 1;
    focusDropZoneRef.current = true;
    dragDepthRef.current = 0;
    setDragActive(false);
    setState({ kind: "idle" });
  };

  const rootUrl = siteRootUrl(siteConfig.url, siteConfig.baseUrl);
  const ogImage = new URL("img/og-read-cbz.webp", rootUrl).toString();
  const pageTitle = `${READ_CBZ_TITLE} | ${siteConfig.title}`;
  const jsonLd = serializeJsonLd(
    buildReadCbzJsonLd({
      siteUrl: siteConfig.url,
      baseUrl: siteConfig.baseUrl,
      siteName: siteConfig.title,
      imageUrl: ogImage,
    }),
  );

  if (state.kind === "reading") {
    const pageCount = state.archive.pages.length;
    return (
      <div className={styles.reading}>
        <header className={styles.readingBar}>
          <div className={styles.readingLeft}>
            <Link to="/" className={styles.readingHome} aria-label="Komabox Reader home">
              <img src="/reader/img/logo.svg" alt="" className={styles.readingIcon} />
            </Link>
            <div className={styles.readingMeta}>
              <span className={styles.readingTitle}>{state.archive.title}</span>
              <span className={styles.readingCount}>
                {pageCount} {pageCount === 1 ? "page" : "pages"}
              </span>
            </div>
          </div>
          <button type="button" className={styles.openAnother} onClick={handleOpenAnother}>
            Open another file
          </button>
        </header>
        <div className={styles.readerFrame}>
          <Suspense
            fallback={
              <p className={styles.readerLoading} role="status">
                Loading reader…
              </p>
            }
          >
            <ReaderView
              source={state.source}
              initialChapterId={CBZ_CHAPTER_ID}
              theme={siteTheme}
              storageKey="komabox-reader.read"
              defaultSettings={{ mode: "single" }}
            />
          </Suspense>
        </div>
      </div>
    );
  }

  const opening = state.kind === "opening";
  const dropZoneClassName = dragActive
    ? `${styles.dropZone} ${styles.dropZoneActive}`
    : styles.dropZone;

  return (
    <Layout title={READ_CBZ_TITLE} description={READ_CBZ_DESCRIPTION}>
      <Head>
        <meta property="og:type" content="website" />
        <meta property="og:image" content={ogImage} />
        <meta property="og:image:width" content="1200" />
        <meta property="og:image:height" content="630" />
        <meta
          property="og:image:alt"
          content="Read CBZ Online — free and private in your browser"
        />
        <meta name="twitter:image" content={ogImage} />
        <meta name="twitter:title" content={pageTitle} />
        <meta name="twitter:description" content={READ_CBZ_DESCRIPTION} />
        <script type="application/ld+json">{jsonLd}</script>
      </Head>
      <main className={styles.page}>
        <section className={styles.card} aria-labelledby="read-cbz-heading">
          <h1 className={styles.title} id="read-cbz-heading">
            Read CBZ Online
          </h1>
          <p className={styles.lede}>
            Open a .cbz comic or a folder of images right in your browser. No upload, no install —
            your files stay on this device.
          </p>

          <div
            className={dropZoneClassName}
            onDragEnter={handleDragEnter}
            onDragOver={handleDragOver}
            onDragLeave={handleDragLeave}
            onDrop={handleDrop}
          >
            <p className={styles.dropTitle}>Drop a .cbz file or a folder here</p>
            <div className={styles.pickActions}>
              <button
                ref={dropButtonRef}
                type="button"
                className={styles.browseButton}
                onClick={() => fileInputRef.current?.click()}
                disabled={opening}
              >
                Choose a .cbz file
              </button>
              <button
                type="button"
                className={styles.folderButton}
                onClick={() => folderInputRef.current?.click()}
                disabled={opening}
              >
                Choose folder
              </button>
            </div>
            <input
              ref={fileInputRef}
              className={styles.fileInput}
              type="file"
              accept=".cbz,application/zip"
              onChange={handleFileChange}
              tabIndex={-1}
              aria-hidden="true"
            />
            <input
              ref={folderInputRef}
              className={styles.fileInput}
              type="file"
              webkitdirectory=""
              multiple
              onChange={handleFolderChange}
              tabIndex={-1}
              aria-hidden="true"
            />
            <p className={styles.hint}>CBZ or folder of images · JPG, PNG, WebP, GIF, AVIF, BMP</p>
          </div>

          {state.kind === "opening" ? (
            <p className={styles.status} role="status">
              Opening {state.fileName}…
            </p>
          ) : null}
          {state.kind === "error" ? (
            <p className={styles.error} role="alert">
              {state.message}
            </p>
          ) : null}
          <noscript>
            <p className={styles.noscript}>
              JavaScript is required to open and read local files in your browser.
            </p>
          </noscript>
        </section>

        <div className={styles.content}>
          <section className={styles.section} aria-labelledby="how-to-read-cbz">
            <h2 id="how-to-read-cbz">How to read a CBZ online</h2>
            <ol className={styles.steps}>
              <li>
                <strong>Open this page in a modern browser.</strong> Reading compressed{" "}
                <code>.cbz</code> archives requires Chrome 103+, Firefox 113+, or Safari 16.4+ for
                native deflate support; folders of images work in most browsers.
              </li>
              <li>
                <strong>Drop your comic or choose a file.</strong> Drag a <code>.cbz</code> archive
                or an image folder onto the box above, or use “Choose a .cbz file” / “Choose
                folder”. Nothing is uploaded.
              </li>
              <li>
                <strong>Read it in the browser.</strong> Turn pages with keys, taps, or swipes, and
                switch between single-page, double-page spreads, or long strip in Settings.
              </li>
            </ol>
          </section>

          <section className={styles.section} aria-labelledby="why-read-cbz-online">
            <h2 id="why-read-cbz-online">Why read CBZ in your browser?</h2>
            <ul className={styles.featureList}>
              <li>
                <strong>Private by design.</strong> Your file is parsed and unpacked on this device;
                no comic bytes are sent to a server.
              </li>
              <li>
                <strong>No install or account.</strong> Open the page, drop a file, and start
                reading.
              </li>
              <li>
                <strong>Natural page order.</strong> Numeric filenames sort naturally (2 before 10),
                and hidden files or <code>__MACOSX</code> metadata are skipped.
              </li>
              <li>
                <strong>CBZ and image folders.</strong> Read <code>.cbz</code> archives (stored or
                deflate-compressed ZIP) or a plain folder of JPG, PNG, WebP, GIF, AVIF, or BMP
                images.
              </li>
              <li>
                <strong>A full reader.</strong> Single-page, double-page spreads, long strip, RTL
                direction, auto-scroll, keyboard shortcuts, and touch gestures.
              </li>
            </ul>
          </section>

          <section className={styles.section} aria-labelledby="what-is-cbz">
            <h2 id="what-is-cbz">What is a CBZ file?</h2>
            <p>
              CBZ is a comic archive format: a ZIP file of images (usually numbered JPG or PNG
              pages) renamed with a <code>.cbz</code> extension. Because pages are stored as
              separate images, a CBZ reader displays them in order without needing special
              conversion.
            </p>
          </section>

          <section className={styles.section} aria-labelledby="cbz-reader-faq">
            <h2 id="cbz-reader-faq">Frequently asked questions</h2>
            <div className={styles.faq}>
              {READ_CBZ_FAQ.map((entry) => (
                <div key={entry.question}>
                  <h3>{entry.question}</h3>
                  <p>{entry.answer}</p>
                </div>
              ))}
            </div>
          </section>
        </div>
      </main>
    </Layout>
  );
}
