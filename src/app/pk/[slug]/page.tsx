// Opinion Wall — weekly PK detail page.
// The interactive part lives in PkClient (votes + comments are live
// from Supabase). This server component only resolves the static
// event, sets per-event metadata, and prerenders the route.
// Unknown slug: no event to show — keep it out of the index and link
// back to /events.

import type { Metadata } from "next";
import Link from "next/link";
import { PK_EVENTS, getPkEvent } from "@/data/pk-events";
import PkClient from "./PkClient";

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

export default function PkPage({ params }: { params: { slug: string } }) {
  const ev = getPkEvent(params.slug);
  if (!ev) {
    return (
      <div style={{ maxWidth: 1600, margin: "0 auto", padding: "24px 16px" }}>
        <h1 style={{ fontSize: 24, fontWeight: 800, color: "#10233f" }}>PK not found</h1>
        <p style={{ color: "#6b7280" }}>
          This PK event does not exist yet. See the current and past events on the{" "}
          <Link href="/events">Events page</Link>.
        </p>
      </div>
    );
  }
  return <PkClient event={ev} />;
}
