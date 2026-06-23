"use client";

import { useState } from "react";
import { Download, Loader2 } from "lucide-react";
import { buttonClass } from "@/components/ui/primitives";
import { getDocumentSignedUrl } from "@/app/(admin)/admin/documents/actions";

export function DocumentDownloadButton({
  documentId,
  label = "View / Download",
  size = "sm",
}: {
  documentId: string;
  label?: string;
  size?: "sm" | "md";
}) {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function open() {
    setLoading(true);
    setError(null);
    try {
      const url = await getDocumentSignedUrl(documentId);
      window.open(url, "_blank", "noopener,noreferrer");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Unable to open document.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="inline-flex flex-col items-end gap-1">
      <button
        type="button"
        onClick={open}
        disabled={loading}
        className={buttonClass("secondary", size)}
      >
        {loading ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Download className="h-3.5 w-3.5" />}
        {label}
      </button>
      {error ? <span className="text-[11px] font-medium text-rose-600">{error}</span> : null}
    </div>
  );
}
