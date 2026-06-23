"use client";

import { useEffect } from "react";
import { Printer } from "lucide-react";

export function PrintTriggerButton({ auto = false }: { auto?: boolean }) {
  useEffect(() => {
    if (auto) {
      const t = setTimeout(() => window.print(), 400);
      return () => clearTimeout(t);
    }
  }, [auto]);

  return (
    <button
      type="button"
      onClick={() => window.print()}
      className="inline-flex items-center gap-1.5 rounded-lg bg-[#061528] px-3 py-2 text-xs font-semibold text-white shadow-sm transition hover:bg-[#0b1f3a]"
    >
      <Printer className="h-3.5 w-3.5" />
      Print Document
    </button>
  );
}
