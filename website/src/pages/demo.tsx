import Link from "@docusaurus/Link";
import Layout from "@theme/Layout";
import DemoReader from "../components/DemoReader/DemoReader";
import styles from "./demo.module.css";

export default function DemoPage() {
  return (
    <Layout
      title="Live demo"
      description="Interactive Komabox Reader demo running offline with locally generated SVG pages."
    >
      <main className={styles.page}>
        <header className={styles.header}>
          <h1 className={styles.title} id="live-demo-heading">
            Live demo
          </h1>
          <p className={styles.lede}>
            This is the real <code>Reader</code> component with locally generated SVG pages and no
            network requests. Open the settings panel from the toolbar rail or press <kbd>?</kbd>{" "}
            for keyboard shortcuts.
          </p>
        </header>

        <DemoReader />

        <p className={styles.note}>
          Every control updates the public settings object; the chapter list, page loading, and
          navigation all go through <code>ReaderSource</code>. Ready to integrate it? Read the{" "}
          <Link to="/docs/quickstart">Quickstart</Link> or browse the{" "}
          <Link to="/docs/api">API reference</Link>.
        </p>
      </main>
    </Layout>
  );
}
