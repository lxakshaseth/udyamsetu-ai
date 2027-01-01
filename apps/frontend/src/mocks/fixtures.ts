export type FactStatus = "confirmed" | "pending" | "conflict";

export const demoCase = {
  id: "CASE-F1-2026-001",
  title: "Sample Works",
  journey: "F1 — MSME readiness",
  revision: 3,
  status: "In progress",
  readiness: "Needs evidence",
  updatedAt: "Today, 10:42 AM",
};

export const demoFacts = [
  { name: "Business name", value: "Sample Works", status: "confirmed" as FactStatus },
  { name: "Active sites", value: "2", status: "confirmed" as FactStatus },
  { name: "Employees", value: "18", status: "confirmed" as FactStatus },
  { name: "Annual turnover", value: "₹42 lakh", status: "pending" as FactStatus },
  { name: "Designated contact", value: "R. Sharma", status: "confirmed" as FactStatus },
];

export const demoRequirements = [
  { title: "Register for applicable MSME category", state: "Conditional", detail: "Depends on the confirmed turnover period." },
  { title: "Maintain evidence for both operational sites", state: "Blocked", detail: "Additional site proof is required." },
  { title: "Confirm designated business contact", state: "Satisfied", detail: "Candidate fact confirmed." },
  { title: "Retain a revision-linked document checklist", state: "In progress", detail: "Checklist is based on revision 3." },
];

export const demoDocuments = [
  { name: "lease-agreement-jp-nagar.pdf", pages: 8, status: "Verified" },
  { name: "lease-agreement-peenya.pdf", pages: 6, status: "Needs mapping" },
  { name: "turnover-summary-2025.pdf", pages: 3, status: "Pending review" },
];

export const scenarios = [
  { id: "changed-facts", title: "Changed business facts", summary: "A second site changes the required evidence and route.", tag: "Revision" },
  { id: "missing-evidence", title: "Missing mandatory evidence", summary: "A required site document is present but not yet mapped.", tag: "Evidence" },
  { id: "ambiguous-facts", title: "Ambiguous business information", summary: "An extracted turnover value needs owner confirmation.", tag: "Conflict" },
  { id: "human-review", title: "Human clarification", summary: "The journey needs an owner clarification request.", tag: "Review" },
];
