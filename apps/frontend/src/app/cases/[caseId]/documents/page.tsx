"use client";
import { AppShell } from "@/components/app-shell";
import { demoDocuments } from "@/mocks/fixtures";
import { FileText, Upload } from "lucide-react";

export default function DocumentsPage() {
  return (
    <AppShell>
      <div className="detail-page">
        <div className="page-heading"><div><span className="eyebrow">EVIDENCE</span><h1>Documents</h1></div><button className="button primary" disabled title="Live upload unavailable"><Upload size={16} /> Upload unavailable</button></div>
        <div className="upload-zone"><Upload /><strong>Fictional document preview</strong><p>Live upload is not implemented. Demo metadata is shown below.</p></div>
        <div className="document-grid">
          {demoDocuments.map((doc) => (
            <article key={doc.name}><div className="document-icon"><FileText /></div><strong>{doc.name}</strong><span>{doc.pages} pages</span><b className={`status-pill ${doc.status === "Verified" ? "success" : "warning"}`}>{doc.status}</b></article>
          ))}
        </div>
      </div>
    </AppShell>
  );
}
