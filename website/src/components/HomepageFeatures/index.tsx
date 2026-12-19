import type { ReactNode } from "react";
import styles from "./styles.module.css";

interface FeatureItem {
  readonly title: string;
  readonly text: string;
  readonly icon: ReactNode;
}

function FeatureIcon({ children }: { children: ReactNode }) {
  return (
    <svg
      className={styles.icon}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.75"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {children}
    </svg>
  );
}

const FEATURES: readonly FeatureItem[] = [
  {
    title: "Paged and long-strip layouts",
    text: "Single page, double-page spreads with cover offset and automatic landscape detection, plus continuous long strip with windowed page mounting.",
    icon: (
      <FeatureIcon>
        <path d="M2 6a2 2 0 0 1 2-2h5a3 3 0 0 1 3 3v13a2 2 0 0 0-2-2H4a2 2 0 0 1-2-2V6Z" />
        <path d="M22 6a2 2 0 0 0-2-2h-5a3 3 0 0 0-3 3v13a2 2 0 0 1 2-2h6a2 2 0 0 0 2-2V6Z" />
      </FeatureIcon>
    ),
  },
  {
    title: "RTL, gestures, and shortcuts",
    text: "Right-to-left progression, edge tap zones, finger-following drags with edge resistance, progress scrubbing, and mode-aware keyboard bindings.",
    icon: (
      <FeatureIcon>
        <path d="m7 16-4-4 4-4" />
        <path d="m17 8 4 4-4 4" />
        <path d="M3 12h18" />
      </FeatureIcon>
    ),
  },
  {
    title: "Resilient page loading",
    text: "Abortable chapter switches, object-URL blob caching across layout changes, stall watchdogs, offline reconnect retries, and transfer polling.",
    icon: (
      <FeatureIcon>
        <path d="M21 12a9 9 0 1 1-2.64-6.36" />
        <path d="M21 3v5h-5" />
      </FeatureIcon>
    ),
  },
  {
    title: "Flexible state and settings",
    text: "Works uncontrolled with localStorage persistence out of the box, or accepts controlled chapterId, page, and settings for router and server sync.",
    icon: (
      <FeatureIcon>
        <line x1="4" y1="6" x2="20" y2="6" />
        <circle cx="9" cy="6" r="2" fill="var(--kb-ink)" />
        <line x1="4" y1="12" x2="20" y2="12" />
        <circle cx="15" cy="12" r="2" fill="var(--kb-ink)" />
        <line x1="4" y1="18" x2="20" y2="18" />
        <circle cx="11" cy="18" r="2" fill="var(--kb-ink)" />
      </FeatureIcon>
    ),
  },
  {
    title: "Scoped theming, copy, and slots",
    text: "One .kx-reader stylesheet with --kx-* tokens and data-* hooks, overridable messages and labels, and slots for headers, comments, and end cards.",
    icon: (
      <FeatureIcon>
        <polygon points="12 2 2 7 12 12 22 7 12 2" />
        <polyline points="2 12 12 17 22 12" />
        <polyline points="2 17 12 22 22 17" />
      </FeatureIcon>
    ),
  },
  {
    title: "Accessible and mobile-ready",
    text: "Focus-trapped dialogs, live-region announcements, reduced-motion support, and a fixed viewport fullscreen fallback on iPhone Safari.",
    icon: (
      <FeatureIcon>
        <circle cx="12" cy="12" r="9" />
        <circle cx="12" cy="7.5" r="1" fill="currentColor" stroke="none" />
        <path d="M7.5 10.5h9" />
        <path d="M12 10.5v3.5" />
        <path d="m9.5 18 2.5-4 2.5 4" />
      </FeatureIcon>
    ),
  },
];

export default function HomepageFeatures() {
  return (
    <ul className={styles.list}>
      {FEATURES.map((feature) => (
        <li className={styles.item} key={feature.title}>
          <h3 className={styles.title}>
            {feature.icon}
            <span>{feature.title}</span>
          </h3>
          <p className={styles.text}>{feature.text}</p>
        </li>
      ))}
    </ul>
  );
}
