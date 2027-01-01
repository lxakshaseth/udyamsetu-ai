"use client";
import { AppShell } from "@/components/app-shell";
import { demoFacts } from "@/mocks/fixtures";

export default function ProfilePage() {
  return (
    <AppShell>
      <div className="detail-page">
        <div className="page-heading"><div><span className="eyebrow">BUSINESS PROFILE</span><h1>Confirmed facts</h1></div><button className="button primary small">Edit profile</button></div>
        <div className="table-card">
          {demoFacts.map((fact) => (
            <article key={fact.name}><div><span>{fact.name}</span><strong>{fact.value}</strong></div><span className={`fact-status ${fact.status}`}>{fact.status}</span></article>
          ))}
        </div>
      </div>
    </AppShell>
  );
}
