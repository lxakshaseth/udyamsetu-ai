"use client";
import { AppShell } from "@/components/app-shell";

export default function HistoryPage() {
  return (
    <AppShell>
      <div className="detail-page">
        <div className="page-heading"><div><span className="eyebrow">CASE HISTORY</span><h1>Revision timeline</h1></div></div>
        <div className="timeline">
          {[["Revision 3", "Two active sites confirmed", "Today"], ["Revision 2", "Annual turnover candidate added", "Yesterday"], ["Revision 1", "Case and snapshot created", "Dec 28"]].map(([rev, title, date]) => (
            <article key={rev}><span></span><div><small>{date}</small><h3>{rev}</h3><p>{title}</p></div></article>
          ))}
        </div>
      </div>
    </AppShell>
  );
}
