import {
  ArrowDownLeft,
  ArrowUpRight,
  PiggyBank,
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

async function getSavingsData() {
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
      totalDeposits: 0,
      totalWithdrawals: 0,
      balance: 0,
    };
  }

  const { data, error } = await supabase
    .from("savings_transactions")
    .select("id,transaction_no,type,amount,transaction_date,description,reference_no")
    .eq("member_id", member.id)
    .order("transaction_date", { ascending: false });

  if (error) throw new Error(error.message);

  const transactions = (data ?? []) as SavingsTransaction[];

  const totalDeposits = transactions.reduce((total, item) => {
    if (item.type === "deposit" || item.type === "adjustment") {
      return total + Number(item.amount ?? 0);
    }

    return total;
  }, 0);

  const totalWithdrawals = transactions.reduce((total, item) => {
    if (item.type === "withdrawal") {
      return total + Number(item.amount ?? 0);
    }

    return total;
  }, 0);

  return {
    member: member as MemberRecord,
    transactions,
    totalDeposits,
    totalWithdrawals,
    balance: totalDeposits - totalWithdrawals,
  };
}

export default async function MySavingsPage() {
  const data = await getSavingsData();

  if (!data?.member) {
    return (
      <div className="space-y-5">
        <PageHeader eyebrow="My Savings" title="Account Not Linked" />
        <EmptyState icon={UserRound} title="Member record not linked" description="Please contact the office to link your login with your member record." />
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <PageHeader
        eyebrow="My Savings"
        title="Savings Statement"
        description="View all your savings deposits, withdrawals and current balance."
      />

      <section className="grid gap-3 sm:grid-cols-3">
        <UIStatCard label="Total Deposits" value={formatCurrency(data.totalDeposits)} icon={ArrowDownLeft} tone="emerald" />
        <UIStatCard label="Total Withdrawals" value={formatCurrency(data.totalWithdrawals)} icon={ArrowUpRight} tone="rose" />
        <UIStatCard label="Savings Balance" value={formatCurrency(data.balance)} icon={WalletCards} tone="navy" />
      </section>

      <DataCard title="Transaction History" subtitle={`${data.transactions.length} record(s)`} icon={PiggyBank} bodyClassName="p-0">
        {data.transactions.length === 0 ? (
          <div className="p-5">
            <EmptyState icon={PiggyBank} title="No savings transactions yet" />
          </div>
        ) : (
          <>
            <div className="hidden md:block">
              <CompactTable
                head={<><Th>Type</Th><Th>Reference</Th><Th>Date</Th><Th align="right">Amount</Th></>}
              >
                {data.transactions.map((item) => {
                  const isWithdrawal = item.type === "withdrawal";
                  return (
                    <tr key={item.id} className="hover:bg-slate-50/60">
                      <Td><Badge tone={isWithdrawal ? "rose" : "emerald"}>{item.type.replace("_", " ")}</Badge></Td>
                      <Td className="text-xs text-slate-500">{item.transaction_no}</Td>
                      <Td className="text-xs text-slate-500">{formatDate(item.transaction_date)}</Td>
                      <Td align="right" className={`font-bold ${isWithdrawal ? "text-rose-600" : "text-emerald-600"}`}>
                        {isWithdrawal ? "-" : "+"}{formatCurrency(item.amount)}
                      </Td>
                    </tr>
                  );
                })}
              </CompactTable>
            </div>
            <MobileCardList className="p-4">
              {data.transactions.map((item) => {
                const isWithdrawal = item.type === "withdrawal";
                return (
                  <MobileRow
                    key={item.id}
                    title={item.type.replace("_", " ")}
                    badge={<Badge tone={isWithdrawal ? "rose" : "emerald"}>{isWithdrawal ? "Out" : "In"}</Badge>}
                    rows={[
                      { label: "Txn No.", value: item.transaction_no },
                      { label: "Date", value: formatDate(item.transaction_date) },
                      { label: "Amount", value: `${isWithdrawal ? "-" : "+"}${formatCurrency(item.amount)}` },
                    ]}
                  />
                );
              })}
            </MobileCardList>
          </>
        )}
      </DataCard>
    </div>
  );
}
