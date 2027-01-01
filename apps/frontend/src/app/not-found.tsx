import Link from "next/link";

export default function NotFound() {
  return (
    <main className="center-state">
      <span className="eyebrow">404</span>
      <h1>This page could not be found</h1>
      <p>The route may not exist or it may not be available in the selected mode.</p>
      <Link className="button primary" href="/">Return home</Link>
    </main>
  );
}
