import { revalidatePath } from "next/cache";
import {
  AlertTriangle,
  BadgeCheck,
  Calculator,
  CalendarDays,
  ClipboardList,
  FileCheck2,
  FileX2,
  Landmark,
  Plus,
  Search,
  ShieldCheck,
  UserRound,
} from "lucide-react";
import { addMonths, format } from "date-fns";
import { createClient } from "@/lib/supabase/server";
import { formatCurrency, formatDate } from "@/lib/utils";

type ApplicationStatus =
  | "pending"
  | "under_review"
  | "approved"
  | "rejected"
  | "cancelled";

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

type LoanApplicationRow = {
  id: string;
  application_no: string;
  member_id: string;
  requested_amount: number;
  eligible_amount_at_application: number;
  repayment_months: number;
  purpose: string | null;
  status: ApplicationStatus;
  review_notes: string | null;
  reviewed_at: string | null;
  created_at: string;
  members: {
    member_no: string;
    full_name: string;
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

async function createLoanApplication(formData: FormData) {
  "use server";

  const supabase = await createClient();

  const memberId = getText(formData, "member_id");
  const requestedAmount = getNumber(formData, "requested_amount");
  const repaymentMonths = Math.trunc(getNumber(formData, "repayment_months"));

  if (!memberId) {
    throw new Error("Please select a member.");
  }

  if (requestedAmount <= 0) {
    throw new Error("Requested amount must be greater than zero.");
  }

  if (repaymentMonths <= 0) {
    throw new Error("Repayment period must be at least 1 month.");
  }

  const savingsBalance = await getMemberSavingsBalance(memberId);
  const eligibleAmount = savingsBalance * 2.5;

  const { error } = await supabase.from("loan_applications").insert({
    application_no: `APP-${Date.now()}`,
    member_id: memberId,
    requested_amount: requestedAmount,
    eligible_amount_at_application: eligibleAmount,
    repayment_months: repaymentMonths,
    purpose: getText(formData, "purpose"),
    status: "pending",
  });

  if (error) {
    throw new Error(error.message);
  }

  revalidatePath("/admin/loan-applications");
  revalidatePath("/admin/dashboard");
}

async function approveLoanApplication(formData: FormData) {
  "use server";

  const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    throw new Error("Unauthorised request.");
  }

  const applicationId = getText(formData, "application_id");

  if (!applicationId) {
    throw new Error("Application ID missing.");
  }

  const { data: application, error: applicationError } = await supabase
    .from("loan_applications")
    .select(
      `
      id,
      member_id,
      requested_amount,
      eligible_amount_at_application,
      repayment_months,
      status,
      purpose
    `,
    )
    .eq("id", applicationId)
    .single();

  if (applicationError) {
    throw new Error(applicationError.message);
  }

  if (application.status === "approved") {
    throw new Error("This application has already been approved.");
  }

  if (application.status === "rejected" || application.status === "cancelled") {
    throw new Error("This application cannot be approved.");
  }

  const currentSavingsBalance = await getMemberSavingsBalance(application.member_id);
  const currentEligibleAmount = currentSavingsBalance * 2.5;

  if (Number(application.requested_amount) > currentEligibleAmount) {
    throw new Error(
      `Approval denied. Current eligible amount is ${formatCurrency(currentEligibleAmount)}.`,
    );
  }

  const today = new Date().toISOString().slice(0, 10);
  const expectedEndDate = format(
    addMonths(new Date(today), Number(application.repayment_months)),
    "yyyy-MM-dd",
  );

  const { data: loan, error: loanError } = await supabase
    .from("loans")
    .insert({
      loan_no: `LOAN-${Date.now()}`,
      member_id: application.member_id,
      application_id: application.id,
      principal_amount: application.requested_amount,
      interest_rate: 0,
      repayment_months: application.repayment_months,
      start_date: today,
      expected_end_date: expectedEndDate,
      status: "active",
      notes: application.purpose,
      approved_by: user.id,
      created_by: user.id,
    })
    .select("id")
    .single();

  if (loanError) {
    throw new Error(loanError.message);
  }

  const principalAmount = Number(application.requested_amount);
  const repaymentMonths = Number(application.repayment_months);
  const monthlyAmount = Number((principalAmount / repaymentMonths).toFixed(2));

  const scheduleRows = Array.from({ length: repaymentMonths }).map((_, index) => ({
    loan_id: loan.id,
    installment_no: index + 1,
    due_date: format(addMonths(new Date(today), index + 1), "yyyy-MM-dd"),
    expected_amount:
      index + 1 === repaymentMonths
        ? Number((principalAmount - monthlyAmount * (repaymentMonths - 1)).toFixed(2))
        : monthlyAmount,
  }));

  await supabase.from("loan_payment_schedules").insert(scheduleRows);

  await supabase.from("receipts").insert({
    receipt_no: `RCT-${Date.now()}`,
    receipt_type: "loan_disbursement",
    member_id: application.member_id,
    loan_id: loan.id,
    amount: application.requested_amount,
    issued_by: user.id,
    notes: "Auto-generated from approved loan application",
  });

  const { error: updateError } = await supabase
    .from("loan_applications")
    .update({
      status: "approved",
      reviewed_by: user.id,
      reviewed_at: new Date().toISOString(),
      review_notes: getText(formData, "review_notes") ?? "Application approved and loan created.",
    })
    .eq("id", applicationId);

  if (updateError) {
    throw new Error(updateError.message);
  }

  revalidatePath("/admin/loan-applications");
  revalidatePath("/admin/loans");
  revalidatePath("/admin/dashboard");
  revalidatePath("/admin/members");
}

async function rejectLoanApplication(formData: FormData) {
  "use server";

  const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    throw new Error("Unauthorised request.");
  }

  const applicationId = getText(formData, "application_id");

  if (!applicationId) {
    throw new Error("Application ID missing.");
  }

  const { error } = await supabase
    .from("loan_applications")
    .update({
      status: "rejected",
      reviewed_by: user.id,
      reviewed_at: new Date().toISOString(),
      review_notes: getText(formData, "review_notes") ?? "Application rejected.",
    })
    .eq("id", applicationId);

  if (error) {
    throw new Error(error.message);
  }

  revalidatePath("/admin/loan-applications");
  revalidatePath("/admin/dashboard");
}

async function markUnderReview(formData: FormData) {
  "use server";

  const supabase = await createClient();

  const applicationId = getText(formData, "application_id");

  if (!applicationId) {
    throw new Error("Application ID missing.");
  }

  const { error } = await supabase
    .from("loan_applications")
    .update({
      status: "under_review",
      review_notes: getText(formData, "review_notes") ?? "Application moved under review.",
    })
    .eq("id", applicationId);

  if (error) {
    throw new Error(error.message);
  }

  revalidatePath("/admin/loan-applications");
  revalidatePath("/admin/dashboard");
}

async function getLoanApplicationsData(searchParams: {
  q?: string;
  status?: string;
}) {
  const supabase = await createClient();

  const [membersResult, savingsResult, applicationsResult] = await Promise.all([
    supabase
      .from("members")
      .select("id,member_no,full_name")
      .eq("status", "active")
      .order("full_name", { ascending: true }),

    supabase.from("savings_transactions").select("member_id,type,amount"),

    supabase
      .from("loan_applications")
      .select(
        `
        id,
        application_no,
        member_id,
        requested_amount,
        eligible_amount_at_application,
        repayment_months,
        purpose,
        status,
        review_notes,
        reviewed_at,
        created_at,
        members (
          member_no,
          full_name
        )
      `,
      )
      .order("created_at", { ascending: false })
      .limit(100),
  ]);

  const savingsRows = (savingsResult.data ?? []) as SavingsRow[];
  const savingsByMember = new Map<string, number>();

  for (const row of savingsRows) {
    const current = savingsByMember.get(row.member_id) ?? 0;
    const amount = Number(row.amount ?? 0);

    savingsByMember.set(
      row.member_id,
      row.type === "withdrawal" ? current - amount : current + amount,
    );
  }

  const members = ((membersResult.data ?? []) as MemberOption[]).map((member) => {
    const savingsBalance = savingsByMember.get(member.id) ?? 0;

    return {
      ...member,
      savingsBalance,
      eligibleAmount: savingsBalance * 2.5,
    };
  });

  type RawLoanApplicationRow = Omit<LoanApplicationRow, "members"> & {
  members:
    | {
        member_no: string;
        full_name: string;
      }
    | {
        member_no: string;
        full_name: string;
      }[]
    | null;
};

let applications = ((applicationsResult.data ?? []) as unknown as RawLoanApplicationRow[]).map(
  (application) => ({
    ...application,
    members: Array.isArray(application.members)
      ? application.members[0] ?? null
      : application.members,
  }),
);

  if (
    searchParams.status &&
    ["pending", "under_review", "approved", "rejected", "cancelled"].includes(
      searchParams.status,
    )
  ) {
    applications = applications.filter(
      (application) => application.status === searchParams.status,
    );
  }

  if (searchParams.q) {
    const q = searchParams.q.toLowerCase();

    applications = applications.filter((application) => {
      return (
        application.application_no.toLowerCase().includes(q) ||
        application.members?.full_name.toLowerCase().includes(q) ||
        application.members?.member_no.toLowerCase().includes(q)
      );
    });
  }

  const pendingCount = applications.filter((item) => item.status === "pending").length;
  const reviewCount = applications.filter((item) => item.status === "under_review").length;
  const approvedCount = applications.filter((item) => item.status === "approved").length;
  const totalRequested = applications.reduce(
    (total, item) => total + Number(item.requested_amount ?? 0),
    0,
  );

  return {
    members,
    applications,
    pendingCount,
    reviewCount,
    approvedCount,
    totalRequested,
  };
}

function StatusBadge({ status }: { status: ApplicationStatus }) {
  const style = {
    pending: "bg-amber-50 text-amber-700 ring-amber-200",
    under_review: "bg-sky-50 text-sky-700 ring-sky-200",
    approved: "bg-emerald-50 text-emerald-700 ring-emerald-200",
    rejected: "bg-red-50 text-red-700 ring-red-200",
    cancelled: "bg-slate-50 text-slate-600 ring-slate-200",
  }[status];

  return (
    <span className={`rounded-full px-3 py-1 text-xs font-black capitalize ring-1 ${style}`}>
      {status.replace("_", " ")}
    </span>
  );
}

function StatCard({
  title,
  value,
  subtitle,
  icon: Icon,
}: {
  title: string;
  value: string;
  subtitle: string;
  icon: typeof ClipboardList;
}) {
  return (
    <div className="rounded-[1.7rem] border border-slate-200 bg-white p-5 shadow-[0_18px_50px_rgba(15,23,42,0.08)]">
      <div className="flex items-start justify-between gap-4">
        <div>
          <p className="text-sm font-bold text-slate-500">{title}</p>
          <h3 className="mt-3 text-2xl font-black tracking-tight text-[#061528]">
            {value}
          </h3>
          <p className="mt-2 text-sm leading-6 text-slate-500">{subtitle}</p>
        </div>

        <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-[#061528] text-white shadow-lg">
          <Icon className="h-6 w-6 text-sky-300" />
        </div>
      </div>
    </div>
  );
}

export default async function LoanApplicationsPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; status?: string }>;
}) {
  const resolvedSearchParams = await searchParams;
  const data = await getLoanApplicationsData(resolvedSearchParams);

  return (
    <div className="space-y-6">
      <section className="overflow-hidden rounded-[2rem] bg-[#061528] shadow-[0_24px_80px_rgba(15,23,42,0.18)]">
        <div className="relative p-6 text-white sm:p-8">
          <div className="absolute inset-0 bg-[radial-gradient(circle_at_20%_20%,rgba(56,189,248,0.25),transparent_30%),linear-gradient(135deg,#061528_0%,#0b1f3a_52%,#123b63_100%)]" />

          <div className="relative z-10 flex flex-col justify-between gap-6 lg:flex-row lg:items-end">
            <div>
              <div className="mb-5 inline-flex items-center gap-2 rounded-full border border-sky-300/20 bg-sky-300/10 px-4 py-2 text-sm font-bold text-sky-100">
                <ClipboardList className="h-4 w-4" />
                Online Loan Applications
              </div>

              <h1 className="text-3xl font-black tracking-tight sm:text-4xl">
                Loan Applications
              </h1>

              <p className="mt-4 max-w-2xl text-sm leading-7 text-slate-300">
                Review member loan requests, check eligibility, approve applications and automatically create loans.
              </p>
            </div>

            <div className="rounded-[1.5rem] border border-white/10 bg-white/10 p-5 backdrop-blur-xl">
              <p className="text-sm font-bold text-sky-200">Approval Control</p>
              <p className="mt-2 text-3xl font-black">Eligibility Protected</p>
            </div>
          </div>
        </div>
      </section>

      <section className="grid gap-5 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          title="Pending"
          value={data.pendingCount.toString()}
          subtitle="Awaiting first review"
          icon={ClipboardList}
        />
        <StatCard
          title="Under Review"
          value={data.reviewCount.toString()}
          subtitle="Applications being checked"
          icon={Calculator}
        />
        <StatCard
          title="Approved"
          value={data.approvedCount.toString()}
          subtitle="Approved and converted to loans"
          icon={BadgeCheck}
        />
        <StatCard
          title="Requested Amount"
          value={formatCurrency(data.totalRequested)}
          subtitle="Total amount in current view"
          icon={Landmark}
        />
      </section>

      <section className="grid gap-6 xl:grid-cols-[0.8fr_1.2fr]">
        <div className="rounded-[2rem] border border-slate-200 bg-white p-5 shadow-[0_18px_50px_rgba(15,23,42,0.08)] sm:p-6">
          <p className="text-sm font-bold uppercase tracking-[0.18em] text-sky-600">
            Manual Application
          </p>
          <h2 className="mt-2 text-2xl font-black tracking-tight text-[#061528]">
            Create Application
          </h2>

          <div className="mt-5 rounded-3xl border border-sky-200 bg-sky-50 p-4">
            <div className="flex gap-3">
              <AlertTriangle className="h-5 w-5 shrink-0 text-sky-700" />
              <p className="text-sm font-semibold leading-6 text-sky-900">
                Eligibility is captured at application date. Approval will re-check current savings again.
              </p>
            </div>
          </div>

          <form action={createLoanApplication} className="mt-6 space-y-5">
            <label className="block">
              <span className="mb-2 block text-sm font-bold text-slate-700">
                Select Member
              </span>
              <select
                name="member_id"
                required
                className="w-full rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm font-bold text-slate-800 outline-none focus:border-sky-400 focus:bg-white focus:ring-4 focus:ring-sky-100"
              >
                <option value="">Choose member</option>
                {data.members.map((member) => (
                  <option key={member.id} value={member.id}>
                    {member.member_no} — {member.full_name} — Eligible:{" "}
                    {formatCurrency(member.eligibleAmount)}
                  </option>
                ))}
              </select>
            </label>

            <div className="grid gap-4 sm:grid-cols-2">
              <label className="block">
                <span className="mb-2 block text-sm font-bold text-slate-700">
                  Requested Amount
                </span>
                <input
                  name="requested_amount"
                  type="number"
                  step="0.01"
                  min="0.01"
                  required
                  placeholder="0.00"
                  className="w-full rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm font-bold text-slate-900 outline-none focus:border-sky-400 focus:bg-white focus:ring-4 focus:ring-sky-100"
                />
              </label>

              <label className="block">
                <span className="mb-2 block text-sm font-bold text-slate-700">
                  Repayment Months
                </span>
                <input
                  name="repayment_months"
                  type="number"
                  min="1"
                  required
                  placeholder="12"
                  className="w-full rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm font-bold text-slate-900 outline-none focus:border-sky-400 focus:bg-white focus:ring-4 focus:ring-sky-100"
                />
              </label>
            </div>

            <label className="block">
              <span className="mb-2 block text-sm font-bold text-slate-700">
                Purpose
              </span>
              <textarea
                name="purpose"
                rows={4}
                placeholder="Reason for loan application"
                className="w-full rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm font-semibold text-slate-900 outline-none focus:border-sky-400 focus:bg-white focus:ring-4 focus:ring-sky-100"
              />
            </label>

            <button
              type="submit"
              className="inline-flex w-full items-center justify-center gap-2 rounded-2xl bg-[#061528] px-5 py-4 text-sm font-black uppercase tracking-[0.16em] text-white shadow-xl shadow-slate-900/20 transition hover:-translate-y-0.5 hover:bg-[#0b1f3a]"
            >
              <Plus className="h-5 w-5 text-sky-300" />
              Submit Application
            </button>
          </form>
        </div>

        <div className="rounded-[2rem] border border-slate-200 bg-white p-5 shadow-[0_18px_50px_rgba(15,23,42,0.08)] sm:p-6">
          <div className="mb-5 flex flex-col justify-between gap-4 lg:flex-row lg:items-end">
            <div>
              <p className="text-sm font-bold uppercase tracking-[0.18em] text-sky-600">
                Applications Ledger
              </p>
              <h2 className="mt-2 text-2xl font-black tracking-tight text-[#061528]">
                Review Queue
              </h2>
            </div>

            <form className="flex flex-col gap-3 sm:flex-row">
              <div className="flex items-center gap-3 rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3">
                <Search className="h-5 w-5 text-slate-400" />
                <input
                  name="q"
                  defaultValue={resolvedSearchParams.q ?? ""}
                  placeholder="Search application..."
                  className="w-full bg-transparent text-sm font-semibold outline-none placeholder:text-slate-400"
                />
              </div>

              <select
                name="status"
                defaultValue={resolvedSearchParams.status ?? ""}
                className="rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm font-bold text-slate-700 outline-none"
              >
                <option value="">All Status</option>
                <option value="pending">Pending</option>
                <option value="under_review">Under Review</option>
                <option value="approved">Approved</option>
                <option value="rejected">Rejected</option>
                <option value="cancelled">Cancelled</option>
              </select>

              <button
                type="submit"
                className="rounded-2xl bg-[#061528] px-5 py-3 text-sm font-black text-white"
              >
                Filter
              </button>
            </form>
          </div>

          {data.applications.length === 0 ? (
            <div className="rounded-3xl border border-dashed border-slate-300 bg-slate-50 p-10 text-center">
              <UserRound className="mx-auto h-12 w-12 text-slate-400" />
              <h3 className="mt-4 text-lg font-black text-[#061528]">
                No applications found
              </h3>
              <p className="mt-2 text-sm text-slate-500">
                Applications submitted by members will appear here.
              </p>
            </div>
          ) : (
            <div className="space-y-4">
              {data.applications.map((application) => {
                const overEligible =
                  Number(application.requested_amount) >
                  Number(application.eligible_amount_at_application);

                return (
                  <div
                    key={application.id}
                    className="rounded-[1.5rem] border border-slate-100 bg-slate-50/70 p-4 transition hover:border-sky-200 hover:bg-white hover:shadow-sm"
                  >
                    <div className="flex flex-col justify-between gap-4 xl:flex-row xl:items-start">
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <h3 className="font-black text-[#061528]">
                            {application.members?.full_name ?? "Member"}
                          </h3>
                          <StatusBadge status={application.status} />
                          {overEligible ? (
                            <span className="rounded-full bg-red-50 px-3 py-1 text-xs font-black text-red-700 ring-1 ring-red-200">
                              Over eligibility
                            </span>
                          ) : (
                            <span className="rounded-full bg-emerald-50 px-3 py-1 text-xs font-black text-emerald-700 ring-1 ring-emerald-200">
                              Within eligibility
                            </span>
                          )}
                        </div>

                        <p className="mt-1 text-sm font-bold text-sky-700">
                          {application.members?.member_no ?? "—"} •{" "}
                          {application.application_no}
                        </p>

                        <div className="mt-3 grid gap-2 text-sm text-slate-500 sm:grid-cols-2">
                          <p className="flex items-center gap-2">
                            <CalendarDays className="h-4 w-4 text-slate-400" />
                            Applied: {formatDate(application.created_at)}
                          </p>
                          <p className="flex items-center gap-2">
                            <Landmark className="h-4 w-4 text-slate-400" />
                            {application.repayment_months} months
                          </p>
                        </div>

                        <p className="mt-3 text-sm leading-6 text-slate-500">
                          {application.purpose ?? "No purpose provided."}
                        </p>

                        {application.review_notes ? (
                          <div className="mt-3 rounded-2xl bg-white p-3 text-sm text-slate-600 ring-1 ring-slate-200">
                            <span className="font-black text-[#061528]">Review notes:</span>{" "}
                            {application.review_notes}
                          </div>
                        ) : null}
                      </div>

                      <div className="grid min-w-[260px] gap-3 sm:grid-cols-2 xl:grid-cols-1">
                        <div className="rounded-2xl bg-white p-4 ring-1 ring-slate-200">
                          <p className="text-xs font-bold text-slate-500">Requested</p>
                          <p className="mt-1 text-lg font-black text-[#061528]">
                            {formatCurrency(application.requested_amount)}
                          </p>
                        </div>

                        <div className="rounded-2xl bg-white p-4 ring-1 ring-slate-200">
                          <p className="text-xs font-bold text-slate-500">
                            Eligible at Application
                          </p>
                          <p className="mt-1 text-lg font-black text-sky-700">
                            {formatCurrency(application.eligible_amount_at_application)}
                          </p>
                        </div>
                      </div>
                    </div>

                    {application.status === "pending" ||
                    application.status === "under_review" ? (
                      <div className="mt-4 grid gap-3 border-t border-slate-200 pt-4 lg:grid-cols-3">
                        <form action={markUnderReview} className="space-y-2">
                          <input
                            type="hidden"
                            name="application_id"
                            value={application.id}
                          />
                          <input
                            name="review_notes"
                            placeholder="Review note"
                            className="w-full rounded-2xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold outline-none focus:border-sky-400"
                          />
                          <button
                            type="submit"
                            className="inline-flex w-full items-center justify-center gap-2 rounded-2xl bg-sky-600 px-4 py-3 text-xs font-black uppercase tracking-[0.12em] text-white"
                          >
                            <ClipboardList className="h-4 w-4" />
                            Under Review
                          </button>
                        </form>

                        <form action={approveLoanApplication} className="space-y-2">
                          <input
                            type="hidden"
                            name="application_id"
                            value={application.id}
                          />
                          <input
                            name="review_notes"
                            placeholder="Approval note"
                            className="w-full rounded-2xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold outline-none focus:border-emerald-400"
                          />
                          <button
                            type="submit"
                            className="inline-flex w-full items-center justify-center gap-2 rounded-2xl bg-emerald-600 px-4 py-3 text-xs font-black uppercase tracking-[0.12em] text-white"
                          >
                            <FileCheck2 className="h-4 w-4" />
                            Approve
                          </button>
                        </form>

                        <form action={rejectLoanApplication} className="space-y-2">
                          <input
                            type="hidden"
                            name="application_id"
                            value={application.id}
                          />
                          <input
                            name="review_notes"
                            placeholder="Rejection reason"
                            className="w-full rounded-2xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold outline-none focus:border-red-400"
                          />
                          <button
                            type="submit"
                            className="inline-flex w-full items-center justify-center gap-2 rounded-2xl bg-red-600 px-4 py-3 text-xs font-black uppercase tracking-[0.12em] text-white"
                          >
                            <FileX2 className="h-4 w-4" />
                            Reject
                          </button>
                        </form>
                      </div>
                    ) : (
                      <div className="mt-4 flex items-center gap-2 border-t border-slate-200 pt-4 text-xs font-black text-[#061528]">
                        <ShieldCheck className="h-4 w-4 text-sky-600" />
                        Reviewed application
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
