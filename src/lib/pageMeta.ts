// Opinion Wall — per-page metadata helper (D05, 2026-12-10).
// Route-level layout.tsx files (server components) use this because the
// pages themselves are client components and cannot export metadata.
// Every page gets a unique title / description / OG + Twitter preview;
// user-specific or owner-only pages get robots noindex.
import type { Metadata } from "next";

const LOGO = "https://opinionwall.net/logo.png";

export function pageMeta(
  title: string,
  description: string,
  path: string,
  opts?: { noIndex?: boolean }
): Metadata {
  const fullTitle = `${title} | Opinion Wall`;
  const url = `https://opinionwall.net${path}`;
  return {
    title: fullTitle,
    description,
    // D06: self-referencing canonical (apex host).
    alternates: { canonical: url },
    openGraph: {
      title: fullTitle,
      description,
      url,
      type: "website",
      images: [{ url: LOGO, width: 761, height: 216, alt: "Opinion Wall" }],
    },
    twitter: {
      card: "summary_large_image",
      title: fullTitle,
      description,
      images: [LOGO],
    },
    ...(opts?.noIndex ? { robots: { index: false } } : {}),
  };
}
