import {
  FileText,
  UserRound,
} from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { formatCurrency, formatDate } from "@/lib/utils";
import {
  PageHeader,
  StatCard as UIStatCard,
  DataCard,
  EmptyState,
  CompactTable,
  Th,
  Td,
  MobileCardList,
  MobileRow,
} from "@/components/ui/primitives";

type MemberRecord = {
  id: string;
  member_no: string;
  full_name: string;
  telephone: string | null;
  email: string | null;
  address: string | null;
  beneficiary_name: string | null;
  joined_at: string | null;
};

type StatementItem = {
  id: string;
  date: string | null;
  type: string;
  reference: string;
  description: string;
  debit: number;
  credit: number;
};

async function getStatementData() {
  const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) return null;

  const { data: member, error: memberError } = await supabase
    .from("members")
    .select("id,member_no,full_name,telephone,email,address,beneficiary_name,joined_at")
    .eq("profile_id", user.id)
    .maybeSingle();

  if (memberError) throw new Error(memberError.message);

  if (!member) {
    return {
      member: null,
      items: [],
      savingsBalance: 0,
      loanBalance: 0,
      eligibility: 0,
    };
  }

  const [savingsResult, loansResult, repaymentsResult] = await Promise.all([
    supabase
      .from("savings_transactions")
      .select("id,transaction_no,type,amount,transaction_date,description")
      .eq("member_id", member.id)
      .order("transaction_date", { ascending: false }),

    supabase
      .from("loans")
      .select("id,loan_no,principal_amount,repayment_months,start_date,status")
      .eq("member_id", member.id)
      .order("start_date", { ascending: false }),

    supabase
      .from("loan_repayments")
      .select("id,repayment_no,loan_id,amount,repayment_date,description")
      .eq("member_id", member.id)
      .order("repayment_date", { ascending: false }),
  ]);

  if (savingsResult.error) throw new Error(savingsResult.error.message);
  if (loansResult.error) throw new Error(loansResult.error.message);
  if (repaymentsResult.error) throw new Error(repaymentsResult.error.message);

  const savings = savingsResult.data ?? [];
  const loans = loansResult.data ?? [];
  const repayments = repaymentsResult.data ?? [];

  const savingsBalance = savings.reduce((total, item) => {
    const amount = Number(item.amount ?? 0);
    return item.type === "withdrawal" ? total - amount : total + amount;
  }, 0);

  const totalLoanPrincipal = loans
    .filter((loan) => ["approved", "active", "defaulted"].includes(loan.status))
    .reduce((total, loan) => total + Number(loan.principal_amount ?? 0), 0);

  const totalPaid = repayments.reduce(
    (total, repayment) => total + Number(repayment.amount ?? 0),
    0,
  );

  const items: StatementItem[] = [
    ...savings.map((item) => ({
      id: item.id,
      date: item.transaction_date,
      type:
        item.type === "withdrawal"
          ? "Savings Withdrawal"
          : item.type === "adjustment"
            ? "Savings Adjustment"
            : "Savings Deposit",
      reference: item.transaction_no,
      description: item.description ?? "Savings transaction",
      debit: item.type === "withdrawal" ? Number(item.amount) : 0,
      credit: item.type === "withdrawal" ? 0 : Number(item.amount),
    })),
    ...loans.map((loan) => ({
      id: loan.id,
      date: loan.start_date,
      type: "Loan Disbursement",
      reference: loan.loan_no,
      description: `${loan.repayment_months} months loan`,
      debit: Number(loan.principal_amount),
      credit: 0,
    })),
    ...repayments.map((repayment) => ({
      id: repayment.id,
      date: repayment.repayment_date,
      type: "Loan Repayment",
      reference: repayment.repayment_no,
      description: repayment.description ?? "Loan repayment",
      debit: 0,
      credit: Number(repayment.amount),
    })),
  ].sort((a, b) => new Date(b.date ?? 0).getTime() - new Date(a.date ?? 0).getTime());

  return {
    member: member as MemberRecord,
    items,
    savingsBalance,
    loanBalance: Math.max(totalLoanPrincipal - totalPaid, 0),
    eligibility: savingsBalance * 2.5,
  };
}

export default async function MyStatementsPage() {
  const data = await getStatementData();

  if (!data?.member) {
    return (
      <div className="space-y-5">
        <PageHeader eyebrow="My Statements" title="Account Not Linked" />
        <EmptyState icon={UserRound} title="Member record not linked" description="Please contact the office to link your login with your member record." />
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <PageHeader
        eyebrow="My Statements"
        title="Member Statement"
        description="Your official cooperative account summary and statement history."
      />

      <section className="grid gap-3 sm:grid-cols-3">
        <UIStatCard label="Savings Balance" value={formatCurrency(data.savingsBalance)} tone="emerald" />
        <UIStatCard label="Loan Balance" value={formatCurrency(data.loanBalance)} tone="rose" />
        <UIStatCard label="Loan Eligibility" value={formatCurrency(data.eligibility)} tone="sky" />
      </section>

      <DataCard
        title="Statement of Account"
        subtitle={`${data.member.full_name} • ${data.member.member_no} • Generated ${formatDate(new Date())}`}
        icon={FileText}
        bodyClassName="p-0"
      >
        {data.items.length === 0 ? (
          <div className="p-5">
            <EmptyState icon={FileText} title="No statement activity" />
          </div>
        ) : (
          <>
            <div className="hidden md:block">
              <CompactTable head={<><Th>Description</Th><Th>Date</Th><Th align="right">Debit</Th><Th align="right">Credit</Th></>}>
                {data.items.map((item) => (
                  <tr key={`${item.type}-${item.id}`} className="hover:bg-slate-50/60">
                    <Td>
                      <div className="font-semibold text-[#061528] capitalize">{item.type}</div>
                      <div className="text-xs text-slate-400">{item.reference}</div>
                    </Td>
                    <Td className="text-xs text-slate-500">{formatDate(item.date)}</Td>
                    <Td align="right" className="font-semibold text-rose-600">{item.debit ? formatCurrency(item.debit) : "—"}</Td>
                    <Td align="right" className="font-semibold text-emerald-600">{item.credit ? formatCurrency(item.credit) : "—"}</Td>
                  </tr>
                ))}
              </CompactTable>
            </div>
            <MobileCardList className="p-4">
              {data.items.map((item) => (
                <MobileRow
                  key={`${item.type}-${item.id}`}
                  title={item.type}
                  rows={[
                    { label: "Date", value: formatDate(item.date) },
                    { label: "Reference", value: item.reference ?? "—" },
                    { label: "Debit", value: item.debit ? formatCurrency(item.debit) : "—" },
                    { label: "Credit", value: item.credit ? formatCurrency(item.credit) : "—" },
                  ]}
                />
              ))}
            </MobileCardList>
          </>
        )}
      </DataCard>
    </div>
  );
}
