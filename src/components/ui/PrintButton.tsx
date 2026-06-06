"use client";

import { Printer } from "lucide-react";

export function PrintButton({
  label = "Print",
}: {
  label?: string;
}) {
  return (
    <button
      type="button"
      onClick={() => window.print()}
      className="inline-flex items-center justify-center gap-2 rounded-2xl bg-[#061528] px-5 py-3 text-sm font-black uppercase tracking-[0.14em] text-white shadow-sm transition hover:bg-[#0b1f3a] print:hidden"
    >
      <Printer className="h-4 w-4 text-sky-300" />
      {label}
    </button>
  );
}
