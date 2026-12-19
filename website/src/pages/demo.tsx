import Link from "@docusaurus/Link";
import Layout from "@theme/Layout";
import "komabox-reader/styles.css";
import { Reader } from "komabox-reader";
import type {
  ChapterRef,
  ReaderChapter,
  ReaderError,
  ReaderSettings,
  ReaderSlots,
} from "komabox-reader";
import { useCallback, useMemo, useRef, useState } from "react";
import { createPlaygroundSource } from "../components/DemoReader/playgroundFixtures";
import type { PlaygroundScenario } from "../components/DemoReader/playgroundFixtures";
import styles from "./demo.module.css";

interface LogEntry {
  id: number;
  event: string;
  detail: string;
}

const THEMES: readonly { id: "dark" | "light"; label: string }[] = [
  { id: "dark", label: "Dark" },
  { id: "light", label: "Light" },
];

const SCENARIOS: readonly { id: PlaygroundScenario; label: string }[] = [
  { id: "normal", label: "Normal" },
  { id: "transfer", label: "Transferring" },
  { id: "page-error", label: "Page error" },
  { id: "empty", label: "Empty" },
];

export default function DemoPage() {
  const [theme, setTheme] = useState<"dark" | "light">("dark");
  const [scenario, setScenario] = useState<PlaygroundScenario>("normal");
  const [chapterId, setChapterId] = useState("chapter-1");
  const [showHeader, setShowHeader] = useState(false);
  const [showComments, setShowComments] = useState(true);
  const [showNavActions, setShowNavActions] = useState(true);
  const [runNonce, setRunNonce] = useState(0);
  const [source, setSource] = useState(() => createPlaygroundSource("normal"));
  const [events, setEvents] = useState<LogEntry[]>([]);
  const nextIdRef = useRef(1);

  const pushEvent = useCallback((event: string, detail: string) => {
    const id = nextIdRef.current;
    nextIdRef.current += 1;
    setEvents((previous) => [{ id, event, detail }, ...previous].slice(0, 6));
  }, []);

  const handleScenarioChange = (next: PlaygroundScenario) => {
    setScenario(next);
    setSource(createPlaygroundSource(next));
    setChapterId("chapter-1");
    setRunNonce((count) => count + 1);
    pushEvent("scenario", next);
  };

  const handleChapterRequest = useCallback(
    (ref: ChapterRef, direction: "prev" | "next") => {
      setChapterId(ref.id);
      pushEvent("onChapterRequest", `${ref.id} (${direction})`);
    },
    [pushEvent],
  );

  const handlePageChange = useCallback(
    (page: number, chapter: ReaderChapter) => {
      pushEvent("onPageChange", `${chapter.id} · page ${page + 1}/${chapter.pages.length}`);
    },
    [pushEvent],
  );

  const handleSettingsChange = useCallback(
    (next: ReaderSettings) => {
      pushEvent(
        "onSettingsChange",
        `mode=${next.mode}, dir=${next.direction}, progress=${next.progressBar}`,
      );
    },
    [pushEvent],
  );

  const handleError = useCallback(
    (error: ReaderError) => {
      const pageLabel = error.page === undefined ? "" : ` (page ${error.page + 1})`;
      pushEvent("onError", `${error.kind}${pageLabel}: ${error.message}`);
    },
    [pushEvent],
  );

  const handleHome = useCallback(() => {
    pushEvent("onHome", "Home rail action clicked");
  }, [pushEvent]);

  const handleBook = useCallback(() => {
    pushEvent("onBook", "Book details rail action clicked");
  }, [pushEvent]);

  const slots = useMemo<ReaderSlots>(() => {
    const next: ReaderSlots = {};
    if (showHeader) {
      next.header = (
        <div className={styles.slotHeader}>
          <span>Demo Series</span>
          <span className={styles.slotHeaderMeta}>Host-rendered header slot</span>
        </div>
      );
    }
    if (showComments) {
      next.comments = (
        <div className={styles.slotComments}>
          <p>
            This panel is rendered by the host through <code>slots.comments</code>. Press{" "}
            <kbd>M</kbd> or click the comments button on the toolbar rail to toggle it.
          </p>
          <p className={styles.slotCommentsHint}>
            Toggle <strong>Comments slot</strong> off above to see the rail button and <kbd>M</kbd>{" "}
            shortcut disappear automatically.
          </p>
        </div>
      );
    }
    return next;
  }, [showComments, showHeader]);

  return (
    <Layout
      title="Live demo"
      description="Interactive Komabox Reader playground running offline with locally generated SVG pages."
    >
      <main className={styles.page}>
        <header className={styles.header}>
          <h1 className={styles.title} id="live-demo-heading">
            Live playground
          </h1>
          <p className={styles.lede}>
            Explore the real <code>Reader</code> component offline with locally generated SVG pages.
            Toggle host props and loading scenarios below, open Settings from the toolbar rail, or
            press <kbd>?</kbd> for keyboard shortcuts.
          </p>
        </header>

        <section className={styles.toolbar} aria-label="Playground controls">
          <div className={styles.controlGroup}>
            <span className={styles.controlLabel}>Theme</span>
            <div className={styles.segmented} role="group" aria-label="Reader theme">
              {THEMES.map((option) => (
                <button
                  key={option.id}
                  type="button"
                  className={styles.segment}
                  aria-pressed={theme === option.id}
                  onClick={() => setTheme(option.id)}
                >
                  {option.label}
                </button>
              ))}
            </div>
          </div>

          <div className={styles.controlGroup}>
            <span className={styles.controlLabel}>Scenario</span>
            <div className={styles.segmented} role="group" aria-label="Loading scenario">
              {SCENARIOS.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  className={styles.segment}
                  aria-pressed={scenario === item.id}
                  onClick={() => handleScenarioChange(item.id)}
                >
                  {item.label}
                </button>
              ))}
            </div>
          </div>

          <div className={styles.controlGroup}>
            <span className={styles.controlLabel}>Host slots &amp; rail</span>
            <div className={styles.toggles}>
              <label className={styles.toggle}>
                <input
                  type="checkbox"
                  checked={showComments}
                  onChange={(event) => setShowComments(event.target.checked)}
                />
                Comments slot
              </label>
              <label className={styles.toggle}>
                <input
                  type="checkbox"
                  checked={showHeader}
                  onChange={(event) => setShowHeader(event.target.checked)}
                />
                Header slot
              </label>
              <label className={styles.toggle}>
                <input
                  type="checkbox"
                  checked={showNavActions}
                  onChange={(event) => setShowNavActions(event.target.checked)}
                />
                Home &amp; Book actions
              </label>
            </div>
          </div>
        </section>

        <section className={styles.stage} aria-labelledby="live-demo-heading">
          <div className={styles.frame}>
            <Reader
              key={runNonce}
              source={source}
              chapterId={chapterId}
              theme={theme}
              slots={slots}
              storage={null}
              pollIntervalMs={1200}
              defaultSettings={{ mode: "single" }}
              onChapterRequest={handleChapterRequest}
              onPageChange={handlePageChange}
              onSettingsChange={handleSettingsChange}
              onError={handleError}
              onHome={showNavActions ? handleHome : undefined}
              onBook={showNavActions ? handleBook : undefined}
            />
          </div>
        </section>

        <section className={styles.log} aria-label="Host callback log">
          <div className={styles.logHeader}>
            <span className={styles.logTitle}>Host callbacks</span>
            {events.length > 0 ? (
              <button type="button" className={styles.clearButton} onClick={() => setEvents([])}>
                Clear
              </button>
            ) : null}
          </div>
          {events.length === 0 ? (
            <p className={styles.logEmpty}>
              Turn a page, switch chapters, change settings, or trigger a scenario to see host
              callbacks fire here.
            </p>
          ) : (
            <ul className={styles.logList}>
              {events.map((entry) => (
                <li key={entry.id} className={styles.logItem}>
                  <code className={styles.logEvent}>{entry.event}</code>
                  <span className={styles.logDetail}>{entry.detail}</span>
                </li>
              ))}
            </ul>
          )}
        </section>

        <p className={styles.note}>
          Ready to embed the reader in your app? Start with the{" "}
          <Link to="/docs/quickstart">Quickstart</Link>, explore{" "}
          <Link to="/docs/adapters">Adapters</Link>, or browse the{" "}
          <Link to="/docs/api">API reference</Link>.
        </p>
      </main>
    </Layout>
  );
}
