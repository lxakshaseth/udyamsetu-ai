"use client";
import { AppShell } from "@/components/app-shell";
import { Download, FileCheck2, ShieldAlert } from "lucide-react";

export default function PackPage() {
  return (
    <AppShell>
      <div className="detail-page">
        <div className="page-heading"><div><span className="eyebrow">READINESS PACK</span><h1>Decision pack</h1></div><button className="button secondary" disabled><Download size={16} /> Exports unavailable</button></div>
        <div className="pack-banner"><ShieldAlert /><div><strong>No authoritative readiness decision</strong><p>Verified evaluation and real export APIs are not implemented. This page shows a fictional demo layout only.</p></div></div>
        <div className="pack-layout">
          <aside><strong>Sample Works</strong><span>Revision 3</span><a className="active">Readiness summary</a><a>Evidence checklist</a><a>Clarification history</a></aside>
          <section><span className="eyebrow">FICTIONAL DEMONSTRATION</span><h2>Readiness summary</h2><div className="pack-status"><FileCheck2 /><div><strong>Needs evidence</strong><p>Not an official or government decision</p></div></div><h3>Outstanding items</h3><ul><li>Map proof for the second active site</li><li>Confirm annual turnover source period</li><li>Complete human clarification if source conflict remains</li></ul></section>
        </div>
      </div>
    </AppShell>
  );
}
