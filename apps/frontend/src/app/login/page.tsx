import Link from "next/link";
import { ArrowRight, LockKeyhole } from "lucide-react";

export default function LoginPage() {
  return (
    <main className="auth-page">
      <div className="auth-card">
        <Link className="brand" href="/"><span className="brand-mark">U</span><span>UdyamSetu <b>AI</b></span></Link>
        <div className="auth-icon"><LockKeyhole /></div>
        <h1>Live sign-in unavailable</h1>
        <p>Backend session issuance and the complete CSRF protocol are not implemented yet. This screen never creates a fabricated authenticated session.</p>
        <Link className="button primary full" href="/demo">Continue in demo mode <ArrowRight size={17} /></Link>
        <Link className="auth-link" href="/">Return to home</Link>
      </div>
    </main>
  );
}
