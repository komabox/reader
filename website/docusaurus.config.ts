import { createRequire } from "node:module";
import path from "node:path";
import { themes as prismThemes } from "prism-react-renderer";
import type { Config } from "@docusaurus/types";
import type {
  Options as PresetOptions,
  ThemeConfig as PresetThemeConfig,
} from "@docusaurus/preset-classic";

const require = createRequire(import.meta.url);
const readerDist = path.join(path.dirname(require.resolve("komabox-reader/package.json")), "dist");

/**
 * The package ships ESM with code-split lazy panels. During static generation,
 * Docusaurus compiles the server bundle with Babel's `dynamic-import-node`,
 * which rewrites `import()` to `require()`. Because the package is
 * `"type": "module"`, Webpack treats those files as strict ESM and leaves the
 * rewritten calls for Node, which cannot resolve the relative chunks from the
 * SSG output. Marking the built files as `javascript/auto` lets Webpack resolve
 * the calls and bundle the chunks.
 */
function readerDistModules() {
  return {
    name: "komabox-reader-dist-modules",
    configureWebpack() {
      return {
        module: {
          rules: [
            {
              test: (file: string) =>
                file.startsWith(`${readerDist}${path.sep}`) && file.endsWith(".js"),
              type: "javascript/auto" as const,
            },
          ],
        },
      };
    },
  };
}

const config: Config = {
  title: "Komabox Reader",
  tagline: "A React manga reader.",
  favicon: "img/favicon.svg",
  url: "https://komabox.github.io",
  baseUrl: "/reader/",
  organizationName: "komabox",
  projectName: "reader",
  trailingSlash: false,
  onBrokenLinks: "throw",
  onBrokenAnchors: "throw",
  markdown: {
    hooks: {
      onBrokenMarkdownLinks: "throw",
    },
  },
  i18n: {
    defaultLocale: "en",
    locales: ["en"],
  },
  presets: [
    [
      "classic",
      {
        docs: {
          path: "../docs",
          sidebarPath: "./sidebars.ts",
          editUrl: ({ docPath }) => `https://github.com/komabox/reader/edit/main/docs/${docPath}`,
        },
        blog: false,
        theme: {
          customCss: "./src/css/custom.css",
        },
      } satisfies PresetOptions,
    ],
  ],
  plugins: [readerDistModules],
  themeConfig: {
    image: "img/og-image.webp",
    colorMode: {
      defaultMode: "dark",
      respectPrefersColorScheme: true,
    },
    navbar: {
      title: "Komabox Reader",
      logo: {
        alt: "Komabox Reader",
        src: "img/logo.svg",
      },
      items: [
        { to: "/read", label: "CBZ Reader", position: "left" },
        { type: "docSidebar", sidebarId: "docs", position: "left", label: "Docs" },
        { to: "/docs/api", label: "API", position: "left" },
        { to: "/demo", label: "Demo", position: "left" },
        {
          href: "https://github.com/komabox/reader",
          label: "GitHub",
          position: "right",
        },
        {
          href: "https://www.npmjs.com/package/komabox-reader",
          label: "npm",
          position: "right",
        },
      ],
    },
    footer: {
      links: [
        {
          title: "Docs",
          items: [
            { label: "Introduction", to: "/docs/intro" },
            { label: "Quickstart", to: "/docs/quickstart" },
            { label: "API reference", to: "/docs/api" },
            { label: "Recipes", to: "/docs/recipes" },
          ],
        },
        {
          title: "Project",
          items: [
            { label: "GitHub", href: "https://github.com/komabox/reader" },
            { label: "npm", href: "https://www.npmjs.com/package/komabox-reader" },
          ],
        },
        {
          title: "More",
          items: [
            { label: "Live demo", to: "/demo" },
            { label: "CBZ reader", to: "/read" },
            { label: "Troubleshooting", to: "/docs/troubleshooting" },
            {
              label: "MIT license",
              href: "https://github.com/komabox/reader/blob/main/LICENSE",
            },
          ],
        },
      ],
      copyright: `Copyright © ${new Date().getFullYear()} The Komabox Authors. MIT licensed.`,
    },
    prism: {
      theme: prismThemes.github,
      darkTheme: prismThemes.dracula,
    },
  } satisfies PresetThemeConfig,
};

export default config;
