"use client";

import { useState } from "react";
import Link from "next/link";
import { AlertTriangle, ArrowRight, CheckCircle2, Send, Upload } from "lucide-react";
import { AppShell } from "@/components/app-shell";
import { VoiceRecorder } from "@/components/voice-recorder";
import { demoFacts, demoRequirements } from "@/mocks/fixtures";

const workflow = ["Start", "Confirm Facts", "Inspect Evidence", "Compare Changes", "Review Pack"];

export default function CaseWorkspacePage() {
  const [message, setMessage] = useState("");
  const [candidateConfirmed, setCandidateConfirmed] = useState(false);
  const [messages, setMessages] = useState([
    { role: "ai", text: "Welcome. I have the Sample Works profile at revision 3. What would you like to clarify?" },
  ]);

  function sendMessage() {
    if (!message.trim()) return;
    setMessages((current) => [...current, { role: "owner", text: message.trim() }]);
    setMessage("");
  }

  return (
    <AppShell>
      <div className="workflow-bar">
        {workflow.map((step, index) => (
          <button key={step} className={index === 0 ? "active" : ""}>
            <span>{index + 1}</span>{step}
          </button>
        ))}
      </div>
      <div className="workspace-grid">
        <section className="conversation-panel">
          <div className="panel-heading"><div><span className="eyebrow">AI ASSISTANT</span><h2>Conversation</h2></div><button className="icon-button" aria-label="Upload document"><Upload size={17} /></button></div>
          <div className="messages">
            {messages.map((item, index) => (
              <div className={`message ${item.role}`} key={index}>
                <div className="message-avatar">{item.role === "ai" ? "U" : "RS"}</div>
                <div><span>{item.role === "ai" ? "UdyamSetu AI" : "You"}</span><p>{item.text}</p></div>
              </div>
            ))}
            <div className="candidate-card">
              <div><span>Candidate fact</span><strong>Annual turnover</strong></div>
              <p>“₹42 lakh for the last financial year”</p>
              <div className="candidate-actions">
                <button className="button secondary small">Reject</button>
                <button
                  className="button primary small"
                  onClick={() => {
                    setCandidateConfirmed(true);
                    setMessages((current) => [
                      ...current,
                      { role: "ai", text: "Confirmed: annual turnover is ₹42 lakh. The revision remains unchanged until the backend commits the fact batch." },
                    ]);
                  }}
                  disabled={candidateConfirmed}
                >
                  {candidateConfirmed ? "Confirmed" : "Confirm fact"}
                </button>
              </div>
            </div>
          </div>
          <div className="composer">
            <VoiceRecorder onTranscript={(text) => {
              setMessages((current) => [...current, { role: "owner", text }]);
            }} />
            <input value={message} onChange={(event) => setMessage(event.target.value)} onKeyDown={(event) => event.key === "Enter" && sendMessage()} placeholder="Ask about requirements or type a correction..." />
            <button className="send-button" onClick={sendMessage} aria-label="Send message"><Send size={18} /></button>
          </div>
        </section>
        <section className="profile-panel">
          <div className="panel-heading"><div><span className="eyebrow">DIGITAL TWIN</span><h2>Business profile</h2></div><Link href="/cases/CASE-F1-2026-001/profile">Edit</Link></div>
          <div className="facts-list">
            {demoFacts.map((fact) => (
              <article key={fact.name}><div><span>{fact.name}</span><strong>{fact.value}</strong></div><span className={`fact-status ${fact.status}`}>{fact.status}</span></article>
            ))}
          </div>
          <div className="revision-note"><span>Snapshot</span><strong>Revision 3</strong><p>Fictional data · No external source</p></div>
        </section>
        <section className="route-panel">
          <div className="panel-heading"><div><span className="eyebrow">REGULATORY ROUTE</span><h2>Readiness</h2></div></div>
          <div className="readiness-card warning">
            <AlertTriangle size={20} /><div><span>Current status</span><strong>Needs evidence</strong></div>
          </div>
          <div className="blockers">
            <span>Next actions</span>
            {demoRequirements.slice(0, 3).map((item) => (
              <article key={item.title}>
                {item.state === "Satisfied" ? <CheckCircle2 size={16} /> : <AlertTriangle size={16} />}
                <div><strong>{item.title}</strong><p>{item.detail}</p></div>
              </article>
            ))}
          </div>
          <Link className="next-action" href="/cases/CASE-F1-2026-001/documents">Continue evidence <ArrowRight size={16} /></Link>
        </section>
      </div>
    </AppShell>
  );
}
