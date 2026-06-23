import { createClient } from "@/lib/supabase/server";
import { formatCurrency, formatDate } from "@/lib/utils";
import { PrintDocument, PrintMeta, PrintSignatures } from "@/components/print/PrintLayout";

export default async function CashBookReportPrintPage() {
  const supabase = await createClient();

  const { data: rows } = await supabase
    .from("cashbook_entries")
    .select("id, entry_no, entry_type, category, description, debit, credit, entry_date")
    .order("entry_date", { ascending: false })
    .limit(500);

  const entries = rows ?? [];
  const totalDebit = entries.reduce((s, e) => s + Number(e.debit ?? 0), 0);
  const totalCredit = entries.reduce((s, e) => s + Number(e.credit ?? 0), 0);

  return (
    <PrintDocument title="Cash Book Report">
      <PrintMeta
        items={[
          { label: "Report Date", value: formatDate(new Date()) },
          { label: "Entries", value: entries.length.toString() },
          { label: "Total Debit", value: formatCurrency(totalDebit) },
          { label: "Total Credit", value: formatCurrency(totalCredit) },
        ]}
      />

      <table className="mt-6 w-full border-collapse text-xs">
        <thead>
          <tr className="border-b-2 border-slate-300 text-left">
            <th className="py-1.5">Entry No.</th>
            <th className="py-1.5">Type</th>
            <th className="py-1.5">Category</th>
            <th className="py-1.5">Date</th>
            <th className="py-1.5 text-right">Debit</th>
            <th className="py-1.5 text-right">Credit</th>
          </tr>
        </thead>
        <tbody>
          {entries.map((e) => (
            <tr key={e.id} className="border-b border-slate-100">
              <td className="py-1.5">{e.entry_no}</td>
              <td className="py-1.5 capitalize">{e.entry_type}</td>
              <td className="py-1.5">{e.category ?? "—"}</td>
              <td className="py-1.5">{formatDate(e.entry_date)}</td>
              <td className="py-1.5 text-right">{Number(e.debit) > 0 ? formatCurrency(e.debit) : "—"}</td>
              <td className="py-1.5 text-right">{Number(e.credit) > 0 ? formatCurrency(e.credit) : "—"}</td>
            </tr>
          ))}
        </tbody>
        <tfoot>
          <tr className="border-t-2 border-slate-300 font-extrabold text-[#061528]">
            <td className="py-2" colSpan={4}>Totals</td>
            <td className="py-2 text-right">{formatCurrency(totalDebit)}</td>
            <td className="py-2 text-right">{formatCurrency(totalCredit)}</td>
          </tr>
          <tr className="font-extrabold text-[#061528]">
            <td className="py-1" colSpan={4}>Closing Balance</td>
            <td className="py-1 text-right" colSpan={2}>{formatCurrency(totalDebit - totalCredit)}</td>
          </tr>
        </tfoot>
      </table>

      <PrintSignatures blocks={["Prepared By", "Treasurer", "Auditor"]} />
    </PrintDocument>
  );
}
