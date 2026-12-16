// Copyright 2026 The Komabox Authors
// SPDX-License-Identifier: MIT

import type { ReaderMessages } from "../settings/types";
import type { ReaderPage } from "../types";
import { PageImage } from "./PageImage";
import type { PageImageProps } from "./PageImage";
import type { PageAssetController } from "./usePageAssets";
import { usePageImageSource } from "./usePageImageSource";

/** Props for {@link LoadedPage}. */
export interface LoadedPageProps {
  chapterId: string;
  page: ReaderPage;
  assets: PageAssetController;
  fit: PageImageProps["fit"];
  stretch: boolean;
  aspect?: string | undefined;
  messages: ReaderMessages;
}

/**
 * Shared mounted page leaf used by both {@link PagedView} and {@link StripView}.
 * All load/error/retry bookkeeping lives in {@link usePageImageSource}.
 */
export function LoadedPage({
  chapterId,
  page,
  assets,
  fit,
  stretch,
  aspect,
  messages,
}: LoadedPageProps) {
  const image = usePageImageSource({ chapterId, page, assets });
  return (
    <PageImage
      src={image.src}
      state={image.state}
      alt={page.name}
      pageNumber={page.index + 1}
      fit={fit}
      stretch={stretch}
      aspect={aspect}
      messages={messages}
      announce={false}
      onRetry={image.onRetry}
      onLoad={image.onLoad}
      onError={image.onError}
    />
  );
}
