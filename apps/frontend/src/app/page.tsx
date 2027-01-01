import Link from "next/link";
import { ArrowRight, FileCheck2, GitBranch, Mic2, ShieldCheck } from "lucide-react";

export default function Home() {
  return (
    <main className="marketing">
      <nav className="marketing-nav">
        <Link className="brand" href="/"><span className="brand-mark">U</span><span>UdyamSetu <b>AI</b></span></Link>
        <div>
          <Link href="/help">How it works</Link>
          <Link href="/login">Sign in</Link>
          <Link className="button primary small" href="/dashboard">Start a business case</Link>
        </div>
      </nav>
      <section className="hero">
        <div className="hero-copy">
          <div className="eyebrow">VOICE-FIRST COMPLIANCE WORKSPACE</div>
          <h1>Navigate business compliance <em>with clarity.</em></h1>
          <p>Speak in your own language, understand applicable requirements, confirm business information and prepare an evidence-backed readiness pack.</p>
          <div className="hero-actions">
            <Link className="button primary" href="/dashboard">Start a business case <ArrowRight size={17} /></Link>
            <Link className="button secondary" href="/demo">Explore interactive demo</Link>
          </div>
          <div className="mock-notice"><ShieldCheck size={15} /> Fictional demonstration. No government submission.</div>
        </div>
        <div className="product-preview" aria-label="Product interface preview">
          <div className="preview-top"><span className="preview-dot"></span><span>Sample Works</span><b>Revision 3</b></div>
          <div className="preview-grid">
            <div className="preview-chat">
              <div className="preview-label">AI Assistant</div>
              <div className="bubble owner">We have operations in two locations.</div>
              <div className="bubble ai">I found a change. Two active sites may require additional proof.</div>
              <div className="candidate-card"><span>Candidate fact</span><strong>Active sites</strong><b>2 confirmed</b></div>
            </div>
            <div className="preview-facts">
              <div className="preview-label">Business profile</div>
              <p><span>Business name</span><strong>Sample Works</strong></p>
              <p><span>Active sites</span><strong>2</strong></p>
              <p><span>Employees</span><strong>18</strong></p>
            </div>
            <div className="preview-route">
              <div className="preview-label">Regulatory route</div>
              <div className="route-score"><span>Needs evidence</span><strong>2 blockers</strong></div>
              <div className="route-line blocked"></div>
              <p>Additional site proof required</p>
            </div>
          </div>
        </div>
      </section>
      <section className="steps-section">
        <div className="section-heading"><span>THE JOURNEY</span><h2>From conversation to a clear next step</h2></div>
        <div className="steps">
          {[
            ["01", "Speak or type", "Share business details in English, Hindi or Hinglish."],
            ["02", "Confirm facts", "Review and correct AI-proposed business facts."],
            ["03", "Inspect evidence", "Upload, preview and map supporting documents."],
            ["04", "Understand the route", "See applicable requirements and blockers."],
            ["05", "Review the pack", "Prepare a versioned, evidence-backed mock pack."],
          ].map(([num, title, text]) => (
            <article key={num}><span>{num}</span><h3>{title}</h3><p>{text}</p></article>
          ))}
        </div>
      </section>
      <section className="feature-section">
        <div className="feature-card"><Mic2 /><h3>Multilingual assistant</h3><p>Talk or type with typed and voice-first interactions.</p></div>
        <div className="feature-card"><FileCheck2 /><h3>Evidence-backed guidance</h3><p>Keep documents connected to facts and requirements.</p></div>
        <div className="feature-card"><GitBranch /><h3>Regulatory Digital Twin</h3><p>See how changed information alters the decision pathway.</p></div>
      </section>
      <footer className="marketing-footer">
        <Link className="brand" href="/"><span className="brand-mark">U</span><span>UdyamSetu <b>AI</b></span></Link>
        <div><Link href="/about">About</Link><Link href="/help">Help</Link><Link href="/privacy">Privacy</Link><span>Fictional mock application only</span></div>
      </footer>
    </main>
  );
}
