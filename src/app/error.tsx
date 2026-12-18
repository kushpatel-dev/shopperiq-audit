"use client";

export default function ErrorPage() {
  return (
    <div className="mx-auto max-w-xl px-5 py-24 text-center">
      <h1 className="text-3xl font-extrabold tracking-tight">Something went wrong</h1>
      <p className="mt-2 text-muted">Your saved audits are safe. Please try loading this page again.</p>
      <button type="button" className="btn btn-primary mt-6" onClick={() => window.location.reload()}>Reload page</button>
    </div>
  );
}
