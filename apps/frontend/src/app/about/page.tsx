import Link from "next/link";

export default function AboutPage() {
  return (
    <main className="info-page">
      <nav className="marketing-nav">
        <Link className="brand" href="/"><span className="brand-mark">U</span><span>UdyamSetu <b>AI</b></span></Link>
      </nav>
      <section>
        <span className="eyebrow">ABOUT</span>
        <h1>A clearer regulatory readiness workspace</h1>
        <p>UdyamSetu AI connects multilingual conversation, confirmed business facts, evidence and regulatory revisions for Indian MSMEs.</p>
        <p>Fictional demonstrations never represent government approval or official submission.</p>
        <Link className="button primary" href="/demo">Explore demo</Link>
      </section>
    </main>
  );
}
