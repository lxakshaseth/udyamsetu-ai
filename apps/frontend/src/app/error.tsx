"use client";

export default function ErrorPage({ reset }: { reset: () => void }) {
  return (
    <main className="center-state">
      <span className="eyebrow">APPLICATION ERROR</span>
      <h1>We could not load this view</h1>
      <p>Case information has not been replaced with fictional data. Try loading the view again.</p>
      <button className="button primary" onClick={reset}>Try again</button>
    </main>
  );
}
