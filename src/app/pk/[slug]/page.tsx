// Opinion Wall — weekly PK detail page.
// The interactive part lives in PkClient (votes + comments are live
// from Supabase). This server component only resolves the static
// event, sets per-event metadata, and prerenders the route.
// Unknown slug: no event to show — keep it out of the index and link
// back to /events.

import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { PK_EVENTS, getPkEvent } from "@/data/pk-events";

export async function generateMetadata({ params }: { params: { slug: string } }): Promise<Metadata> {
  const ev = getPkEvent(params.slug);
  if (!ev) {
    return {
      title: "PK not found | Opinion Wall",
      description: "This PK event does not exist yet.",
      robots: { index: false },
    };
  }
  const title = `${ev.titleEn} — PK | Opinion Wall`;
  const description = `${ev.titleEn}: pick a side and vote. ${ev.newsEn} Community votes are voluntary user ratings, not representative polls.`;
  const url = `https://opinionwall.net/pk/${ev.slug}/`;
  return {
    title,
    description,
    alternates: { canonical: url },
    openGraph: {
      title,
      description,
      url,
      type: "website",
      images: [{ url: "https://opinionwall.net/logo.png", width: 761, height: 216, alt: "Opinion Wall" }],
    },
    twitter: {
      card: "summary_large_image",
      title,
      description,
      images: ["https://opinionwall.net/logo.png"],
    },
  };
}

export async function generateStaticParams() {
  return PK_EVENTS.map((e) => ({ slug: e.slug }));
}

export default function PkPage() {
  // PK pages HIDDEN (Li, 2026-12-10 22:35): pushed live before the feature
  // was done — redirect to home until the design is settled.
  redirect("/");
}
