"use client";
import { AppShell } from "@/components/app-shell";
import { demoRequirements } from "@/mocks/fixtures";

export default function RequirementsPage() {
  return (
    <AppShell>
      <div className="detail-page">
        <div className="page-heading"><div><span className="eyebrow">REGULATORY ROUTE</span><h1>Requirements</h1></div></div>
        <div className="requirements-list">
          {demoRequirements.map((item) => (
            <article key={item.title}><div className={`requirement-state ${item.state.toLowerCase().replace(" ", "-")}`}>{item.state}</div><div><h3>{item.title}</h3><p>{item.detail}</p></div><button className="button secondary small">View details</button></article>
          ))}
        </div>
      </div>
    </AppShell>
  );
}
