import type { ReactNode } from "react";
import { PrintTriggerButton } from "./PrintTriggerButton";

const ORG = {
  name: "Government Printing Workers' Co-operative Credit Union",
  short: "GPWCCU",
  address: "194 Royal Road, Beau Bassin",
  phone: "466 6088",
  email: "gpwccu@hotmail.com",
};

/** Official document letterhead. */
export function PrintHeader({ title }: { title: string }) {
  return (
    <header className="print-keep border-b-2 border-[#061528] pb-4">
      <div className="flex items-start justify-between gap-6">
        <div>
          <div className="flex items-center gap-3">
            <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-[#061528] text-lg font-extrabold text-white">
              GP
            </div>
            <div>
              <h1 className="text-lg font-extrabold leading-tight text-[#061528]">{ORG.name}</h1>
              <p className="text-xs font-semibold text-slate-500">{ORG.short} • Cooperative Credit Union</p>
            </div>
          </div>
        </div>
        <div className="text-right text-xs text-slate-600">
          <p>{ORG.address}</p>
          <p>Tel: {ORG.phone}</p>
          <p>{ORG.email}</p>
        </div>
      </div>
      <h2 className="mt-4 text-center text-base font-extrabold uppercase tracking-[0.18em] text-[#061528]">
        {title}
      </h2>
    </header>
  );
}

/** A labelled metadata row used in document headers. */
export function PrintMeta({ items }: { items: { label: string; value: ReactNode }[] }) {
  return (
    <dl className="grid grid-cols-2 gap-x-8 gap-y-1.5 text-sm sm:grid-cols-2">
      {items.map((it) => (
        <div key={it.label} className="flex justify-between gap-4 border-b border-dashed border-slate-200 py-1">
          <dt className="font-semibold text-slate-500">{it.label}</dt>
          <dd className="text-right font-bold text-[#061528]">{it.value}</dd>
        </div>
      ))}
    </dl>
  );
}

/** Signature blocks at the foot of an official document. */
export function PrintSignatures({
  blocks = ["Prepared By", "Authorised Officer", "Member Signature"],
}: {
  blocks?: string[];
}) {
  return (
    <div className="print-keep mt-12 grid gap-8 sm:grid-cols-3">
      {blocks.map((label) => (
        <div key={label} className="text-center">
          <div className="mb-1 border-t border-slate-400 pt-1.5" />
          <p className="text-xs font-semibold text-slate-600">{label}</p>
        </div>
      ))}
    </div>
  );
}

export function PrintFooter() {
  return (
    <footer className="mt-8 border-t border-slate-200 pt-3 text-center text-[10px] text-slate-400">
      <p>
        This is an official document of {ORG.name} ({ORG.short}). Generated on{" "}
        {new Date().toLocaleString("en-GB")}.
      </p>
    </footer>
  );
}

/**
 * Full-page print document wrapper. Renders a screen-only "Print" button
 * (hidden on paper) and the A4 document body.
 */
export function PrintDocument({
  title,
  children,
}: {
  title: string;
  children: ReactNode;
}) {
  return (
    <div className="min-h-screen bg-slate-100 py-8 print:bg-white print:py-0">
      <div className="no-print mx-auto mb-4 flex max-w-[210mm] items-center justify-between px-4">
        <a href="#" onClick={(e) => e.preventDefault()} className="text-xs font-semibold text-slate-400">
          GPWCCU Official Print View
        </a>
        <PrintTriggerButton />
      </div>
      <article className="print-document print-area mx-auto max-w-[210mm] bg-white px-10 py-10 shadow-[0_8px_24px_rgba(15,23,42,0.08)] print:px-0 print:py-0 print:shadow-none">
        <PrintHeader title={title} />
        <div className="mt-6">{children}</div>
        <PrintFooter />
      </article>
    </div>
  );
}

