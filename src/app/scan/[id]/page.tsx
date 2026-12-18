import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ScanProgress } from "@/components/scan-progress";
import { db } from "@/lib/db";
import { STAGES } from "@/lib/scanner/types";

export const metadata: Metadata = { title: "Scanning your store", robots: { index: false } };

export default async function ScanPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const audit = await db.audit.findUnique({ where: { id }, select: { requestedUrl: true } });
  if (!audit) notFound();
  return <div className="mx-auto max-w-2xl px-5 py-14"><ScanProgress id={id} url={audit.requestedUrl} stages={[...STAGES]} /></div>;
}
