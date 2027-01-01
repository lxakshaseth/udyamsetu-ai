"use client";

import Link from "next/link";
import { ArrowRight, Clock3, Plus, Search, SlidersHorizontal } from "lucide-react";
import { AppShell } from "@/components/app-shell";
import { demoCase } from "@/mocks/fixtures";

export default function DashboardPage() {
  return (
    <AppShell>
      <div className="dashboard">
        <div className="page-heading">
          <div><span className="eyebrow">OWNER WORKSPACE</span><h1>Good morning, Rajesh</h1></div>
          <Link className="button primary" href="/cases/new"><Plus size={17} /> New business case</Link>
        </div>
        <div className="metrics">
          <article><span>Total cases</span><strong>1</strong><small>Fictional demo case</small></article>
          <article><span>Awaiting confirmation</span><strong>1</strong><small>Turnover fact pending</small></article>
          <article><span>Active blockers</span><strong>2</strong><small>Evidence and comparison</small></article>
          <article><span>Under review</span><strong>0</strong><small>No reviewer assigned</small></article>
        </div>
        <section className="case-section">
          <div className="section-toolbar">
            <h2>Your cases</h2>
            <div className="toolbar-actions">
              <label className="search-box"><Search size={16} /><input aria-label="Search cases" placeholder="Search cases" /></label>
              <button className="button secondary small"><SlidersHorizontal size={16} /> Filter</button>
            </div>
          </div>
          <Link className="case-row" href="/cases/CASE-F1-2026-001">
            <div className="case-icon">S</div>
            <div className="case-name"><strong>{demoCase.title}</strong><span>{demoCase.id}</span></div>
            <div><span className="data-label">Journey</span><strong>{demoCase.journey}</strong></div>
            <div><span className="data-label">Revision</span><strong>r{demoCase.revision}</strong></div>
            <div><span className="status-pill warning">{demoCase.readiness}</span></div>
            <div className="case-updated"><Clock3 size={14} /> {demoCase.updatedAt}</div>
            <ArrowRight size={18} />
          </Link>
        </section>
      </div>
    </AppShell>
  );
}
