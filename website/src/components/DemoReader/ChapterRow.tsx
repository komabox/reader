import styles from "./DemoReader.module.css";

interface ChapterRowProps {
  number: string;
  name: string;
}

/**
 * Custom chapter row rendered through `ChapterRef.content`, so the demo's
 * chapter list shows the chapter number alongside the name. The flat
 * `name`/`number` on the ref stays the accessible label.
 */
export default function ChapterRow({ number, name }: ChapterRowProps) {
  return (
    <span className={styles.chapterRow}>
      <span className={styles.chapterNumber}>Ch. {number}</span>
      <span className={styles.chapterName}>{name}</span>
    </span>
  );
}
