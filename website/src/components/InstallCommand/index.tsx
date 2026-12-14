import { useEffect, useRef, useState } from "react";
import styles from "./InstallCommand.module.css";

const COMMAND = "pnpm add @erid3/komabox-reader";

export default function InstallCommand() {
  const [copied, setCopied] = useState(false);
  const timer = useRef<number | undefined>(undefined);

  useEffect(
    () => () => {
      window.clearTimeout(timer.current);
    },
    [],
  );

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(COMMAND);
      setCopied(true);
      window.clearTimeout(timer.current);
      timer.current = window.setTimeout(() => setCopied(false), 1600);
    } catch {
      // Clipboard access can be denied; the command remains selectable.
    }
  };

  return (
    <div className={styles.command}>
      <span className={styles.prompt} aria-hidden="true">
        $
      </span>
      <code className={styles.code}>{COMMAND}</code>
      <button
        type="button"
        className={styles.copy}
        onClick={() => {
          void copy();
        }}
        aria-label={copied ? "Install command copied" : "Copy install command"}
      >
        {copied ? "Copied" : "Copy"}
      </button>
      <span className={styles.status} role="status" aria-live="polite">
        {copied ? "Install command copied" : ""}
      </span>
    </div>
  );
}
