export const READ_CBZ_PATH = "/read";
export const READ_CBZ_TITLE = "Read CBZ Online Free";
export const READ_CBZ_DESCRIPTION =
  "Read CBZ comics online in your browser. Drop a .cbz file or image folder — no upload, no install, free and private.";

export interface ReadCbzFaqEntry {
  readonly question: string;
  readonly answer: string;
}

export const READ_CBZ_FAQ: readonly ReadCbzFaqEntry[] = [
  {
    question: "Is it safe to read a CBZ file online here?",
    answer:
      "Yes. Files are opened locally with the browser’s File API and are never uploaded. No account is needed, and the only thing saved in your browser is reader settings.",
  },
  {
    question: "Can I read a CBZ on my phone?",
    answer:
      "Yes. The reader works in current mobile browsers, with tap zones, swipe gestures, and a layout that adapts to small screens.",
  },
  {
    question: "Which file types are supported?",
    answer:
      "CBZ archives using stored or deflate ZIP compression, and folders of JPG, PNG, WebP, GIF, AVIF, or BMP images. Encrypted, ZIP64, or multi-disk archives, CBR/RAR, and EPUB are not supported.",
  },
  {
    question: "Are my files uploaded or stored?",
    answer:
      "No. Your comic is not uploaded, cached on a server, or written to browser storage. Once the page is loaded, your files stay on your device.",
  },
  {
    question: "Is this CBZ reader free?",
    answer:
      "Yes. It is free to use with no sign-up, and the underlying komabox-reader project is open source under the MIT license.",
  },
  {
    question: "Does it work offline?",
    answer:
      "The page itself must load normally, but opening and reading your local CBZ or folder needs no network connection. Files are never sent over the network.",
  },
];

export interface ReadCbzJsonLdOptions {
  readonly siteUrl: string;
  readonly baseUrl: string;
  readonly siteName: string;
  readonly imageUrl: string;
}

export interface WebApplicationNode {
  readonly "@type": "WebApplication";
  readonly "@id": string;
  readonly name: string;
  readonly url: string;
  readonly description: string;
  readonly image: string;
  readonly applicationCategory: string;
  readonly operatingSystem: string;
  readonly browserRequirements: string;
  readonly isAccessibleForFree: true;
  readonly offers: {
    readonly "@type": "Offer";
    readonly price: "0";
    readonly priceCurrency: "USD";
  };
  readonly featureList: readonly string[];
}

export interface FaqPageNode {
  readonly "@type": "FAQPage";
  readonly "@id": string;
  readonly mainEntity: readonly {
    readonly "@type": "Question";
    readonly name: string;
    readonly acceptedAnswer: {
      readonly "@type": "Answer";
      readonly text: string;
    };
  }[];
}

export interface BreadcrumbListNode {
  readonly "@type": "BreadcrumbList";
  readonly "@id": string;
  readonly itemListElement: readonly {
    readonly "@type": "ListItem";
    readonly position: number;
    readonly name: string;
    readonly item: string;
  }[];
}

export interface ReadCbzJsonLd {
  readonly "@context": "https://schema.org";
  readonly "@graph": readonly [WebApplicationNode, FaqPageNode, BreadcrumbListNode];
}

export function siteRootUrl(siteUrl: string, baseUrl: string): string {
  return new URL(baseUrl, siteUrl).toString();
}

export function readCbzUrl(siteUrl: string, baseUrl: string): string {
  return new URL(READ_CBZ_PATH.replace(/^\//, ""), siteRootUrl(siteUrl, baseUrl)).toString();
}

export function buildReadCbzJsonLd(options: ReadCbzJsonLdOptions): ReadCbzJsonLd {
  const pageUrl = readCbzUrl(options.siteUrl, options.baseUrl);
  const homeUrl = siteRootUrl(options.siteUrl, options.baseUrl);

  return {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "WebApplication",
        "@id": `${pageUrl}#app`,
        name: `${READ_CBZ_TITLE} — ${options.siteName}`,
        url: pageUrl,
        description: READ_CBZ_DESCRIPTION,
        image: options.imageUrl,
        applicationCategory: "MultimediaApplication",
        operatingSystem: "Any modern web browser",
        browserRequirements:
          "Requires JavaScript. Opening CBZ archives requires DecompressionStream support (Chrome 103+, Firefox 113+, Safari 16.4+).",
        isAccessibleForFree: true,
        offers: {
          "@type": "Offer",
          price: "0",
          priceCurrency: "USD",
        },
        featureList: [
          "Read CBZ archives locally in the browser",
          "Open folders of JPG, PNG, WebP, GIF, AVIF, or BMP images",
          "Single-page, double-page spread, and long-strip layouts",
          "Right-to-left reading direction",
          "Keyboard, tap, swipe, and auto-scroll navigation",
          "No upload, no account, free and open source",
        ],
      },
      {
        "@type": "FAQPage",
        "@id": `${pageUrl}#faq`,
        mainEntity: READ_CBZ_FAQ.map((entry) => ({
          "@type": "Question",
          name: entry.question,
          acceptedAnswer: {
            "@type": "Answer",
            text: entry.answer,
          },
        })),
      },
      {
        "@type": "BreadcrumbList",
        "@id": `${pageUrl}#breadcrumb`,
        itemListElement: [
          {
            "@type": "ListItem",
            position: 1,
            name: options.siteName,
            item: homeUrl,
          },
          {
            "@type": "ListItem",
            position: 2,
            name: "Read CBZ Online",
            item: pageUrl,
          },
        ],
      },
    ],
  };
}

export function serializeJsonLd(value: unknown): string {
  return JSON.stringify(value).replaceAll("<", String.raw`\u003c`);
}
