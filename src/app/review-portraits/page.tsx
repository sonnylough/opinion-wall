// Opinion Wall — /review-portraits now lives inside the admin backend.
// (Li, 2026-12-07: one admin page for manual review.) Kept as a
// redirect so old links do not 404.

"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";

export default function ReviewPortraitsRedirect() {
  const router = useRouter();
  useEffect(() => {
    router.replace("/admin");
  }, [router]);
  return (
    <div style={{ maxWidth: 800, margin: "0 auto", padding: "24px 16px", fontSize: 14 }}>
      <Link href="/admin" style={{ color: "#10233f" }}>
        Admin →
      </Link>
    </div>
  );
}
