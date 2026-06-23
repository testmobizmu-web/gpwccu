import { createClient } from "@/lib/supabase/server";
import { unwrapOne } from "@/lib/supabase/relations";
import { formatCurrency, formatDate } from "@/lib/utils";
import { PrintDocument, PrintMeta, PrintSignatures } from "@/components/print/PrintLayout";

export default async function LoansReportPrintPage() {
  const supabase = await createClient();

  const [loansResult, repaymentsResult] = await Promise.all([
    supabase
      .from("loans")
      .select(
        `id, loan_no, principal_amount, status, start_date, members ( member_no, full_name )`,
      )
      .order("start_date", { ascending: false })
      .limit(500),
    supabase.from("loan_repayments").select("loan_id, amount"),
  ]);

  const repByLoan = new Map<string, number>();
  for (const r of repaymentsResult.data ?? []) {
    repByLoan.set(r.loan_id, (repByLoan.get(r.loan_id) ?? 0) + Number(r.amount ?? 0));
  }

  const loans = (loansResult.data ?? []).map((l) => {
    const paid = repByLoan.get(l.id) ?? 0;
    return {
      ...l,
      members: unwrapOne(l.members),
      paid,
      balance: Math.max(Number(l.principal_amount ?? 0) - paid, 0),
    };
  });

  const totalPrincipal = loans.reduce((s, l) => s + Number(l.principal_amount ?? 0), 0);
  const totalPaid = loans.reduce((s, l) => s + l.paid, 0);
  const totalBalance = loans.reduce((s, l) => s + l.balance, 0);

  return (
    <PrintDocument title="Loan Report">
      <PrintMeta
        items={[
          { label: "Report Date", value: formatDate(new Date()) },
          { label: "Loans", value: loans.length.toString() },
          { label: "Total Principal", value: formatCurrency(totalPrincipal) },
          { label: "Outstanding Balance", value: formatCurrency(totalBalance) },
        ]}
      />

      <table className="mt-6 w-full border-collapse text-xs">
        <thead>
          <tr className="border-b-2 border-slate-300 text-left">
            <th className="py-1.5">Loan No.</th>
            <th className="py-1.5">Member</th>
            <th className="py-1.5">Status</th>
            <th className="py-1.5 text-right">Principal</th>
            <th className="py-1.5 text-right">Repaid</th>
            <th className="py-1.5 text-right">Balance</th>
          </tr>
        </thead>
        <tbody>
          {loans.map((l) => (
            <tr key={l.id} className="border-b border-slate-100">
              <td className="py-1.5">{l.loan_no}</td>
              <td className="py-1.5">{l.members?.full_name ?? "—"}</td>
              <td className="py-1.5 capitalize">{l.status}</td>
              <td className="py-1.5 text-right">{formatCurrency(l.principal_amount)}</td>
              <td className="py-1.5 text-right">{formatCurrency(l.paid)}</td>
              <td className="py-1.5 text-right font-semibold">{formatCurrency(l.balance)}</td>
            </tr>
          ))}
        </tbody>
        <tfoot>
          <tr className="border-t-2 border-slate-300 font-extrabold text-[#061528]">
            <td className="py-2" colSpan={3}>Totals</td>
            <td className="py-2 text-right">{formatCurrency(totalPrincipal)}</td>
            <td className="py-2 text-right">{formatCurrency(totalPaid)}</td>
            <td className="py-2 text-right">{formatCurrency(totalBalance)}</td>
          </tr>
        </tfoot>
      </table>

      <PrintSignatures blocks={["Prepared By", "Authorised Officer", "Auditor"]} />
    </PrintDocument>
  );
}
