import Link from "next/link";
import { env } from "@/lib/env";

export function Logo() {
  return (
    <span className="flex items-center gap-2.5">
      <svg viewBox="0 0 32 32" className="size-8" aria-hidden="true">
        <rect width="32" height="32" rx="9" fill="#1d5fd1" />
        <path d="M9 12h14l-1.2 11H10.2L9 12Z" fill="none" stroke="#fff" strokeWidth="2" strokeLinejoin="round" />
        <path d="M12.5 12a3.5 3.5 0 0 1 7 0" fill="none" stroke="#fff" strokeWidth="2" />
        <circle cx="16" cy="17.5" r="1.8" fill="#fff" />
      </svg>
      <span className="text-lg font-bold tracking-tight whitespace-nowrap">ShopperIQ <span className="hidden font-normal text-muted sm:inline">Audit</span></span>
    </span>
  );
}

export function SiteHeader() {
  return (
    <header className="border-b border-line bg-surface">
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-4 px-5">
        <Link href="/" aria-label="ShopperIQ Audit home"><Logo /></Link>
        <nav aria-label="Main" className="flex items-center gap-1 font-medium sm:gap-2">
          <Link href="/history" className="rounded-lg px-2.5 py-2 whitespace-nowrap text-muted hover:text-ink">My reports</Link>
          <Link href="/contact" className="rounded-lg px-2.5 py-2 whitespace-nowrap text-muted hover:text-ink">Contact</Link>
        </nav>
      </div>
    </header>
  );
}

export function SiteFooter() {
  return (
    <footer className="border-t border-line bg-surface">
      <div className="mx-auto flex max-w-6xl flex-col gap-2 px-5 py-8 text-muted sm:flex-row sm:justify-between">
        <p>A free tool by <a href={env.COMPANY_URL} className="font-medium text-ink underline underline-offset-4">Encircle Technologies</a></p>
        <p>We only read public pages, and we follow each site&apos;s rules.</p>
      </div>
    </footer>
  );
}
