import {
  ArrowDownLeft,
  ArrowUpRight,
  FileText,
  UserRound,
  WalletCards,
} from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import {
  PageHeader,
  StatCard as UIStatCard,
  DataCard,
  EmptyState,
  Badge,
  CompactTable,
  Th,
  Td,
  MobileCardList,
  MobileRow,
} from "@/components/ui/primitives";
import { formatCurrency, formatDate } from "@/lib/utils";
import { unwrapOne } from "@/lib/supabase/relations";

type MemberRecord = {
  id: string;
  member_no: string;
  full_name: string;
};

type SavingsTransaction = {
  id: string;
  transaction_no: string;
  type: "deposit" | "withdrawal" | "adjustment";
  amount: number;
  transaction_date: string;
  description: string | null;
  reference_no: string | null;
};

type LoanRow = {
  id: string;
  loan_no: string;
  principal_amount: number;
  start_date: string;
  status: string;
};

type RepaymentRow = {
  id: string;
  repayment_no: string;
  loan_id: string;
  amount: number;
  repayment_date: string;
  description: string | null;
  reference_no: string | null;
  loans: {
    loan_no: string;
  } | null;
};

type TransactionItem = {
  id: string;
  date: string;
  title: string;
  reference: string;
  description: string;
  amount: number;
  direction: "in" | "out";
  category: "Savings" | "Loan" | "Repayment";
};

async function getTransactionsData() {
  const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) return null;

  const { data: member, error: memberError } = await supabase
    .from("members")
    .select("id,member_no,full_name")
    .eq("profile_id", user.id)
    .maybeSingle();

  if (memberError) throw new Error(memberError.message);

  if (!member) {
    return {
      member: null,
      transactions: [],
      totalIn: 0,
      totalOut: 0,
      netMovement: 0,
    };
  }

  const [savingsResult, loansResult, repaymentsResult] = await Promise.all([
    supabase
      .from("savings_transactions")
      .select("id,transaction_no,type,amount,transaction_date,description,reference_no")
      .eq("member_id", member.id)
      .order("transaction_date", { ascending: false }),

    supabase
      .from("loans")
      .select("id,loan_no,principal_amount,start_date,status")
      .eq("member_id", member.id)
      .order("start_date", { ascending: false }),

    supabase
      .from("loan_repayments")
      .select(
        `
        id,
        repayment_no,
        loan_id,
        amount,
        repayment_date,
        description,
        reference_no,
        loans (
          loan_no
        )
      `,
      )
      .eq("member_id", member.id)
      .order("repayment_date", { ascending: false }),
  ]);

  if (savingsResult.error) throw new Error(savingsResult.error.message);
  if (loansResult.error) throw new Error(loansResult.error.message);
  if (repaymentsResult.error) throw new Error(repaymentsResult.error.message);

  const savings = (savingsResult.data ?? []) as SavingsTransaction[];
  const loans = (loansResult.data ?? []) as LoanRow[];
  const repayments: RepaymentRow[] = (repaymentsResult.data ?? []).map((repayment) => ({
    ...repayment,
    loans: unwrapOne(repayment.loans),
  }));

  const transactions: TransactionItem[] = [
    ...savings.map((item) => ({
      id: item.id,
      date: item.transaction_date,
      title:
        item.type === "withdrawal"
          ? "Savings Withdrawal"
          : item.type === "adjustment"
            ? "Savings Adjustment"
            : "Savings Deposit",
      reference: item.transaction_no,
      description: item.description ?? "Savings transaction",
      amount: Number(item.amount ?? 0),
      direction: item.type === "withdrawal" ? "out" as const : "in" as const,
      category: "Savings" as const,
    })),
    ...loans.map((item) => ({
      id: item.id,
      date: item.start_date,
      title: "Loan Disbursement",
      reference: item.loan_no,
      description: `Loan status: ${item.status}`,
      amount: Number(item.principal_amount ?? 0),
      direction: "out" as const,
      category: "Loan" as const,
    })),
    ...repayments.map((item) => ({
      id: item.id,
      date: item.repayment_date,
      title: "Loan Repayment",
      reference: item.repayment_no,
      description: item.description ?? `Repayment for ${item.loans?.loan_no ?? "loan"}`,
      amount: Number(item.amount ?? 0),
      direction: "in" as const,
      category: "Repayment" as const,
    })),
  ].sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());

  const totalIn = transactions.reduce(
    (total, item) => item.direction === "in" ? total + item.amount : total,
    0,
  );

  const totalOut = transactions.reduce(
    (total, item) => item.direction === "out" ? total + item.amount : total,
    0,
  );

  return {
    member: member as MemberRecord,
    transactions,
    totalIn,
    totalOut,
    netMovement: totalIn - totalOut,
  };
}

export default async function MyTransactionsPage() {
  const data = await getTransactionsData();

  if (!data?.member) {
    return (
      <div className="space-y-5">
        <PageHeader eyebrow="My Transactions" title="Account Not Linked" />
        <EmptyState icon={UserRound} title="Member record not linked" description="Please contact the office to link your login with your member record." />
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <PageHeader
        eyebrow="My Transactions"
        title="Transaction History"
        description="Your savings, loan and repayment movements in one secure statement."
      />

      <section className="grid gap-3 md:grid-cols-3">
        <UIStatCard label="Total In" value={formatCurrency(data.totalIn)} icon={ArrowDownLeft} tone="emerald" />
        <UIStatCard label="Total Out" value={formatCurrency(data.totalOut)} icon={ArrowUpRight} tone="rose" />
        <UIStatCard label="Net Movement" value={formatCurrency(data.netMovement)} icon={WalletCards} tone="navy" />
      </section>

      <DataCard title="All Transactions" subtitle={`${data.transactions.length} record(s)`} icon={WalletCards} bodyClassName="p-0">
        {data.transactions.length === 0 ? (
          <div className="p-5">
            <EmptyState icon={FileText} title="No transactions yet" />
          </div>
        ) : (
          <>
            <div className="hidden md:block">
              <CompactTable head={<><Th>Transaction</Th><Th>Category</Th><Th>Date</Th><Th align="right">Amount</Th></>}>
                {data.transactions.map((item) => (
                  <tr key={`${item.category}-${item.id}`} className="hover:bg-slate-50/60">
                    <Td>
                      <div className="font-bold text-[#061528]">{item.title}</div>
                      <div className="text-xs text-slate-400">{item.reference}</div>
                    </Td>
                    <Td><Badge tone={item.direction === "in" ? "emerald" : "rose"}>{item.category}</Badge></Td>
                    <Td className="text-xs text-slate-500">{formatDate(item.date)}</Td>
                    <Td align="right" className={`font-bold ${item.direction === "in" ? "text-emerald-600" : "text-rose-600"}`}>
                      {item.direction === "in" ? "+" : "-"}{formatCurrency(item.amount)}
                    </Td>
                  </tr>
                ))}
              </CompactTable>
            </div>
            <MobileCardList className="p-4">
              {data.transactions.map((item) => (
                <MobileRow
                  key={`${item.category}-${item.id}`}
                  title={item.title}
                  badge={<Badge tone={item.direction === "in" ? "emerald" : "rose"}>{item.direction === "in" ? "In" : "Out"}</Badge>}
                  rows={[
                    { label: "Category", value: item.category },
                    { label: "Date", value: formatDate(item.date) },
                    { label: "Amount", value: `${item.direction === "in" ? "+" : "-"}${formatCurrency(item.amount)}` },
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
