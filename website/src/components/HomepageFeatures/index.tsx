import styles from "./styles.module.css";

const FEATURES = [
  {
    title: "Paged and long-strip layouts",
    text: "Single pages, double spreads, landscape spreads, and continuous vertical strips from one settings object.",
  },
  {
    title: "RTL and gestures",
    text: "Right-to-left page order, tap zones, swipes, and keyboard navigation that match how manga is actually read.",
  },
  {
    title: "Keyboard-first controls",
    text: "Turn pages, change chapters, toggle fullscreen, open panels, and jump around without leaving the keyboard.",
  },
  {
    title: "Settings that persist",
    text: "Layout, direction, image sizing, auto-scroll, and progress position are normalized and stored for the host.",
  },
  {
    title: "Progress and chapters",
    text: "A spread-aware progress rail, chapter selector, searchable chapter panel, and end-of-chapter cards.",
  },
  {
    title: "Accessible by default",
    text: "Focus trapping, labelled regions, live announcements, reduced motion, and clear load and error states.",
  },
] as const;

export default function HomepageFeatures() {
  return (
    <ul className={styles.list}>
      {FEATURES.map((feature) => (
        <li className={styles.item} key={feature.title}>
          <h3 className={styles.title}>{feature.title}</h3>
          <p className={styles.text}>{feature.text}</p>
        </li>
      ))}
    </ul>
  );
}
