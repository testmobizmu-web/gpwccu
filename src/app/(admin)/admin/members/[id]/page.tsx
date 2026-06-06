import { revalidatePath } from "next/cache";
import Link from "next/link";
import {
  ArrowLeft,
  BadgeDollarSign,
  CalendarDays,
  Landmark,
  Mail,
  MapPin,
  Phone,
  PiggyBank,
  ReceiptText,
  Save,
  ShieldCheck,
  UserRound,
  Users,
} from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { formatCurrency, formatDate } from "@/lib/utils";

type MemberStatus = "active" | "inactive" | "suspended" | "closed";

type MemberRecord = {
  id: string;
  member_no: string;
  full_name: string;
  national_id: string | null;
  address: string | null;
  telephone: string | null;
  email: string | null;
  beneficiary_name: string | null;
  beneficiary_relationship: string | null;
  beneficiary_phone: string | null;
  beneficiary_address: string | null;
  status: MemberStatus;
  joined_at: string | null;
  notes: string | null;
  created_at: string;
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
  interest_rate: number;
  repayment_months: number;
  start_date: string;
  expected_end_date: string | null;
  status: string;
  notes: string | null;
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

type ReceiptRow = {
  id: string;
  receipt_no: string;
  receipt_type: string;
  amount: number;
  issued_date: string;
  notes: string | null;
};

function getText(formData: FormData, key: string) {
  const value = formData.get(key);
  return typeof value === "string" && value.trim() ? value.trim() : null;
}

async function updateMember(formData: FormData) {
  "use server";

  const supabase = await createClient();

  const memberId = getText(formData, "member_id");
  const fullName = getText(formData, "full_name");

  if (!memberId) {
    throw new Error("Member ID missing.");
  }

  if (!fullName) {
    throw new Error("Full name is required.");
  }

  const {
    data: { user },
  } = await supabase.auth.getUser();

  const { error } = await supabase
    .from("members")
    .update({
      full_name: fullName,
      national_id: getText(formData, "national_id"),
      address: getText(formData, "address"),
      telephone: getText(formData, "telephone"),
      email: getText(formData, "email"),
      beneficiary_name: getText(formData, "beneficiary_name"),
      beneficiary_relationship: getText(formData, "beneficiary_relationship"),
      beneficiary_phone: getText(formData, "beneficiary_phone"),
      beneficiary_address: getText(formData, "beneficiary_address"),
      notes: getText(formData, "notes"),
      updated_by: user?.id ?? null,
    })
    .eq("id", memberId);

  if (error) {
    throw new Error(error.message);
  }

  revalidatePath(`/admin/members/${memberId}`);
  revalidatePath("/admin/members");
  revalidatePath("/admin/dashboard");
}

async function updateMemberStatus(formData: FormData) {
  "use server";

  const supabase = await createClient();

  const memberId = getText(formData, "member_id");
  const status = getText(formData, "status") as MemberStatus | null;

  if (!memberId) {
    throw new Error("Member ID missing.");
  }

  if (!status || !["active", "inactive", "suspended", "closed"].includes(status)) {
    throw new Error("Invalid member status.");
  }

  const {
    data: { user },
  } = await supabase.auth.getUser();

  const { error } = await supabase
    .from("members")
    .update({
      status,
      updated_by: user?.id ?? null,
    })
    .eq("id", memberId);

  if (error) {
    throw new Error(error.message);
  }

  revalidatePath(`/admin/members/${memberId}`);
  revalidatePath("/admin/members");
  revalidatePath("/admin/dashboard");
}

async function reverseSavingsTransaction(formData: FormData) {
  "use server";

  const supabase = await createClient();

  const memberId = getText(formData, "member_id");
  const transactionId = getText(formData, "transaction_id");

  if (!memberId || !transactionId) {
    throw new Error("Missing transaction details.");
  }

  const {
    data: { user },
  } = await supabase.auth.getUser();

  const { data: original, error: originalError } = await supabase
    .from("savings_transactions")
    .select("type,amount,transaction_no")
    .eq("id", transactionId)
    .single();

  if (originalError) {
    throw new Error(originalError.message);
  }

  const reverseType = original.type === "withdrawal" ? "deposit" : "withdrawal";

  const { error } = await supabase.from("savings_transactions").insert({
    member_id: memberId,
    transaction_no: `REV-${Date.now()}`,
    type: reverseType,
    amount: original.amount,
    transaction_date: new Date().toISOString().slice(0, 10),
    description: `Reversal of ${original.transaction_no}`,
    reference_no: original.transaction_no,
    created_by: user?.id ?? null,
  });

  if (error) {
    throw new Error(error.message);
  }

  revalidatePath(`/admin/members/${memberId}`);
  revalidatePath("/admin/members");
  revalidatePath("/admin/savings");
  revalidatePath("/admin/withdrawals");
  revalidatePath("/admin/dashboard");
}

async function updateLoanStatus(formData: FormData) {
  "use server";

  const supabase = await createClient();

  const memberId = getText(formData, "member_id");
  const loanId = getText(formData, "loan_id");
  const status = getText(formData, "status");

  if (!memberId || !loanId || !status) {
    throw new Error("Missing loan status details.");
  }

  if (
    ![
      "pending",
      "approved",
      "active",
      "completed",
      "rejected",
      "cancelled",
      "defaulted",
    ].includes(status)
  ) {
    throw new Error("Invalid loan status.");
  }

  const { error } = await supabase
    .from("loans")
    .update({ status })
    .eq("id", loanId);

  if (error) {
    throw new Error(error.message);
  }

  revalidatePath(`/admin/members/${memberId}`);
  revalidatePath("/admin/loans");
  revalidatePath("/admin/dashboard");
}

async function getMemberDetailData(memberId: string) {
  const supabase = await createClient();

  const [
    memberResult,
    savingsResult,
    loansResult,
    repaymentsResult,
    receiptsResult,
  ] = await Promise.all([
    supabase
      .from("members")
      .select(
        `
        id,
        member_no,
        full_name,
        national_id,
        address,
        telephone,
        email,
        beneficiary_name,
        beneficiary_relationship,
        beneficiary_phone,
        beneficiary_address,
        status,
        joined_at,
        notes,
        created_at
      `,
      )
      .eq("id", memberId)
      .single(),

    supabase
      .from("savings_transactions")
      .select("id,transaction_no,type,amount,transaction_date,description,reference_no")
      .eq("member_id", memberId)
      .order("transaction_date", { ascending: false })
      .order("created_at", { ascending: false }),

    supabase
      .from("loans")
      .select(
        "id,loan_no,principal_amount,interest_rate,repayment_months,start_date,expected_end_date,status,notes",
      )
      .eq("member_id", memberId)
      .order("created_at", { ascending: false }),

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
      .eq("member_id", memberId)
      .order("repayment_date", { ascending: false })
      .order("created_at", { ascending: false }),

    supabase
      .from("receipts")
      .select("id,receipt_no,receipt_type,amount,issued_date,notes")
      .eq("member_id", memberId)
      .order("created_at", { ascending: false }),
  ]);

  if (memberResult.error) throw new Error(memberResult.error.message);
  if (savingsResult.error) throw new Error(savingsResult.error.message);
  if (loansResult.error) throw new Error(loansResult.error.message);
  if (repaymentsResult.error) throw new Error(repaymentsResult.error.message);
  if (receiptsResult.error) throw new Error(receiptsResult.error.message);

  const member = memberResult.data as MemberRecord;
  const savings = (savingsResult.data ?? []) as SavingsTransaction[];
  const loans = (loansResult.data ?? []) as LoanRow[];
  type RawRepaymentRow = Omit<RepaymentRow, "loans"> & {
  loans:
    | {
        loan_no: string;
      }
    | {
        loan_no: string;
      }[]
    | null;
};

const repayments = ((repaymentsResult.data ?? []) as unknown as RawRepaymentRow[]).map(
  (repayment) => ({
    ...repayment,
    loans: Array.isArray(repayment.loans)
      ? repayment.loans[0] ?? null
      : repayment.loans,
  }),
);
  const receipts = (receiptsResult.data ?? []) as ReceiptRow[];

  const savingsBalance = savings.reduce((total, item) => {
    const amount = Number(item.amount ?? 0);
    return item.type === "withdrawal" ? total - amount : total + amount;
  }, 0);

  const activeLoans = loans.filter((loan) =>
    ["approved", "active", "defaulted"].includes(loan.status),
  );

  const totalLoanPrincipal = activeLoans.reduce(
    (total, loan) => total + Number(loan.principal_amount ?? 0),
    0,
  );

  const totalLoanPaid = repayments.reduce(
    (total, repayment) => total + Number(repayment.amount ?? 0),
    0,
  );

  const loanBalance = Math.max(totalLoanPrincipal - totalLoanPaid, 0);

  const statementItems = [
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
  ].sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());

  return {
    member,
    savings,
    loans,
    repayments,
    receipts,
    savingsBalance,
    eligibleLoanAmount: savingsBalance * 2.5,
    totalLoanPrincipal,
    totalLoanPaid,
    loanBalance,
    statementItems,
  };
}

function DetailCard({
  label,
  value,
  icon: Icon,
}: {
  label: string;
  value: string | null | undefined;
  icon: typeof UserRound;
}) {
  return (
    <div className="rounded-3xl border border-slate-100 bg-slate-50 p-5">
      <div className="flex items-start gap-4">
        <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-white ring-1 ring-slate-200">
          <Icon className="h-5 w-5 text-sky-600" />
        </div>
        <div>
          <p className="text-sm font-bold text-slate-500">{label}</p>
          <p className="mt-1 font-black leading-6 text-[#061528]">
            {value || "Not provided"}
          </p>
        </div>
      </div>
    </div>
  );
}

function StatusBadge({ status }: { status: string }) {
  const style =
    status === "active" || status === "approved" || status === "deposit"
      ? "bg-emerald-50 text-emerald-700 ring-emerald-200"
      : status === "suspended" || status === "defaulted" || status === "withdrawal"
        ? "bg-red-50 text-red-700 ring-red-200"
        : status === "completed" || status === "adjustment"
          ? "bg-sky-50 text-sky-700 ring-sky-200"
          : "bg-slate-50 text-slate-600 ring-slate-200";

  return (
    <span className={`rounded-full px-3 py-1 text-xs font-black capitalize ring-1 ${style}`}>
      {status.replace("_", " ")}
    </span>
  );
}

function LedgerSection({
  title,
  emptyText,
  children,
  count,
}: {
  title: string;
  emptyText: string;
  children: React.ReactNode;
  count: number;
}) {
  return (
    <div className="rounded-[2rem] border border-slate-200 bg-white p-5 shadow-[0_18px_50px_rgba(15,23,42,0.08)]">
      <div className="flex items-center justify-between gap-4">
        <div>
          <p className="text-sm font-bold uppercase tracking-[0.18em] text-sky-600">
            {title}
          </p>
          <p className="mt-2 text-sm font-semibold text-slate-500">
            {count} record{count === 1 ? "" : "s"}
          </p>
        </div>
      </div>

      <div className="mt-5 space-y-3">
        {count > 0 ? (
          children
        ) : (
          <p className="rounded-2xl bg-slate-50 p-4 text-sm font-semibold text-slate-500">
            {emptyText}
          </p>
        )}
      </div>
    </div>
  );
}

function PrintInstruction() {
  return (
    <div className="rounded-3xl border border-sky-200 bg-sky-50 p-5 print:hidden">
      <p className="text-sm font-black text-sky-950">Print Member Statement</p>
      <p className="mt-2 text-sm font-semibold leading-6 text-sky-900">
        Use your browser print command: <strong>CTRL + P</strong>. The page already includes
        print-friendly styling and hides edit controls during printing.
      </p>
    </div>
  );
}

export default async function AdminMemberDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const data = await getMemberDetailData(id);

  return (
    <div className="space-y-6">
      <div className="print:hidden">
        <Link
          href="/admin/members"
          className="inline-flex items-center gap-2 rounded-2xl border border-slate-200 bg-white px-4 py-3 text-sm font-black text-[#061528] shadow-sm"
        >
          <ArrowLeft className="h-4 w-4 text-sky-600" />
          Back to Members
        </Link>
      </div>

      <section className="overflow-hidden rounded-[2rem] bg-[#061528] shadow-[0_24px_80px_rgba(15,23,42,0.18)] print:rounded-none print:bg-white print:shadow-none">
        <div className="relative p-6 text-white sm:p-8 print:text-black">
          <div className="absolute inset-0 bg-[radial-gradient(circle_at_20%_20%,rgba(56,189,248,0.25),transparent_30%),linear-gradient(135deg,#061528_0%,#0b1f3a_52%,#123b63_100%)] print:hidden" />

          <div className="relative z-10 flex flex-col justify-between gap-6 lg:flex-row lg:items-end">
            <div>
              <div className="mb-5 inline-flex items-center gap-2 rounded-full border border-sky-300/20 bg-sky-300/10 px-4 py-2 text-sm font-bold text-sky-100 print:hidden">
                <UserRound className="h-4 w-4" />
                Member Ledger Detail
              </div>

              <p className="hidden text-xs font-black uppercase tracking-[0.2em] print:block">
                Government Printing Workersâ€™ Co-operative Credit Union
              </p>

              <h1 className="text-3xl font-black tracking-tight sm:text-4xl">
                {data.member.full_name}
              </h1>

              <p className="mt-3 text-sm font-bold text-sky-200 print:text-black">
                Member No: {data.member.member_no}
              </p>

              <p className="mt-4 max-w-2xl text-sm leading-7 text-slate-300 print:text-black">
                Full member ledger with savings, loans, repayments, receipts and statement.
              </p>
            </div>

            <div className="rounded-[1.5rem] border border-white/10 bg-white/10 p-5 backdrop-blur-xl print:hidden">
              <p className="text-sm font-bold text-sky-200">Status</p>
              <p className="mt-2 text-3xl font-black capitalize">{data.member.status}</p>
            </div>
          </div>
        </div>
      </section>

      <PrintInstruction />

      <section className="grid gap-5 sm:grid-cols-2 xl:grid-cols-4 print:grid-cols-4">
        <div className="rounded-[1.7rem] border border-slate-200 bg-white p-5 shadow-[0_18px_50px_rgba(15,23,42,0.08)] print:shadow-none">
          <PiggyBank className="h-8 w-8 text-sky-600" />
          <p className="mt-4 text-sm font-bold text-slate-500">Savings Balance</p>
          <p className="mt-2 text-2xl font-black text-[#061528]">
            {formatCurrency(data.savingsBalance)}
          </p>
        </div>

        <div className="rounded-[1.7rem] border border-slate-200 bg-white p-5 shadow-[0_18px_50px_rgba(15,23,42,0.08)] print:shadow-none">
          <BadgeDollarSign className="h-8 w-8 text-sky-600" />
          <p className="mt-4 text-sm font-bold text-slate-500">Loan Eligibility</p>
          <p className="mt-2 text-2xl font-black text-[#061528]">
            {formatCurrency(data.eligibleLoanAmount)}
          </p>
        </div>

        <div className="rounded-[1.7rem] border border-slate-200 bg-white p-5 shadow-[0_18px_50px_rgba(15,23,42,0.08)] print:shadow-none">
          <Landmark className="h-8 w-8 text-sky-600" />
          <p className="mt-4 text-sm font-bold text-slate-500">Loan Balance</p>
          <p className="mt-2 text-2xl font-black text-[#061528]">
            {formatCurrency(data.loanBalance)}
          </p>
        </div>

        <div className="rounded-[1.7rem] border border-slate-200 bg-white p-5 shadow-[0_18px_50px_rgba(15,23,42,0.08)] print:shadow-none">
          <ReceiptText className="h-8 w-8 text-sky-600" />
          <p className="mt-4 text-sm font-bold text-slate-500">Receipts</p>
          <p className="mt-2 text-2xl font-black text-[#061528]">
            {data.receipts.length}
          </p>
        </div>
      </section>

      <section className="grid gap-6 xl:grid-cols-2 print:grid-cols-2">
        <div className="rounded-[2rem] border border-slate-200 bg-white p-5 shadow-[0_18px_50px_rgba(15,23,42,0.08)] print:shadow-none">
          <p className="text-sm font-bold uppercase tracking-[0.18em] text-sky-600">
            Member Details
          </p>
          <h2 className="mt-2 text-2xl font-black text-[#061528]">
            Personal Information
          </h2>

          <div className="mt-6 grid gap-4">
            <DetailCard label="Full Name" value={data.member.full_name} icon={UserRound} />
            <DetailCard label="National ID" value={data.member.national_id} icon={ShieldCheck} />
            <DetailCard label="Phone" value={data.member.telephone} icon={Phone} />
            <DetailCard label="Email" value={data.member.email} icon={Mail} />
            <DetailCard label="Address" value={data.member.address} icon={MapPin} />
            <DetailCard label="Joined" value={formatDate(data.member.joined_at)} icon={CalendarDays} />
          </div>
        </div>

        <div className="rounded-[2rem] border border-slate-200 bg-white p-5 shadow-[0_18px_50px_rgba(15,23,42,0.08)] print:shadow-none">
          <p className="text-sm font-bold uppercase tracking-[0.18em] text-sky-600">
            Beneficiary Details
          </p>
          <h2 className="mt-2 text-2xl font-black text-[#061528]">
            Beneficiary Record
          </h2>

          <div className="mt-6 grid gap-4">
            <DetailCard label="Beneficiary Name" value={data.member.beneficiary_name} icon={UserRound} />
            <DetailCard label="Relationship" value={data.member.beneficiary_relationship} icon={Users} />
            <DetailCard label="Beneficiary Phone" value={data.member.beneficiary_phone} icon={Phone} />
            <DetailCard label="Beneficiary Address" value={data.member.beneficiary_address} icon={MapPin} />
          </div>

          <div className="mt-6 print:hidden">
            <form action={updateMemberStatus} className="rounded-3xl bg-slate-50 p-4">
              <input type="hidden" name="member_id" value={data.member.id} />

              <label className="block">
                <span className="mb-2 block text-sm font-bold text-slate-700">
                  Change Member Status
                </span>
                <select
                  name="status"
                  defaultValue={data.member.status}
                  className="w-full rounded-2xl border border-slate-200 bg-white px-4 py-3 text-sm font-bold outline-none"
                >
                  <option value="active">Active</option>
                  <option value="inactive">Inactive</option>
                  <option value="suspended">Suspended</option>
                  <option value="closed">Closed</option>
                </select>
              </label>

              <button
                type="submit"
                className="mt-4 inline-flex w-full items-center justify-center gap-2 rounded-2xl bg-[#061528] px-4 py-3 text-sm font-black text-white"
              >
                <Save className="h-4 w-4 text-sky-300" />
                Update Status
              </button>
            </form>
          </div>
        </div>
      </section>

      <section className="grid gap-6 xl:grid-cols-[0.8fr_1.2fr] print:hidden">
        <div className="rounded-[2rem] border border-slate-200 bg-white p-5 shadow-[0_18px_50px_rgba(15,23,42,0.08)]">
          <p className="text-sm font-bold uppercase tracking-[0.18em] text-sky-600">
            Edit Member
          </p>
          <h2 className="mt-2 text-2xl font-black text-[#061528]">
            Update Details
          </h2>

          <form action={updateMember} className="mt-6 space-y-4">
            <input type="hidden" name="member_id" value={data.member.id} />

            <label className="block">
              <span className="mb-2 block text-sm font-bold text-slate-700">Full Name</span>
              <input
                name="full_name"
                defaultValue={data.member.full_name}
                className="w-full rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm font-semibold outline-none focus:border-sky-400 focus:bg-white"
              />
            </label>

            <label className="block">
              <span className="mb-2 block text-sm font-bold text-slate-700">National ID</span>
              <input
                name="national_id"
                defaultValue={data.member.national_id ?? ""}
                className="w-full rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm font-semibold outline-none focus:border-sky-400 focus:bg-white"
              />
            </label>

            <div className="grid gap-4 sm:grid-cols-2">
              <label className="block">
                <span className="mb-2 block text-sm font-bold text-slate-700">Telephone</span>
                <input
                  name="telephone"
                  defaultValue={data.member.telephone ?? ""}
                  className="w-full rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm font-semibold outline-none focus:border-sky-400 focus:bg-white"
                />
              </label>

              <label className="block">
                <span className="mb-2 block text-sm font-bold text-slate-700">Email</span>
                <input
                  name="email"
                  defaultValue={data.member.email ?? ""}
                  className="w-full rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm font-semibold outline-none focus:border-sky-400 focus:bg-white"
                />
              </label>
            </div>

            <label className="block">
              <span className="mb-2 block text-sm font-bold text-slate-700">Address</span>
              <textarea
                name="address"
                rows={3}
                defaultValue={data.member.address ?? ""}
                className="w-full rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm font-semibold outline-none focus:border-sky-400 focus:bg-white"
              />
            </label>

            <label className="block">
              <span className="mb-2 block text-sm font-bold text-slate-700">Beneficiary Name</span>
              <input
                name="beneficiary_name"
                defaultValue={data.member.beneficiary_name ?? ""}
                className="w-full rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm font-semibold outline-none focus:border-sky-400 focus:bg-white"
              />
            </label>

            <div className="grid gap-4 sm:grid-cols-2">
              <label className="block">
                <span className="mb-2 block text-sm font-bold text-slate-700">
                  Beneficiary Relationship
                </span>
                <input
                  name="beneficiary_relationship"
                  defaultValue={data.member.beneficiary_relationship ?? ""}
                  className="w-full rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm font-semibold outline-none focus:border-sky-400 focus:bg-white"
                />
              </label>

              <label className="block">
                <span className="mb-2 block text-sm font-bold text-slate-700">
                  Beneficiary Phone
                </span>
                <input
                  name="beneficiary_phone"
                  defaultValue={data.member.beneficiary_phone ?? ""}
                  className="w-full rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm font-semibold outline-none focus:border-sky-400 focus:bg-white"
                />
              </label>
            </div>

            <label className="block">
              <span className="mb-2 block text-sm font-bold text-slate-700">
                Beneficiary Address
              </span>
              <textarea
                name="beneficiary_address"
                rows={3}
                defaultValue={data.member.beneficiary_address ?? ""}
                className="w-full rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm font-semibold outline-none focus:border-sky-400 focus:bg-white"
              />
            </label>

            <label className="block">
              <span className="mb-2 block text-sm font-bold text-slate-700">Notes</span>
              <textarea
                name="notes"
                rows={3}
                defaultValue={data.member.notes ?? ""}
                className="w-full rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm font-semibold outline-none focus:border-sky-400 focus:bg-white"
              />
            </label>

            <button
              type="submit"
              className="inline-flex w-full items-center justify-center gap-2 rounded-2xl bg-[#061528] px-5 py-4 text-sm font-black uppercase tracking-[0.14em] text-white"
            >
              <Save className="h-4 w-4 text-sky-300" />
              Save Member
            </button>
          </form>
        </div>

        <div className="space-y-6">
          <LedgerSection
            title="Savings History"
            emptyText="No savings transactions."
            count={data.savings.length}
          >
            {data.savings.map((item) => (
              <div key={item.id} className="rounded-2xl bg-slate-50 p-4">
                <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-start">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="font-black text-[#061528]">{item.transaction_no}</p>
                      <StatusBadge status={item.type} />
                    </div>
                    <p className="mt-2 text-sm font-semibold text-slate-500">
                      {formatDate(item.transaction_date)} â€¢{" "}
                      {item.description ?? "Savings transaction"}
                    </p>
                    <p className="mt-1 text-xs font-semibold text-slate-400">
                      Ref: {item.reference_no ?? "â€”"}
                    </p>
                  </div>

                  <div className="text-right">
                    <p
                      className={`font-black ${
                        item.type === "withdrawal" ? "text-red-600" : "text-emerald-600"
                      }`}
                    >
                      {item.type === "withdrawal" ? "-" : "+"}
                      {formatCurrency(item.amount)}
                    </p>

                    <form action={reverseSavingsTransaction} className="mt-2">
                      <input type="hidden" name="member_id" value={data.member.id} />
                      <input type="hidden" name="transaction_id" value={item.id} />
                      <button
                        type="submit"
                        className="rounded-xl bg-red-50 px-3 py-2 text-xs font-black text-red-700 ring-1 ring-red-200"
                      >
                        Reverse
                      </button>
                    </form>
                  </div>
                </div>
              </div>
            ))}
          </LedgerSection>

          <LedgerSection title="Loan History" emptyText="No loans." count={data.loans.length}>
            {data.loans.map((loan) => (
              <div key={loan.id} className="rounded-2xl bg-slate-50 p-4">
                <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-start">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="font-black text-[#061528]">{loan.loan_no}</p>
                      <StatusBadge status={loan.status} />
                    </div>
                    <p className="mt-2 text-sm font-semibold text-slate-500">
                      {formatDate(loan.start_date)} â€¢ {loan.repayment_months} months
                    </p>
                    <p className="mt-1 text-xs font-semibold text-slate-400">
                      End: {formatDate(loan.expected_end_date)}
                    </p>
                  </div>

                  <div className="text-right">
                    <p className="font-black text-red-600">
                      {formatCurrency(loan.principal_amount)}
                    </p>

                    <form action={updateLoanStatus} className="mt-2 flex gap-2">
                      <input type="hidden" name="member_id" value={data.member.id} />
                      <input type="hidden" name="loan_id" value={loan.id} />
                      <select
                        name="status"
                        defaultValue={loan.status}
                        className="rounded-xl border border-slate-200 bg-white px-2 py-2 text-xs font-bold"
                      >
                        <option value="active">Active</option>
                        <option value="completed">Completed</option>
                        <option value="defaulted">Defaulted</option>
                        <option value="cancelled">Cancelled</option>
                      </select>
                      <button
                        type="submit"
                        className="rounded-xl bg-[#061528] px-3 py-2 text-xs font-black text-white"
                      >
                        Save
                      </button>
                    </form>
                  </div>
                </div>
              </div>
            ))}
          </LedgerSection>

          <LedgerSection title="Repayments" emptyText="No repayments." count={data.repayments.length}>
            {data.repayments.map((repayment) => (
              <div key={repayment.id} className="rounded-2xl bg-slate-50 p-4">
                <div className="flex items-center justify-between gap-4">
                  <div>
                    <p className="font-black text-[#061528]">{repayment.repayment_no}</p>
                    <p className="mt-1 text-sm font-semibold text-slate-500">
                      {formatDate(repayment.repayment_date)} â€¢{" "}
                      {repayment.loans?.loan_no ?? "Loan"}
                    </p>
                    <p className="mt-1 text-xs font-semibold text-slate-400">
                      Ref: {repayment.reference_no ?? "â€”"}
                    </p>
                  </div>
                  <p className="font-black text-emerald-600">
                    {formatCurrency(repayment.amount)}
                  </p>
                </div>
              </div>
            ))}
          </LedgerSection>
        </div>
      </section>

      <section className="rounded-[2rem] border border-slate-200 bg-white p-5 shadow-[0_18px_50px_rgba(15,23,42,0.08)] print:shadow-none">
        <p className="text-sm font-bold uppercase tracking-[0.18em] text-sky-600">
          Printable Statement
        </p>
        <h2 className="mt-2 text-2xl font-black text-[#061528]">
          Member Statement
        </h2>

        <div className="mt-6 grid gap-4 sm:grid-cols-3 print:grid-cols-3">
          <div className="rounded-2xl bg-slate-50 p-4">
            <p className="text-xs font-bold text-slate-500">Savings Balance</p>
            <p className="mt-1 text-lg font-black text-emerald-600">
              {formatCurrency(data.savingsBalance)}
            </p>
          </div>
          <div className="rounded-2xl bg-slate-50 p-4">
            <p className="text-xs font-bold text-slate-500">Loan Balance</p>
            <p className="mt-1 text-lg font-black text-red-600">
              {formatCurrency(data.loanBalance)}
            </p>
          </div>
          <div className="rounded-2xl bg-slate-50 p-4">
            <p className="text-xs font-bold text-slate-500">Eligibility</p>
            <p className="mt-1 text-lg font-black text-sky-700">
              {formatCurrency(data.eligibleLoanAmount)}
            </p>
          </div>
        </div>

        <div className="mt-6 space-y-3">
          {data.statementItems.length === 0 ? (
            <p className="rounded-2xl bg-slate-50 p-4 text-sm font-semibold text-slate-500">
              No statement activity.
            </p>
          ) : (
            data.statementItems.map((item) => (
              <div
                key={`${item.type}-${item.id}`}
                className="rounded-2xl border border-slate-200 bg-slate-50 p-4 print:break-inside-avoid"
              >
                <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-start">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="font-black text-[#061528]">{item.type}</p>
                      <span className="rounded-full bg-white px-3 py-1 text-xs font-bold text-slate-500 ring-1 ring-slate-200">
                        {item.reference}
                      </span>
                    </div>
                    <p className="mt-2 text-sm font-semibold text-slate-500">
                      {formatDate(item.date)}
                    </p>
                    <p className="mt-2 text-sm text-slate-500">{item.description}</p>
                  </div>

                  <div className="grid grid-cols-2 gap-3 text-right">
                    <div className="rounded-2xl bg-white p-3 ring-1 ring-slate-200">
                      <p className="text-xs font-bold text-slate-500">Debit</p>
                      <p className="mt-1 font-black text-red-600">
                        {item.debit ? formatCurrency(item.debit) : "â€”"}
                      </p>
                    </div>
                    <div className="rounded-2xl bg-white p-3 ring-1 ring-slate-200">
                      <p className="text-xs font-bold text-slate-500">Credit</p>
                      <p className="mt-1 font-black text-emerald-600">
                        {item.credit ? formatCurrency(item.credit) : "â€”"}
                      </p>
                    </div>
                  </div>
                </div>
              </div>
            ))
          )}
        </div>

        <div className="mt-8 hidden grid-cols-2 gap-8 print:grid">
          <div className="border-t border-slate-400 pt-3 text-sm font-bold">
            Authorised Officer
          </div>
          <div className="border-t border-slate-400 pt-3 text-sm font-bold">
            Member Signature
          </div>
        </div>
      </section>
    </div>
  );
}