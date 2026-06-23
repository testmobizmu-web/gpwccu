import { createClient } from "@/lib/supabase/server";
import { formatCurrency, formatDate } from "@/lib/utils";
import { PrintDocument, PrintMeta, PrintSignatures } from "@/components/print/PrintLayout";

export default async function BalanceSheetPrintPage() {
  const supabase = await createClient();

  const [savingsResult, loansResult, repaymentsResult, cashResult] = await Promise.all([
    supabase.from("savings_transactions").select("type, amount"),
    supabase.from("loans").select("id, principal_amount, status"),
    supabase.from("loan_repayments").select("amount"),
    supabase.from("cashbook_entries").select("debit, credit"),
  ]);

  const savings = savingsResult.data ?? [];
  const loans = loansResult.data ?? [];
  const repayments = repaymentsResult.data ?? [];
  const cash = cashResult.data ?? [];

  const memberSavings = savings.reduce(
    (t, s) => (s.type === "withdrawal" ? t - Number(s.amount) : t + Number(s.amount)),
    0,
  );
  const principalActive = loans
    .filter((l) => ["approved", "active", "defaulted"].includes(l.status))
    .reduce((t, l) => t + Number(l.principal_amount ?? 0), 0);
  const repaid = repayments.reduce((t, r) => t + Number(r.amount ?? 0), 0);
  const loansReceivable = Math.max(principalActive - repaid, 0);
  const cashPosition =
    cash.reduce((t, c) => t + Number(c.debit ?? 0), 0) -
    cash.reduce((t, c) => t + Number(c.credit ?? 0), 0);

  const totalAssets = loansReceivable + cashPosition;
  const totalLiabilities = memberSavings;
  const reserves = totalAssets - totalLiabilities;

  return (
    <PrintDocument title="Simplified Balance Sheet">
      <PrintMeta
        items={[
          { label: "As At", value: formatDate(new Date()) },
          { label: "Currency", value: "Mauritius Rupees (Rs)" },
        ]}
      />

      <div className="mt-6 grid gap-6 sm:grid-cols-2">
        <section className="print-keep">
          <h3 className="mb-2 border-b-2 border-[#061528] pb-1 text-sm font-extrabold uppercase tracking-wide text-[#061528]">
            Assets
          </h3>
          <Row label="Loans Receivable" value={formatCurrency(loansReceivable)} />
          <Row label="Cash & Bank Position" value={formatCurrency(cashPosition)} />
          <Row label="Total Assets" value={formatCurrency(totalAssets)} strong />
        </section>

        <section className="print-keep">
          <h3 className="mb-2 border-b-2 border-[#061528] pb-1 text-sm font-extrabold uppercase tracking-wide text-[#061528]">
            Liabilities & Reserves
          </h3>
          <Row label="Member Savings" value={formatCurrency(totalLiabilities)} />
          <Row label="Reserves / Surplus" value={formatCurrency(reserves)} />
          <Row label="Total Liabilities & Reserves" value={formatCurrency(totalLiabilities + reserves)} strong />
        </section>
      </div>

      <p className="mt-6 text-[11px] italic text-slate-500">
        This is a simplified position statement derived from the savings, loan and cash book
        ledgers. It is intended for management review and is not a substitute for audited financial
        statements.
      </p>

      <PrintSignatures blocks={["Prepared By", "Treasurer", "Auditor"]} />
    </PrintDocument>
  );
}

function Row({ label, value, strong = false }: { label: string; value: string; strong?: boolean }) {
  return (
    <div
      className={`flex justify-between gap-4 border-b border-slate-200 py-1.5 text-sm ${
        strong ? "border-t-2 border-slate-400 font-extrabold text-[#061528]" : "text-slate-700"
      }`}
    >
      <span>{label}</span>
      <span className="tabular-nums">{value}</span>
    </div>
  );
}
