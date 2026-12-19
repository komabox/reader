import type { SidebarsConfig } from "@docusaurus/plugin-content-docs";

const sidebars: SidebarsConfig = {
  docs: [
    {
      type: "category",
      label: "Getting started",
      collapsed: false,
      items: ["intro", "quickstart"],
    },
    {
      type: "category",
      label: "Guides",
      collapsed: false,
      items: ["adapters", "settings", "gestures", "theming", "localization", "recipes"],
    },
    {
      type: "category",
      label: "Reference",
      collapsed: false,
      items: ["api", "keyboard", "troubleshooting"],
    },
  ],
};

export default sidebars;
