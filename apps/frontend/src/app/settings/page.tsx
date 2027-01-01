"use client";
import { AppShell } from "@/components/app-shell";

export default function SettingsPage() {
  return (
    <AppShell>
      <div className="detail-page"><div className="page-heading"><div><span className="eyebrow">SETTINGS</span><h1>Workspace preferences</h1></div></div><div className="table-card"><article><div><span>Language</span><strong>English</strong></div><button className="button secondary small">Change</button></article><article><div><span>Mode</span><strong>Demo</strong></div><button className="button secondary small">Toggle</button></article></div></div>
    </AppShell>
  );
}
