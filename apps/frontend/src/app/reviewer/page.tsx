"use client";
import Link from "next/link";
import { AppShell } from "@/components/app-shell";

export default function ReviewerPage() {
  return (
    <AppShell>
      <div className="detail-page">
        <div className="page-heading"><div><span className="eyebrow">REVIEWER INTERFACE</span><h1>Review queue</h1></div></div>
        <div className="empty-state"><strong>Reviewer access unavailable</strong><p>The backend does not issue reviewer sessions or expose reviewer assignment. This interface is separated and intentionally read-only.</p><Link className="button secondary" href="/dashboard">Return to owner workspace</Link></div>
      </div>
    </AppShell>
  );
}
