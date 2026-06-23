import { revalidatePath } from "next/cache";
import { addMonths, format } from "date-fns";
import { createClient } from "@/lib/supabase/server";
import { formatCurrency } from "@/lib/utils";
import { unwrapOne } from "@/lib/supabase/relations";
import {
  AlertTriangle,
  BadgeDollarSign,
  Calculator,
  ClipboardCheck,
  Landmark,
  Plus,
  Search,
} from "lucide-react";
import {
  PageHeader,
  StatCard,
  DataCard,
  EmptyState,
  StatusBadge,
  Field,
  inputClass,
  buttonClass,
  CompactTable,
  Th,
  Td,
  MobileCardList,
  MobileRow,
} from "@/components/ui/primitives";

type MemberOption = {
  id: string;
  member_no: string;
  full_name: string;
};

type SavingsRow = {
  member_id: string;
  type: "deposit" | "withdrawal" | "adjustment";
  amount: number;
};

type LoanRow = {
  id: string;
  loan_no: string;
  principal_amount: number;
  interest_rate: number;
  repayment_months: number;
  start_date: string | null;
  expected_end_date: string | null;
  status: string;
  notes: string | null;
  created_at: string;
  members: {
    member_no: string;
    full_name: string;
  } | null;
};

type RepaymentRow = {
  loan_id: string;
  amount: number;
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

async function getMemberSavingsBalance(memberId: string) {
  const supabase = await createClient();

  const { data, error } = await supabase
    .from("savings_transactions")
    .select("type,amount")
    .eq("member_id", memberId);

  if (error) {
    throw new Error(error.message);
  }

  return (data ?? []).reduce((total, row) => {
    const amount = Number(row.amount ?? 0);

    if (row.type === "withdrawal") {
      return total - amount;
    }

    return total + amount;
  }, 0);
}

async function createLoan(formData: FormData) {
  "use server";

  const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    throw new Error("Unauthorised request.");
  }

  const memberId = getText(formData, "member_id");
  const principalAmount = getNumber(formData, "principal_amount");
  const interestRate = getNumber(formData, "interest_rate");
  const repaymentMonths = Math.trunc(getNumber(formData, "repayment_months"));
  const startDate = getText(formData, "start_date") ?? new Date().toISOString().slice(0, 10);

  if (!memberId) {
    throw new Error("Please select a member.");
  }

  if (principalAmount <= 0) {
    throw new Error("Loan amount must be greater than zero.");
  }

  if (repaymentMonths <= 0) {
    throw new Error("Repayment period must be at least 1 month.");
  }

  const savingsBalance = await getMemberSavingsBalance(memberId);
  const eligibleAmount = savingsBalance * 2.5;

  if (principalAmount > eligibleAmount) {
    throw new Error(
      `Loan denied. Maximum eligible loan is ${formatCurrency(eligibleAmount)} based on savings of ${formatCurrency(savingsBalance)}.`,
    );
  }

  const loanNo = `LOAN-${Date.now()}`;
  const receiptNo = `RCT-${Date.now()}`;
  const expectedEndDate = format(addMonths(new Date(startDate), repaymentMonths), "yyyy-MM-dd");

  const { data: loan, error } = await supabase
    .from("loans")
    .insert({
      loan_no: loanNo,
      member_id: memberId,
      principal_amount: principalAmount,
      interest_rate: interestRate,
      repayment_months: repaymentMonths,
      start_date: startDate,
      expected_end_date: expectedEndDate,
      status: "active",
      notes: getText(formData, "notes"),
      approved_by: user.id,
      created_by: user.id,
    })
    .select("id")
    .single();

  if (error) {
    throw new Error(error.message);
  }

  const monthlyAmount = Number((principalAmount / repaymentMonths).toFixed(2));
  const scheduleRows = Array.from({ length: repaymentMonths }).map((_, index) => ({
    loan_id: loan.id,
    installment_no: index + 1,
    due_date: format(addMonths(new Date(startDate), index + 1), "yyyy-MM-dd"),
    expected_amount:
      index + 1 === repaymentMonths
        ? Number((principalAmount - monthlyAmount * (repaymentMonths - 1)).toFixed(2))
        : monthlyAmount,
  }));

  await supabase.from("loan_payment_schedules").insert(scheduleRows);

  await supabase.from("receipts").insert({
    receipt_no: receiptNo,
    receipt_type: "loan_disbursement",
    member_id: memberId,
    loan_id: loan.id,
    amount: principalAmount,
    issued_by: user.id,
    notes: "Auto-generated loan disbursement receipt",
  });

  revalidatePath("/admin/loans");
  revalidatePath("/admin/dashboard");
  revalidatePath("/admin/members");
}

async function getLoansData(searchParams: { q?: string }) {
  const supabase = await createClient();

  const [membersResult, savingsResult, loansResult, repaymentsResult] = await Promise.all([
    supabase
      .from("members")
      .select("id,member_no,full_name")
      .eq("status", "active")
      .order("full_name", { ascending: true }),

    supabase.from("savings_transactions").select("member_id,type,amount"),

    supabase
      .from("loans")
      .select(
        `
        id,
        loan_no,
        principal_amount,
        interest_rate,
        repayment_months,
        start_date,
        expected_end_date,
        status,
        notes,
        created_at,
        members (
          member_no,
          full_name
        )
      `,
      )
      .order("created_at", { ascending: false })
      .limit(100),

    supabase.from("loan_repayments").select("loan_id,amount"),
  ]);

  const savingsRows = (savingsResult.data ?? []) as SavingsRow[];
  const loans: LoanRow[] = (loansResult.data ?? []).map((loan) => ({
    ...loan,
    members: unwrapOne(loan.members),
  }));
  const repaymentRows = (repaymentsResult.data ?? []) as RepaymentRow[];

  const savingsByMember = new Map<string, number>();
  const repaymentsByLoan = new Map<string, number>();

  for (const row of savingsRows) {
    const current = savingsByMember.get(row.member_id) ?? 0;
    const amount = Number(row.amount ?? 0);

    savingsByMember.set(
      row.member_id,
      row.type === "withdrawal" ? current - amount : current + amount,
    );
  }

  for (const row of repaymentRows) {
    const current = repaymentsByLoan.get(row.loan_id) ?? 0;
    repaymentsByLoan.set(row.loan_id, current + Number(row.amount ?? 0));
  }

  const memberOptions = ((membersResult.data ?? []) as MemberOption[]).map((member) => {
    const savingsBalance = savingsByMember.get(member.id) ?? 0;

    return {
      ...member,
      savingsBalance,
      eligibleAmount: savingsBalance * 2.5,
    };
  });

  let enrichedLoans = loans.map((loan) => {
    const paidAmount = repaymentsByLoan.get(loan.id) ?? 0;
    const balance = Math.max(Number(loan.principal_amount ?? 0) - paidAmount, 0);

    return {
      ...loan,
      paidAmount,
      balance,
    };
  });

  if (searchParams.q) {
    const q = searchParams.q.toLowerCase();

    enrichedLoans = enrichedLoans.filter((loan) => {
      return (
        loan.loan_no.toLowerCase().includes(q) ||
        loan.members?.full_name.toLowerCase().includes(q) ||
        loan.members?.member_no.toLowerCase().includes(q)
      );
    });
  }

  const activeLoans = enrichedLoans.filter((loan) =>
    ["approved", "active", "defaulted"].includes(loan.status),
  );

  const totalPrincipal = enrichedLoans.reduce(
    (total, loan) => total + Number(loan.principal_amount ?? 0),
    0,
  );

  const totalPaid = enrichedLoans.reduce((total, loan) => total + loan.paidAmount, 0);
  const totalBalance = enrichedLoans.reduce((total, loan) => total + loan.balance, 0);

  return {
    members: memberOptions,
    loans: enrichedLoans,
    activeLoansCount: activeLoans.length,
    totalPrincipal,
    totalPaid,
    totalBalance,
  };
}

export default async function LoansPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string }>;
}) {
  const resolvedSearchParams = await searchParams;
  const data = await getLoansData(resolvedSearchParams);

  return (
    <div className="space-y-5">
      <PageHeader
        eyebrow="Loan Management"
        title="Member Loans"
        description="Create loans with automatic eligibility validation, schedules and balance tracking."
      />

      <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Active Loans" value={data.activeLoansCount.toString()} icon={Landmark} tone="navy" />
        <StatCard label="Total Principal" value={formatCurrency(data.totalPrincipal)} icon={BadgeDollarSign} tone="sky" />
        <StatCard label="Total Repaid" value={formatCurrency(data.totalPaid)} icon={ClipboardCheck} tone="emerald" />
        <StatCard label="Loan Balance" value={formatCurrency(data.totalBalance)} icon={Calculator} tone="amber" />
      </section>

      <section className="grid gap-4 xl:grid-cols-[0.85fr_1.15fr]">
        <DataCard title="Create Member Loan" subtitle="Blocks loans above 2.5× member savings" icon={Plus}>
          <div className="mb-3 flex gap-2 rounded-xl border border-sky-100 bg-sky-50 p-3">
            <AlertTriangle className="h-4 w-4 shrink-0 text-sky-600" />
            <p className="text-xs font-medium text-sky-900">
              The system automatically blocks loans higher than 2.5× the member&rsquo;s savings balance.
            </p>
          </div>
          <form action={createLoan} className="space-y-3">
            <Field label="Member" required>
              <select name="member_id" required className={inputClass}>
                <option value="">Choose member</option>
                {data.members.map((member) => (
                  <option key={member.id} value={member.id}>
                    {member.member_no} — {member.full_name} — Eligible: {formatCurrency(member.eligibleAmount)}
                  </option>
                ))}
              </select>
            </Field>
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="Loan Amount" required>
                <input name="principal_amount" type="number" step="0.01" min="0.01" required placeholder="0.00" className={inputClass} />
              </Field>
              <Field label="Repayment Months" required>
                <input name="repayment_months" type="number" min="1" required placeholder="12" className={inputClass} />
              </Field>
              <Field label="Interest Rate %">
                <input name="interest_rate" type="number" step="0.01" min="0" defaultValue="0" className={inputClass} />
              </Field>
              <Field label="Start Date">
                <input name="start_date" type="date" defaultValue={new Date().toISOString().slice(0, 10)} className={inputClass} />
              </Field>
            </div>
            <Field label="Notes">
              <textarea name="notes" rows={2} placeholder="Loan approval notes" className={inputClass} />
            </Field>
            <div className="flex justify-end">
              <button type="submit" className={buttonClass("primary", "md")}>
                <Plus className="h-4 w-4" />
                Create Loan
              </button>
            </div>
          </form>
        </DataCard>

        <DataCard
          title="Loan Records"
          subtitle={`${data.loans.length} record(s)`}
          icon={Landmark}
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
          {data.loans.length === 0 ? (
            <div className="p-5">
              <EmptyState icon={Landmark} title="No loans yet" description="Create the first member loan using the form." />
            </div>
          ) : (
            <>
              <div className="hidden md:block">
                <CompactTable
                  head={
                    <>
                      <Th>Loan / Member</Th>
                      <Th>Status</Th>
                      <Th align="right">Principal</Th>
                      <Th align="right">Repaid</Th>
                      <Th align="right">Balance</Th>
                    </>
                  }
                >
                  {data.loans.map((loan) => (
                    <tr key={loan.id} className="hover:bg-slate-50/60">
                      <Td>
                        <div className="font-bold text-[#061528]">{loan.members?.full_name ?? "Member"}</div>
                        <div className="text-xs text-sky-700">{loan.members?.member_no ?? "—"} • {loan.loan_no}</div>
                      </Td>
                      <Td><StatusBadge status={loan.status} /></Td>
                      <Td align="right" className="font-semibold text-[#061528]">{formatCurrency(loan.principal_amount)}</Td>
                      <Td align="right" className="text-emerald-600">{formatCurrency(loan.paidAmount)}</Td>
                      <Td align="right" className="font-bold text-amber-600">{formatCurrency(loan.balance)}</Td>
                    </tr>
                  ))}
                </CompactTable>
              </div>
              <MobileCardList className="p-4">
                {data.loans.map((loan) => (
                  <MobileRow
                    key={loan.id}
                    title={loan.members?.full_name ?? "Member"}
                    badge={<StatusBadge status={loan.status} />}
                    rows={[
                      { label: "Loan No.", value: loan.loan_no },
                      { label: "Member", value: loan.members?.member_no ?? "—" },
                      { label: "Principal", value: formatCurrency(loan.principal_amount) },
                      { label: "Repaid", value: formatCurrency(loan.paidAmount) },
                      { label: "Balance", value: formatCurrency(loan.balance) },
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
