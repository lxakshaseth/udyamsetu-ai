"use client";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useState } from "react";
import { AppShell } from "@/components/app-shell";

export default function ScenarioPage() {
  const params = useParams<{ scenarioId: string }>();
  const title = params.scenarioId?.replaceAll("-", " ").replace(/\b\w/g, (char) => char.toUpper()) ?? "Scenario";
  const [revision, setRevision] = useState(1);
  const [evidenceSupplied, setEvidenceSupplied] = useState(false);

  return (
    <AppShell>
      <div className="detail-page">
        <div className="page-heading"><div><span className="eyebrow">FICTIONAL SCENARIO</span><h1>{title}</h1></div><Link className="button primary small" href="/cases/CASE-F1-2026-001">Open workspace</Link></div>
        <div className="scenario-demo">
          <div className="bubble owner">We have operations in two locations, but only one site was recorded earlier.</div>
          <div className="bubble ai">I detected a business fact change. Please confirm the second site before evidence mapping.</div>
          {revision === 1 ? (
            <button className="button primary" onClick={() => setRevision(2)}>Confirm candidate: 2 active sites</button>
          ) : (
            <>
              <div className="pack-banner"><strong>Revision {revision} · {evidenceSupplied ? "Fictional draft available" : "Route B · D2 and L1 missing"}</strong></div>
              {!evidenceSupplied && <button className="button primary" onClick={() => { setEvidenceSupplied(true); setRevision(3); }}>Supply fictional D2 and L1 evidence</button>}
              {evidenceSupplied && <button className="button secondary" onClick={() => { setRevision(1); setEvidenceSupplied(false); }}>Reset scenario</button>}
            </>
          )}
          <div className="impact-grid">
            <article><span>Before</span><strong>{revision === 1 ? "One active site" : "Route A"}</strong><p>{revision === 1 ? "Revision 1" : "Previous snapshot superseded"}</p></article>
            <article><span>After</span><strong>{revision >= 2 ? "Two active sites · Route B" : "Pending confirmation"}</strong><p>{revision === 3 ? "Fictional evidence resolved" : "Draft remains blocked"}</p></article>
          </div>
        </div>
      </div>
    </AppShell>
  );
}
