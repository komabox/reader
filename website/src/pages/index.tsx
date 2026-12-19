import Link from "@docusaurus/Link";
import CodeBlock from "@theme/CodeBlock";
import Layout from "@theme/Layout";
import DemoReader from "../components/DemoReader/DemoReader";
import HomepageFeatures from "../components/HomepageFeatures";
import InstallCommand from "../components/InstallCommand";
import styles from "./index.module.css";

const SOURCE_SNIPPET = `const source: ReaderSource = {
  async loadChapter({ chapterId, signal }) {
    const response = await fetch(\`/api/chapters/\${chapterId ?? "1"}\`, { signal });
    if (!response.ok) throw new Error("Chapter failed");
    return response.json();
  },
  resolvePageUrl: (page) => \`/api/pages/\${page.name}\`,
};`;

const READER_SNIPPET = `import { Reader } from "komabox-reader";
import "komabox-reader/styles.css";

export function MangaReader() {
  return (
    <div style={{ height: "100dvh" }}>
      <Reader source={source} initialChapterId="1" />
    </div>
  );
}`;

export default function Home() {
  return (
    <Layout
      title="React Manga Reader"
      description="A headless-friendly React manga reader with paged and long-strip layouts, RTL, gestures, settings, progress, and chapter navigation."
    >
      <main className={styles.page}>
        <section className={styles.hero}>
          <div className={styles.copy}>
            <h1 className={styles.title}>Manga reader in React.</h1>
            <p className={styles.lede}>
              Bring your own chapters and pages from a local library or an API. Supports most manga
              reader features.
            </p>
            <InstallCommand />
            <div className={styles.actions}>
              <Link className={styles.primary} to="/docs/quickstart">
                Read the quickstart
                <svg
                  className={styles.icon}
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                >
                  <path d="M5 12h14" />
                  <path d="m12 5 7 7-7 7" />
                </svg>
              </Link>
              <Link className={styles.secondary} href="https://github.com/komabox/reader">
                <svg
                  className={styles.icon}
                  viewBox="0 0 16 16"
                  fill="currentColor"
                  aria-hidden="true"
                >
                  <path d="M8 0C3.58 0 0 3.58 0 8c0 3.54 2.29 6.53 5.47 7.59.4.07.55-.17.55-.38 0-.19-.01-.82-.01-1.49-2.01.37-2.53-.49-2.69-.94-.09-.23-.48-.94-.82-1.13-.28-.15-.68-.52-.01-.53.63-.01 1.08.58 1.23.82.72 1.21 1.87.87 2.33.66.07-.52.28-.87.51-1.07-1.78-.2-3.64-.89-3.64-3.95 0-.87.31-1.59.82-2.15-.08-.2-.36-1.02.08-2.12 0 0 .67-.21 2.2.82.64-.18 1.32-.27 2-.27s1.36.09 2 .27c1.53-1.04 2.2-.82 2.2-.82.44 1.1.16 1.92.08 2.12.51.56.82 1.27.82 2.15 0 3.07-1.87 3.75-3.65 3.95.29.25.54.73.54 1.48 0 1.07-.01 1.93-.01 2.2 0 .21.15.46.55.38A8.01 8.01 0 0 0 16 8c0-4.42-3.58-8-8-8Z" />
                </svg>
                GitHub
              </Link>
            </div>
            <p className={styles.meta}>React 19 · ESM · MIT · no runtime dependencies</p>
          </div>
          <div className={styles.stage}>
            <DemoReader />
          </div>
        </section>

        <section className={styles.featureSection} aria-labelledby="features-heading">
          <div className={styles.featureIntro}>
            <h2 className={styles.sectionTitle} id="features-heading">
              What the reader handles
            </h2>
            <p className={styles.sectionLede}>
              The package handles the reading surface. Your app supplies a chapter and a way to
              fetch page bytes.
            </p>
            <Link className={styles.textLink} to="/demo">
              Open the live playground
            </Link>
          </div>
          <HomepageFeatures />
        </section>

        <section className={styles.quickstart} aria-labelledby="quickstart-heading">
          <div className={styles.quickstartHeader}>
            <h2 className={styles.sectionTitle} id="quickstart-heading">
              Set up in two files
            </h2>
            <div>
              <p className={styles.sectionLede}>
                Implement the source contract, render the reader in a container with a height, and
                import the scoped stylesheet.
              </p>
              <Link className={styles.textLink} to="/docs/quickstart">
                Read the quickstart
              </Link>
            </div>
          </div>
          <div className={styles.codeGrid}>
            <CodeBlock language="ts" title="reader-source.ts">
              {SOURCE_SNIPPET}
            </CodeBlock>
            <CodeBlock language="tsx" title="MangaReader.tsx">
              {READER_SNIPPET}
            </CodeBlock>
          </div>
        </section>

        <section className={styles.stepsSection} aria-labelledby="bring-heading">
          <h2 className={styles.sectionTitle} id="bring-heading">
            How it fits in
          </h2>
          <p className={styles.sectionLede}>
            The package ships no content and no data layer. It works with a local library, an API,
            or a torrent stream.
          </p>
          <ol className={styles.steps}>
            <li>
              <strong>Implement ReaderSource</strong>
              <span>Load chapters, resolve page URLs, and optionally fetch bytes yourself.</span>
            </li>
            <li>
              <strong>Render the Reader</strong>
              <span>
                Give its container a height. The reader fills the space and owns navigation.
              </span>
            </li>
            <li>
              <strong>Theme it</strong>
              <span>
                Override --kx-* tokens or the whole scoped stylesheet after the package CSS.
              </span>
            </li>
          </ol>
          <Link className={styles.textLink} to="/docs/api">
            Read the API reference
          </Link>
        </section>
      </main>
    </Layout>
  );
}
