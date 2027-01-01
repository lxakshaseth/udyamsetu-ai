"use client";

import Link from "next/link";
import { ArrowRight, Check, Globe2, Route } from "lucide-react";
import { useState } from "react";
import { AppShell } from "@/components/app-shell";

export default function NewCasePage() {
  const [language, setLanguage] = useState("English");
  return (
    <AppShell>
      <div className="onboarding">
        <div className="page-heading"><div><span className="eyebrow">NEW CASE</span><h1>Create a business case</h1></div></div>
        <div className="onboarding-card">
          <section><span className="step-number">1</span><div><h2>Choose your language</h2><p>Continue with the language you prefer.</p></div></section>
          <div className="choice-grid">
            {["English", "Hindi", "Hinglish"].map((item) => (
              <button key={item} className={language === item ? "choice active" : "choice"} onClick={() => setLanguage(item)}>
                <Globe2 /><strong>{item}</strong>{language === item && <Check size={16} />}
              </button>
            ))}
          </div>
          <section><span className="step-number">2</span><div><h2>Choose a fictional journey</h2><p>Available training journeys may be loaded from the live backend.</p></div></section>
          <div className="journey-card"><div className="journey-icon"><Route /></div><div><strong>F1 — MSME readiness</strong><p>Demonstration journey · Fictional ruleset F1-v1</p></div><span className="status-pill success">Selected</span></div>
          <label className="form-field"><span>Case title</span><input defaultValue="Sample Works" /></label>
          <div className="mock-notice"><Check size={15} /> Do not enter real identity documents or sensitive government details.</div>
          <Link className="button primary" href="/cases/CASE-F1-2026-001">Create fictional case <ArrowRight size={17} /></Link>
        </div>
      </div>
    </AppShell>
  );
}
