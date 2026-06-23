import { createClient } from "@/lib/supabase/server";
import { unwrapOne } from "@/lib/supabase/relations";
import { formatCurrency, formatDate } from "@/lib/utils";
import { PrintDocument, PrintMeta, PrintSignatures } from "@/components/print/PrintLayout";

export default async function SavingsReportPrintPage() {
  const supabase = await createClient();

  const { data: rows } = await supabase
    .from("savings_transactions")
    .select(
      `id, transaction_no, type, amount, transaction_date, members ( member_no, full_name )`,
    )
    .order("transaction_date", { ascending: false })
    .limit(500);

  const transactions = (rows ?? []).map((r) => ({ ...r, members: unwrapOne(r.members) }));

  const totalDeposits = transactions
    .filter((t) => t.type !== "withdrawal")
    .reduce((sum, t) => sum + Number(t.amount ?? 0), 0);
  const totalWithdrawals = transactions
    .filter((t) => t.type === "withdrawal")
    .reduce((sum, t) => sum + Number(t.amount ?? 0), 0);

  return (
    <PrintDocument title="Savings Report">
      <PrintMeta
        items={[
          { label: "Report Date", value: formatDate(new Date()) },
          { label: "Records", value: transactions.length.toString() },
          { label: "Total Deposits", value: formatCurrency(totalDeposits) },
          { label: "Total Withdrawals", value: formatCurrency(totalWithdrawals) },
        ]}
      />

      <table className="mt-6 w-full border-collapse text-xs">
        <thead>
          <tr className="border-b-2 border-slate-300 text-left">
            <th className="py-1.5">Transaction</th>
            <th className="py-1.5">Member</th>
            <th className="py-1.5">Type</th>
            <th className="py-1.5">Date</th>
            <th className="py-1.5 text-right">Amount</th>
          </tr>
        </thead>
        <tbody>
          {transactions.map((t) => (
            <tr key={t.id} className="border-b border-slate-100">
              <td className="py-1.5">{t.transaction_no}</td>
              <td className="py-1.5">{t.members?.full_name ?? "—"}</td>
              <td className="py-1.5 capitalize">{t.type}</td>
              <td className="py-1.5">{formatDate(t.transaction_date)}</td>
              <td className="py-1.5 text-right font-semibold">
                {t.type === "withdrawal" ? "-" : "+"}{formatCurrency(t.amount)}
              </td>
            </tr>
          ))}
        </tbody>
        <tfoot>
          <tr className="border-t-2 border-slate-300 font-extrabold text-[#061528]">
            <td className="py-2" colSpan={4}>Net Savings</td>
            <td className="py-2 text-right">{formatCurrency(totalDeposits - totalWithdrawals)}</td>
          </tr>
        </tfoot>
      </table>

      <PrintSignatures blocks={["Prepared By", "Authorised Officer", "Auditor"]} />
    </PrintDocument>
  );
}
