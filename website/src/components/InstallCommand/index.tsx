import { useEffect, useRef, useState } from "react";
import styles from "./InstallCommand.module.css";

const MANAGERS = ["pnpm", "npm", "yarn"] as const;
type ManagerId = (typeof MANAGERS)[number];

const COMMANDS: Record<ManagerId, string> = {
  pnpm: "pnpm add komabox-reader",
  npm: "npm install komabox-reader",
  yarn: "yarn add komabox-reader",
};

export default function InstallCommand() {
  const [manager, setManager] = useState<ManagerId>("pnpm");
  const [copied, setCopied] = useState(false);
  const timer = useRef<number | undefined>(undefined);

  const command = COMMANDS[manager];

  useEffect(() => () => window.clearTimeout(timer.current), []);

  const selectManager = (next: ManagerId) => {
    setManager(next);
    setCopied(false);
    window.clearTimeout(timer.current);
  };

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(command);
      setCopied(true);
      window.clearTimeout(timer.current);
      timer.current = window.setTimeout(() => setCopied(false), 1600);
    } catch {
      // Clipboard access can be denied; the command remains selectable.
    }
  };

  return (
    <div className={styles.wrapper}>
      <div className={styles.tabs} role="tablist" aria-label="Package manager">
        {MANAGERS.map((id) => (
          <button
            key={id}
            type="button"
            role="tab"
            aria-selected={manager === id}
            className={styles.tab}
            onClick={() => selectManager(id)}
          >
            {id}
          </button>
        ))}
      </div>
      <div className={styles.command}>
        <span className={styles.prompt} aria-hidden="true">
          $
        </span>
        <code className={styles.code}>{command}</code>
        <button
          type="button"
          className={styles.copy}
          onClick={() => {
            void copy();
          }}
          aria-label={copied ? "Install command copied" : `Copy ${manager} install command`}
        >
          {copied ? "Copied" : "Copy"}
        </button>
        <span className={styles.status} role="status" aria-live="polite">
          {copied ? "Install command copied" : ""}
        </span>
      </div>
    </div>
  );
}
