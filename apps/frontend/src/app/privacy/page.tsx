import Link from "next/link";

export default function PrivacyPage() {
  return (
    <main className="info-page"><nav className="marketing-nav"><Link className="brand" href="/"><span className="brand-mark">U</span><span>UdyamSetu <b>AI</b></span></Link></nav><section><span className="eyebrow">PRIVACY</span><h1>Use synthetic data</h1><p>Do not upload Aadhaar, PAN, passwords or real financial documents in this demonstration. Live authentication and private document workflows remain unavailable.</p><Link className="button primary" href="/">Return home</Link></section></main>
  );
}
