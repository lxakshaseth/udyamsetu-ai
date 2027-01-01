"use client";
import { AppShell } from "@/components/app-shell";

export default function ReviewerDetailPage() {
  return (
    <AppShell>
      <div className="detail-page"><div className="page-heading"><div><span className="eyebrow">REVIEWER DETAIL</span><h1>Request unavailable</h1></div></div><div className="empty-state"><strong>Not assigned</strong><p>Reviewer processing and resolution have not been implemented in the backend.</p></div></div>
    </AppShell>
  );
}
