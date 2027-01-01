"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  BarChart3, Bot, Building2, ChevronLeft, CircleHelp, ClipboardCheck,
  FileText, GitCompareArrows, MessageSquareText, Settings, ShieldCheck,
  UserRound,
} from "lucide-react";
import { useApp } from "@/providers/app-provider";

const links = [
  { href: "/dashboard", label: "Overview", icon: BarChart3 },
  { href: "/cases/CASE-F1-2026-001", label: "AI Assistant", icon: Bot },
  { href: "/cases/CASE-F1-2026-001/profile", label: "Business Profile", icon: Building2 },
  { href: "/cases/CASE-F1-2026-001/documents", label: "Documents & Evidence", icon: FileText },
  { href: "/cases/CASE-F1-2026-001/requirements", label: "Requirements", icon: ClipboardCheck },
  { href: "/cases/CASE-F1-2026-001/compare", label: "Digital Twin", icon: GitCompareArrows },
  { href: "/cases/CASE-F1-2026-001/pack", label: "Readiness Pack", icon: ShieldCheck },
  { href: "/cases/CASE-F1-2026-001/reviews", label: "Human Review", icon: MessageSquareText },
];

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const { mode, setMode, language, setLanguage } = useApp();

  return (
    <div className="app-shell">
      <aside className="sidebar">
        <Link className="brand" href="/" aria-label="UdyamSetu AI home">
          <span className="brand-mark">U</span>
          <span>UdyamSetu <b>AI</b></span>
        </Link>
        <nav className="side-nav" aria-label="Primary navigation">
          {links.map((item) => {
            const Icon = item.icon;
            const active = pathname === item.href ||
              (item.href !== "/dashboard" && pathname.startsWith(item.href));
            return (
              <Link key={item.href} href={item.href} className={active ? "active" : ""}>
                <Icon size={18} />
                <span>{item.label}</span>
              </Link>
            );
          })}
        </nav>
        <div className="sidebar-bottom">
          <Link href="/settings"><Settings size={18} /> Settings</Link>
          <Link href="/help"><CircleHelp size={18} /> Help</Link>
        </div>
      </aside>
      <main className="app-main">
        <header className="topbar">
          <button className="icon-button" aria-label="Collapse sidebar"><ChevronLeft size={18} /></button>
          <div className="case-breadcrumb">
            <strong>Sample Works</strong>
            <span>CASE-F1-2026-001 · Revision 3</span>
          </div>
          <div className="topbar-actions">
            <select
              aria-label="Language"
              value={language}
              onChange={(event) => setLanguage(event.target.value as typeof language)}
            >
              <option>English</option>
              <option>Hindi</option>
              <option>Hinglish</option>
            </select>
            <button
              className={`mode-badge ${mode}`}
              onClick={() => setMode(mode === "demo" ? "live" : "demo")}
              title="Toggle demo and live mode"
            >
              {mode === "demo" ? "Demo mode" : "Live mode"}
            </button>
            <button className="avatar" aria-label="User profile"><UserRound size={18} /></button>
          </div>
        </header>
        <div className="app-content">{children}</div>
      </main>
    </div>
  );
}
