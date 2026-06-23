import { revalidatePath } from "next/cache";
import { AlertTriangle, BadgeDollarSign, Calculator, Plus, Search } from "lucide-react";
import {
  PageHeader,
  StatCard,
  DataCard,
  EmptyState,
  Field,
  inputClass,
  buttonClass,
  CompactTable,
  Th,
  Td,
  MobileCardList,
  MobileRow,
} from "@/components/ui/primitives";
import { createClient } from "@/lib/supabase/server";
import { formatCurrency, formatDate } from "@/lib/utils";
import { unwrapOne } from "@/lib/supabase/relations";

type LoanOption = {
  id: string;
  loan_no: string;
  member_id: string;
  principal_amount: number;
  status: string;
  members: {
    member_no: string;
    full_name: string;
  } | null;
};

type RepaymentTotal = {
  loan_id: string;
  amount: number;
};

type RepaymentRow = {
  id: string;
  repayment_no: string;
  loan_id: string;
  member_id: string;
  amount: number;
  repayment_date: string;
  description: string | null;
  reference_no: string | null;
  created_at: string;
  members: {
    member_no: string;
    full_name: string;
  } | null;
  loans: {
    loan_no: string;
  } | null;
};

function getText(formData: FormData, key: string) {
  const value = formData.get(key);
  return typeof value === "string" && value.trim() ? value.trim() : null;
}

function getNumber(formData: FormData, key: string) {
  const value = formData.get(key);
  const number = Number(value);
  return Number.isFinite(number) ? number : 0;
}

async function getLoanBalance(loanId: string) {
  const supabase = await createClient();

  const [{ data: loan, error: loanError }, { data: repayments, error: repaymentsError }] =
    await Promise.all([
      supabase.from("loans").select("principal_amount").eq("id", loanId).single(),
      supabase.from("loan_repayments").select("amount").eq("loan_id", loanId),
    ]);

  if (loanError) {
    throw new Error(loanError.message);
  }

  if (repaymentsError) {
    throw new Error(repaymentsError.message);
  }

  const totalPaid = (repayments ?? []).reduce(
    (total, row) => total + Number(row.amount ?? 0),
    0,
  );

  return Math.max(Number(loan.principal_amount ?? 0) - totalPaid, 0);
}

async function createLoanRepayment(formData: FormData) {
  "use server";

  const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    throw new Error("Unauthorised request.");
  }

  const loanId = getText(formData, "loan_id");
  const amount = getNumber(formData, "amount");

  if (!loanId) {
    throw new Error("Please select a loan.");
  }

  if (amount <= 0) {
    throw new Error("Repayment amount must be greater than zero.");
  }

  const { data: loan, error: loanError } = await supabase
    .from("loans")
    .select("id,member_id,principal_amount")
    .eq("id", loanId)
    .single();

  if (loanError) {
    throw new Error(loanError.message);
  }

  const currentBalance = await getLoanBalance(loanId);

  if (amount > currentBalance) {
    throw new Error(
      `Repayment denied. Outstanding loan balance is ${formatCurrency(currentBalance)}.`,
    );
  }

  const repaymentNo = `RPM-${Date.now()}`;
  const receiptNo = `RCT-${Date.now()}`;

  const { data: repayment, error } = await supabase
    .from("loan_repayments")
    .insert({
      repayment_no: repaymentNo,
      loan_id: loanId,
      member_id: loan.member_id,
      amount,
      repayment_date:
        getText(formData, "repayment_date") ?? new Date().toISOString().slice(0, 10),
      description: getText(formData, "description") ?? "Loan repayment",
      reference_no: getText(formData, "reference_no"),
      created_by: user.id,
    })
    .select("id")
    .single();

  if (error) {
    throw new Error(error.message);
  }

  await supabase.from("receipts").insert({
    receipt_no: receiptNo,
    receipt_type: "loan_repayment",
    member_id: loan.member_id,
    loan_repayment_id: repayment.id,
    loan_id: loanId,
    amount,
    issued_by: user.id,
    notes: "Auto-generated loan repayment receipt",
  });

  const remainingBalance = currentBalance - amount;

  if (remainingBalance <= 0.009) {
    await supabase.from("loans").update({ status: "completed" }).eq("id", loanId);
  }

  revalidatePath("/admin/repayments");
  revalidatePath("/admin/loans");
  revalidatePath("/admin/dashboard");
  revalidatePath("/admin/members");
}

async function getRepaymentsData(searchParams: { q?: string }) {
  const supabase = await createClient();

  const [loansResult, repaymentTotalsResult, repaymentsResult] = await Promise.all([
    supabase
      .from("loans")
      .select(
        `
        id,
        loan_no,
        member_id,
        principal_amount,
        status,
        members (
          member_no,
          full_name
        )
      `,
      )
      .in("status", ["approved", "active", "defaulted"])
      .order("created_at", { ascending: false }),

    supabase.from("loan_repayments").select("loan_id,amount"),

    supabase
      .from("loan_repayments")
      .select(
        `
        id,
        repayment_no,
        loan_id,
        member_id,
        amount,
        repayment_date,
        description,
        reference_no,
        created_at,
        members (
          member_no,
          full_name
        ),
        loans (
          loan_no
        )
      `,
      )
      .order("created_at", { ascending: false })
      .limit(100),
  ]);

  const repaymentTotals = (repaymentTotalsResult.data ?? []) as RepaymentTotal[];
  const repaymentsByLoan = new Map<string, number>();

  for (const row of repaymentTotals) {
    const current = repaymentsByLoan.get(row.loan_id) ?? 0;
    repaymentsByLoan.set(row.loan_id, current + Number(row.amount ?? 0));
  }

  const loans = (loansResult.data ?? [])
    .map((loan): LoanOption => ({
      ...loan,
      members: unwrapOne(loan.members),
    }))
    .map((loan) => {
      const paidAmount = repaymentsByLoan.get(loan.id) ?? 0;
      const balance = Math.max(Number(loan.principal_amount ?? 0) - paidAmount, 0);

      return {
        ...loan,
        paidAmount,
        balance,
      };
    })
    .filter((loan) => loan.balance > 0);

  let repayments: RepaymentRow[] = (repaymentsResult.data ?? []).map((repayment) => ({
    ...repayment,
    members: unwrapOne(repayment.members),
    loans: unwrapOne(repayment.loans),
  }));

  if (searchParams.q) {
    const q = searchParams.q.toLowerCase();

    repayments = repayments.filter((repayment) => {
      return (
        repayment.repayment_no.toLowerCase().includes(q) ||
        repayment.loans?.loan_no.toLowerCase().includes(q) ||
        repayment.members?.full_name.toLowerCase().includes(q) ||
        repayment.members?.member_no.toLowerCase().includes(q)
      );
    });
  }

  const totalRepaid = repayments.reduce(
    (total, repayment) => total + Number(repayment.amount ?? 0),
    0,
  );

  const outstandingBalance = loans.reduce((total, loan) => total + loan.balance, 0);

  return {
    loans,
    repayments,
    totalRepaid,
    outstandingBalance,
  };
}

export default async function RepaymentsPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string }>;
}) {
  const resolvedSearchParams = await searchParams;
  const data = await getRepaymentsData(resolvedSearchParams);

  return (
    <div className="space-y-5">
      <PageHeader
        eyebrow="Loan Repayments"
        title="Repayment Management"
        description="Record member repayments, issue receipts and auto-close loans when fully paid."
      />

      <section className="grid gap-3 sm:grid-cols-2">
        <StatCard label="Total Repaid" value={formatCurrency(data.totalRepaid)} icon={BadgeDollarSign} tone="emerald" />
        <StatCard label="Outstanding Balance" value={formatCurrency(data.outstandingBalance)} icon={Calculator} tone="amber" />
      </section>

      <section className="grid gap-4 xl:grid-cols-[0.85fr_1.15fr]">
        <DataCard title="Record Repayment" subtitle="Blocks payments above the outstanding balance" icon={Plus}>
          <div className="mb-3 flex gap-2 rounded-xl border border-amber-100 bg-amber-50 p-3">
            <AlertTriangle className="h-4 w-4 shrink-0 text-amber-600" />
            <p className="text-xs font-medium text-amber-800">
              The system blocks repayments higher than the outstanding loan balance.
            </p>
          </div>
          <form action={createLoanRepayment} className="space-y-3">
            <Field label="Active Loan" required>
              <select name="loan_id" required className={inputClass}>
                <option value="">Choose loan</option>
                {data.loans.map((loan) => (
                  <option key={loan.id} value={loan.id}>
                    {loan.loan_no} — {loan.members?.full_name ?? "Member"} — Balance: {formatCurrency(loan.balance)}
                  </option>
                ))}
              </select>
            </Field>
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="Amount" required>
                <input name="amount" type="number" step="0.01" min="0.01" required placeholder="0.00" className={inputClass} />
              </Field>
              <Field label="Date">
                <input name="repayment_date" type="date" defaultValue={new Date().toISOString().slice(0, 10)} className={inputClass} />
              </Field>
            </div>
            <Field label="Reference No.">
              <input name="reference_no" placeholder="Cash / Bank ref / Receipt ref" className={inputClass} />
            </Field>
            <Field label="Description">
              <textarea name="description" rows={2} placeholder="Loan repayment details" className={inputClass} />
            </Field>
            <div className="flex justify-end">
              <button type="submit" className={buttonClass("primary", "md")}>
                <Plus className="h-4 w-4" />
                Save Repayment
              </button>
            </div>
          </form>
        </DataCard>

        <DataCard
          title="Repayment History"
          subtitle={`${data.repayments.length} record(s)`}
          icon={BadgeDollarSign}
          action={
            <form className="flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5">
              <Search className="h-3.5 w-3.5 text-slate-400" />
              <input
                name="q"
                defaultValue={resolvedSearchParams.q ?? ""}
                placeholder="Search..."
                className="w-32 bg-transparent text-xs font-medium outline-none placeholder:text-slate-400 sm:w-40"
              />
            </form>
          }
          bodyClassName="p-0"
        >
          {data.repayments.length === 0 ? (
            <div className="p-5">
              <EmptyState icon={BadgeDollarSign} title="No repayments yet" description="Record the first repayment using the form." />
            </div>
          ) : (
            <>
              <div className="hidden md:block">
                <CompactTable
                  head={
                    <>
                      <Th>Member / Loan</Th>
                      <Th>Reference</Th>
                      <Th>Date</Th>
                      <Th align="right">Amount</Th>
                    </>
                  }
                >
                  {data.repayments.map((r) => (
                    <tr key={r.id} className="hover:bg-slate-50/60">
                      <Td>
                        <div className="font-bold text-[#061528]">{r.members?.full_name ?? "Member"}</div>
                        <div className="text-xs text-sky-700">{r.loans?.loan_no ?? "Loan"} • {r.repayment_no}</div>
                      </Td>
                      <Td className="text-xs text-slate-500">{r.reference_no ?? "—"}</Td>
                      <Td className="text-xs text-slate-500">{formatDate(r.repayment_date)}</Td>
                      <Td align="right" className="font-bold text-emerald-600">{formatCurrency(r.amount)}</Td>
                    </tr>
                  ))}
                </CompactTable>
              </div>
              <MobileCardList className="p-4">
                {data.repayments.map((r) => (
                  <MobileRow
                    key={r.id}
                    title={r.members?.full_name ?? "Member"}
                    rows={[
                      { label: "Loan No.", value: r.loans?.loan_no ?? "—" },
                      { label: "Repayment No.", value: r.repayment_no },
                      { label: "Date", value: formatDate(r.repayment_date) },
                      { label: "Amount", value: formatCurrency(r.amount) },
                    ]}
                  />
                ))}
              </MobileCardList>
            </>
          )}
        </DataCard>
      </section>
    </div>
  );
}
