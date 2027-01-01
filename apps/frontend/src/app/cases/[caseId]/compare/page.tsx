"use client";
import { AppShell } from "@/components/app-shell";
import { ArrowRight } from "lucide-react";

export default function ComparePage() {
  return (
    <AppShell>
      <div className="detail-page">
        <div className="page-heading"><div><span className="eyebrow">REGULATORY DIGITAL TWIN</span><h1>Revision comparison</h1></div></div>
        <div className="comparison-card">
          <div><span>Revision 2</span><h2>One active site</h2><p>Lease proof available</p><b className="status-pill success">Route A</b></div>
          <div className="compare-arrow"><ArrowRight /></div>
          <div><span>Revision 3</span><h2>Two active sites</h2><p>Second-site proof required</p><b className="status-pill warning">Route B</b></div>
        </div>
        <div className="impact-grid">
          <article><span>Requirement change</span><strong>Additional site evidence</strong><p>One extra document checklist item</p></article>
          <article><span>Draft status</span><strong>Superseded</strong><p>Revision 2 pack is no longer current</p></article>
        </div>
      </div>
    </AppShell>
  );
}
