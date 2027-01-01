"use client";
import { AppShell } from "@/components/app-shell";

export default function ReviewsPage() {
  return (
    <AppShell>
      <div className="detail-page">
        <div className="page-heading"><div><span className="eyebrow">HUMAN REVIEW</span><h1>Clarification requests</h1></div><button className="button primary small">Request review</button></div>
        <div className="empty-state"><strong>No reviewer assigned</strong><p>Owner review intake is available in the backend, but reviewer assignment and processing are unavailable.</p></div>
      </div>
    </AppShell>
  );
}
