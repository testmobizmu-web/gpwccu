import { notFound } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { formatCurrency, formatDate } from "@/lib/utils";
import {
  PrintDocument,
  PrintMeta,
  PrintSignatures,
} from "@/components/print/PrintLayout";

export default async function MemberStatementPrintPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const supabase = await createClient();

  const { data: member } = await supabase
    .from("members")
    .select("id, member_no, full_name, telephone, email, status, joined_at")
    .eq("id", id)
    .maybeSingle();

  if (!member) notFound();

  const [savingsResult, loansResult, repaymentsResult] = await Promise.all([
    supabase
      .from("savings_transactions")
      .select("id, transaction_no, type, amount, transaction_date")
      .eq("member_id", id)
      .order("transaction_date", { ascending: true }),
    supabase
      .from("loans")
      .select("id, loan_no, principal_amount, status, start_date")
      .eq("member_id", id),
    supabase
      .from("loan_repayments")
      .select("id, amount, member_id")
      .eq("member_id", id),
  ]);

  const savings = savingsResult.data ?? [];
  const loans = loansResult.data ?? [];
  const repayments = repaymentsResult.data ?? [];

  const savingsBalance = savings.reduce(
    (total, s) => (s.type === "withdrawal" ? total - Number(s.amount) : total + Number(s.amount)),
    0,
  );
  const principalActive = loans
    .filter((l) => ["approved", "active", "defaulted"].includes(l.status))
    .reduce((t, l) => t + Number(l.principal_amount ?? 0), 0);
  const repaid = repayments.reduce((t, r) => t + Number(r.amount ?? 0), 0);
  const loanBalance = Math.max(principalActive - repaid, 0);

  return (
    <PrintDocument title="Member Statement of Account">
      <PrintMeta
        items={[
          { label: "Member No.", value: member.member_no },
          { label: "Member Name", value: member.full_name },
          { label: "Telephone", value: member.telephone ?? "—" },
          { label: "Email", value: member.email ?? "—" },
          { label: "Status", value: member.status },
          { label: "Statement Date", value: formatDate(new Date()) },
        ]}
      />

      <div className="print-keep mt-6 grid grid-cols-3 gap-4">
        <SummaryBox label="Savings Balance" value={formatCurrency(savingsBalance)} />
        <SummaryBox label="Loan Balance" value={formatCurrency(loanBalance)} />
        <SummaryBox label="Loan Eligibility" value={formatCurrency(savingsBalance * 2.5)} />
      </div>

      <section className="mt-8">
        <h3 className="mb-2 text-sm font-extrabold uppercase tracking-wide text-[#061528]">
          Savings Transactions
        </h3>
        <table className="w-full border-collapse text-xs">
          <thead>
            <tr className="border-b-2 border-slate-300 text-left">
              <th className="py-1.5">Transaction</th>
              <th className="py-1.5">Type</th>
              <th className="py-1.5">Date</th>
              <th className="py-1.5 text-right">Amount</th>
            </tr>
          </thead>
          <tbody>
            {savings.length === 0 ? (
              <tr><td colSpan={4} className="py-3 text-center text-slate-400">No savings transactions.</td></tr>
            ) : (
              savings.map((s) => (
                <tr key={s.id} className="border-b border-slate-100">
                  <td className="py-1.5">{s.transaction_no}</td>
                  <td className="py-1.5 capitalize">{s.type}</td>
                  <td className="py-1.5">{formatDate(s.transaction_date)}</td>
                  <td className="py-1.5 text-right font-semibold">
                    {s.type === "withdrawal" ? "-" : "+"}{formatCurrency(s.amount)}
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </section>

      <section className="mt-6">
        <h3 className="mb-2 text-sm font-extrabold uppercase tracking-wide text-[#061528]">
          Loans
        </h3>
        <table className="w-full border-collapse text-xs">
          <thead>
            <tr className="border-b-2 border-slate-300 text-left">
              <th className="py-1.5">Loan No.</th>
              <th className="py-1.5">Status</th>
              <th className="py-1.5">Start</th>
              <th className="py-1.5 text-right">Principal</th>
            </tr>
          </thead>
          <tbody>
            {loans.length === 0 ? (
              <tr><td colSpan={4} className="py-3 text-center text-slate-400">No loans.</td></tr>
            ) : (
              loans.map((l) => (
                <tr key={l.id} className="border-b border-slate-100">
                  <td className="py-1.5">{l.loan_no}</td>
                  <td className="py-1.5 capitalize">{l.status}</td>
                  <td className="py-1.5">{formatDate(l.start_date)}</td>
                  <td className="py-1.5 text-right font-semibold">{formatCurrency(l.principal_amount)}</td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </section>

      <PrintSignatures blocks={["Prepared By", "Authorised Officer", "Member Signature"]} />
    </PrintDocument>
  );
}

function SummaryBox({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-lg border border-slate-300 p-3 text-center">
      <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-500">{label}</p>
      <p className="mt-1 text-base font-extrabold text-[#061528]">{value}</p>
    </div>
  );
}
