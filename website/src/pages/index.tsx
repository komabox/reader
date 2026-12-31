import Link from "@docusaurus/Link";
import CodeBlock from "@theme/CodeBlock";
import Layout from "@theme/Layout";
import DemoReader from "../components/DemoReader/DemoReader";
import HomepageFeatures from "../components/HomepageFeatures";
import InstallCommand from "../components/InstallCommand";
import styles from "./index.module.css";

const SOURCE_SNIPPET = `import type { ReaderSource } from "komabox-reader";

export const source: ReaderSource = {
  async loadChapter({ chapterId, signal }) {
    const res = await fetch(\`/api/chapters/\${chapterId ?? "1"}\`, { signal });
    if (!res.ok) throw new Error(\`Chapter failed (\${res.status})\`);
    return res.json();
  },
  resolvePageUrl: (page) => \`/api/pages/\${page.name}\`,
};`;

const READER_SNIPPET = `import { Reader } from "komabox-reader";
import "komabox-reader/styles.css";
import { source } from "./reader-source";

export function MangaReader() {
  return (
    <div style={{ height: "100dvh" }}>
      <Reader
        source={source}
        initialChapterId="1"
        defaultSettings={{ direction: "rtl" }}
      />
    </div>
  );
}`;

const DOC_LINKS = [
  {
    title: "Introduction",
    to: "/docs/intro",
    description: "Architecture boundary, core concepts, and browser support.",
  },
  {
    title: "Adapters",
    to: "/docs/adapters",
    description: "Static files, authenticated APIs, Komabox streaming, and rich chapter rows.",
  },
  {
    title: "Settings & persistence",
    to: "/docs/settings",
    description: "Reading modes, auto-scroll, 4-tier precedence, and custom storage.",
  },
  {
    title: "Touch, gestures & mobile",
    to: "/docs/gestures",
    description: "Tap zones, live drags, progress scrubbing, iPhone fullscreen, and rotation lock.",
  },
  {
    title: "Theming",
    to: "/docs/theming",
    description: "Public --kx-* design tokens, dark/light modes, and data-* state hooks.",
  },
  {
    title: "Localization & copy",
    to: "/docs/localization",
    description: "Override every reader string through messages and labels.",
  },
  {
    title: "Recipes",
    to: "/docs/recipes",
    description: "Routers, progress sync, server-persisted settings, slots, and Next.js.",
  },
  {
    title: "API reference",
    to: "/docs/api",
    description: "Every prop, source method, type, setting, and DOM hook.",
  },
] as const;

function ArrowIcon({ className }: { className?: string | undefined }) {
  return (
    <svg
      className={className}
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
  );
}

export default function Home() {
  return (
    <Layout
      title="React Manga Reader"
      description="A headless-friendly React 19 manga reader with paged spreads, long strip, RTL gestures, keyboard navigation, settings, and a free browser-based CBZ reader."
    >
      <main className={styles.page}>
        <section className={styles.hero}>
          <div className={styles.copy}>
            <h1 className={styles.title}>Manga reader for React.</h1>
            <p className={styles.lede}>
              Paged spreads, continuous long strip, RTL gestures, keyboard navigation, and resilient
              page loading behind one small <code>ReaderSource</code> contract.
            </p>
            <InstallCommand />
            <div className={styles.actions}>
              <Link className={styles.primary} to="/docs/quickstart">
                Get started
                <ArrowIcon className={styles.icon} />
              </Link>
              <Link className={styles.secondary} to="/read">
                Read now
                <ArrowIcon className={styles.icon} />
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
            <p className={styles.meta}>React 19 · Zero runtime dependencies · MIT</p>
          </div>
          <div className={styles.stage}>
            <DemoReader />
          </div>
        </section>

        <section className={styles.readCbz} aria-labelledby="read-cbz-home-heading">
          <div>
            <h2 className={styles.sectionTitle} id="read-cbz-home-heading">
              Read a CBZ online
            </h2>
            <p className={styles.sectionLede}>
              Drop a <code>.cbz</code> comic or a folder of images into your browser and read it on
              this device. No upload, no install, no account.
            </p>
          </div>
          <Link className={styles.primary} to="/read">
            Read a CBZ now
            <ArrowIcon className={styles.icon} />
          </Link>
        </section>

        <section className={styles.featureSection} aria-labelledby="features-heading">
          <div className={styles.featureIntro}>
            <h2 className={styles.sectionTitle} id="features-heading">
              What the reader owns
            </h2>
            <p className={styles.sectionLede}>
              Your app keeps chapters, authentication, storage, and routes. The package owns the
              reading surface and interaction edge cases.
            </p>
            <Link className={styles.textLink} to="/demo">
              Open the interactive playground
            </Link>
          </div>
          <HomepageFeatures />
        </section>

        <section className={styles.quickstart} aria-labelledby="quickstart-heading">
          <div className={styles.quickstartHeader}>
            <h2 className={styles.sectionTitle} id="quickstart-heading">
              Two files to integrate
            </h2>
            <div>
              <p className={styles.sectionLede}>
                Implement <code>ReaderSource</code>, import the scoped stylesheet once, and render{" "}
                <code>&lt;Reader&gt;</code> inside a container with an explicit height.
              </p>
              <div className={styles.inlineLinks}>
                <Link className={styles.textLink} to="/docs/quickstart">
                  Read the quickstart
                </Link>
                <Link className={styles.mutedLink} to="/docs/adapters">
                  See adapter patterns
                </Link>
              </div>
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

        <section className={styles.docsSection} aria-labelledby="docs-heading">
          <div className={styles.docsHeader}>
            <h2 className={styles.sectionTitle} id="docs-heading">
              Explore the docs
            </h2>
            <p className={styles.sectionLede}>
              Guides, recipes, and reference tables covering every prop, token, shortcut, and
              browser quirk.
            </p>
          </div>
          <ul className={styles.docsGrid}>
            {DOC_LINKS.map((item) => (
              <li key={item.to} className={styles.docItem}>
                <Link className={styles.docLink} to={item.to}>
                  <span className={styles.docTitle}>
                    {item.title}
                    <ArrowIcon className={styles.docArrow} />
                  </span>
                  <span className={styles.docDesc}>{item.description}</span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      </main>
    </Layout>
  );
}
