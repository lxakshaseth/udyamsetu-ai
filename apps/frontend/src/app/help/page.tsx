import Link from "next/link";

export default function HelpPage() {
  return (
    <main className="info-page"><nav className="marketing-nav"><Link className="brand" href="/"><span className="brand-mark">U</span><span>UdyamSetu <b>AI</b></span></Link></nav><section><span className="eyebrow">HOW IT WORKS</span><h1>Using UdyamSetu AI</h1><ol><li>Speak or type business details.</li><li>Confirm proposed facts.</li><li>Inspect evidence and blockers.</li><li>Compare changes across revisions.</li><li>Prepare a clearly labeled mock pack.</li></ol><Link className="button primary" href="/demo">Open demo</Link></section></main>
  );
}
