import "@erid3/komabox-reader/styles.css";
import { Reader } from "@erid3/komabox-reader";
import { useMemo, useState } from "react";
import { createDemoSource } from "./fixtures";
import styles from "./DemoReader.module.css";

export default function DemoReader() {
  const source = useMemo(() => createDemoSource(), []);
  const [chapterId, setChapterId] = useState("chapter-1");

  return (
    <section className={styles.demo} id="live-demo" aria-labelledby="live-demo-heading">
      <div className={styles.frame}>
        <Reader
          source={source}
          chapterId={chapterId}
          onChapterRequest={(ref) => setChapterId(ref.id)}
          defaultSettings={{ mode: "single" }}
        />
      </div>
    </section>
  );
}
