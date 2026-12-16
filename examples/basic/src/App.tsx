import type { ReaderSettings } from "komabox-reader";
import { Reader } from "komabox-reader";
import { useState } from "react";
import { CHAPTER_IDS, createFixtureSource, FIRST_CHAPTER_ID } from "./fixtures";

// The package ships no "default settings" helper, so a controlled host declares
// the full initial object itself. These are the documented desktop defaults.
export const INITIAL_SETTINGS: ReaderSettings = {
  version: 1,
  mode: "double",
  direction: "ltr",
  gap: 0,
  offsetDoublePage: false,
  pageTurnAnimation: true,
  pagedImageSize: "fit-screen",
  stripImageSize: "fit-width",
  stripWidth: 70,
  stretchSmallImages: false,
  autoScroll: {
    style: "continuous",
    speed: 120,
    stepUnit: "scroll",
    scrollStepPercent: 80,
    interval: 4,
    pageTurnInterval: 10,
  },
  lockRotation: false,
  progressBar: "left",
  scrollStep: { unit: "percent", percent: 80, pixels: 600 },
  scrollStyle: "smooth",
  zoom: 1,
};

const source = createFixtureSource();

const buttonStyle = {
  padding: "0.35rem 0.6rem",
  border: "1px solid #555",
  borderRadius: "6px",
  background: "#222",
  color: "inherit",
  cursor: "pointer",
} as const;

/**
 * Third-party consumer demo: controlled chapter, page and settings state on top
 * of the packaged `Reader`, plus buttons that make each change visible.
 */
export function App() {
  const [chapterId, setChapterId] = useState(FIRST_CHAPTER_ID);
  const [page, setPage] = useState(0);
  const [settings, setSettings] = useState<ReaderSettings>(INITIAL_SETTINGS);
  const [lastEvent, setLastEvent] = useState("Ready");

  const switchChapter = () => {
    const currentIndex = CHAPTER_IDS.indexOf(chapterId);
    const nextId = CHAPTER_IDS[(currentIndex + 1) % CHAPTER_IDS.length] ?? FIRST_CHAPTER_ID;
    setChapterId(nextId);
    setPage(0);
    setLastEvent("Switched chapter");
  };

  const toggleDirection = () => {
    setSettings((current) => ({
      ...current,
      direction: current.direction === "rtl" ? "ltr" : "rtl",
    }));
    setLastEvent("Toggled reading direction");
  };

  const toggleMode = () => {
    setSettings((current) => ({
      ...current,
      mode: current.mode === "single" ? "double" : current.mode === "double" ? "strip" : "single",
    }));
    setLastEvent("Toggled reading mode");
  };

  return (
    <div
      style={{
        display: "flex",
        flexDirection: "column",
        height: "100%",
        background: "#111",
      }}
    >
      <header
        style={{
          display: "flex",
          flexWrap: "wrap",
          alignItems: "center",
          gap: "0.75rem",
          padding: "0.75rem 1rem",
          borderBottom: "1px solid #333",
        }}
      >
        <strong>Komabox Reader - basic example</strong>
        <span data-testid="status" aria-live="polite" style={{ color: "#a3a3a3" }}>
          {`${chapterId} - page ${page + 1} - ${settings.mode} - ${settings.direction} - ${lastEvent}`}
        </span>
        <span style={{ display: "flex", gap: "0.5rem", marginLeft: "auto" }}>
          <button type="button" style={buttonStyle} onClick={switchChapter}>
            Switch chapter
          </button>
          <button
            type="button"
            style={buttonStyle}
            aria-pressed={settings.direction === "rtl"}
            onClick={toggleDirection}
          >
            Toggle RTL
          </button>
          <button type="button" style={buttonStyle} onClick={toggleMode}>
            Toggle mode
          </button>
        </span>
      </header>

      <main style={{ flex: "1 1 auto", minHeight: 0 }}>
        <Reader
          source={source}
          chapterId={chapterId}
          page={page}
          settings={settings}
          onSettingsChange={setSettings}
          onPageChange={(nextPage, changedChapter) => {
            setPage(nextPage);
            setLastEvent(`${changedChapter.name ?? changedChapter.id} page ${nextPage + 1}`);
          }}
          onChapterRequest={(ref) => {
            setChapterId(ref.id);
            setPage(0);
            setLastEvent(`Requested ${ref.name ?? ref.id}`);
          }}
          onError={(error) => setLastEvent(`${error.kind} error: ${error.message}`)}
        />
      </main>

      <details
        open
        style={{
          borderTop: "1px solid #333",
          padding: "0.5rem 1rem",
          maxHeight: "30vh",
          overflow: "auto",
        }}
      >
        <summary style={{ cursor: "pointer" }}>Settings JSON (controlled by the host)</summary>
        <pre data-testid="settings-readout" style={{ margin: "0.5rem 0", fontSize: "12px" }}>
          {JSON.stringify(settings, null, 2)}
        </pre>
      </details>
    </div>
  );
}
