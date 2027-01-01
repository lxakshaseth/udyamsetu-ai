"use client";
import Link from "next/link";
import { AppShell } from "@/components/app-shell";
import { scenarios } from "@/mocks/fixtures";

export default function DemoPage() {
  return (
    <main className="demo-page">
      <nav className="marketing-nav"><Link className="brand" href="/"><span className="brand-mark">U</span><span>UdyamSetu <b>AI</b></span></Link><Link className="button secondary small" href="/dashboard">Open demo workspace</Link></nav>
      <div className="demo-heading"><span className="eyebrow">INTERACTIVE DEMO</span><h1>Explore a fictional regulatory journey</h1><p>All values are synthetic. No real documents or government submissions are used.</p></div>
      <div className="scenario-grid">
        {scenarios.map((scenario) => (
          <Link className="scenario-card" href={`/demo/${scenario.id}`} key={scenario.id}><span>{scenario.tag}</span><h2>{scenario.title}</h2><p>{scenario.summary}</p><b>Open scenario →</b></Link>
        ))}
      </div>
    </main>
  );
}
