import "komabox-reader/styles.css";
import { Reader } from "komabox-reader";
import { useMemo, useState } from "react";
import { createDemoSource } from "./fixtures";
import styles from "./DemoReader.module.css";

export default function DemoReader() {
  const source = useMemo(() => createDemoSource(), []);
  const [chapterId, setChapterId] = useState("chapter-1");

  return (
    <section className={styles.demo} id="live-demo" aria-label="Live reader demo">
      <div className={styles.frame}>
        <Reader
          source={source}
          chapterId={chapterId}
          storage={null}
          onChapterRequest={(ref) => setChapterId(ref.id)}
          defaultSettings={{ mode: "single" }}
        />
      </div>
    </section>
  );
}
