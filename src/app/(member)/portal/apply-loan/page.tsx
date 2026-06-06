import { revalidatePath } from "next/cache";
import {
  AlertTriangle,
  BadgeDollarSign,
  Calculator,
  ClipboardList,
  Landmark,
  PenLine,
  PiggyBank,
  Send,
  ShieldCheck,
  UserRound,
} from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { formatCurrency } from "@/lib/utils";

type MemberRecord = {
  id: string;
  member_no: string;
  full_name: string;
};

type SavingsRow = {
  type: "deposit" | "withdrawal" | "adjustment";
  amount: number;
};

type ApplicationRow = {
  id: string;
  application_no: string;
  requested_amount: number;
  eligible_amount_at_application: number;
  repayment_months: number;
  purpose: string | null;
  status: string;
  created_at: string;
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

async function submitLoanApplication(formData: FormData) {
  "use server";

  const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    throw new Error("Unauthorised request.");
  }

  const { data: member, error: memberError } = await supabase
    .from("members")
    .select("id")
    .eq("profile_id", user.id)
    .maybeSingle();

  if (memberError) throw new Error(memberError.message);

  if (!member) {
    throw new Error("Your login is not linked to a member record.");
  }

  const requestedAmount = getNumber(formData, "requested_amount");
  const repaymentMonths = Math.trunc(getNumber(formData, "repayment_months"));
  const purpose = getText(formData, "purpose");

  if (requestedAmount <= 0) {
    throw new Error("Requested amount must be greater than zero.");
  }

  if (repaymentMonths <= 0) {
    throw new Error("Repayment months must be greater than zero.");
  }

  if (!purpose) {
    throw new Error("Please enter the purpose of the loan.");
  }

  const { data: savingsRows, error: savingsError } = await supabase
    .from("savings_transactions")
    .select("type,amount")
    .eq("member_id", member.id);

  if (savingsError) throw new Error(savingsError.message);

  const savingsBalance = ((savingsRows ?? []) as SavingsRow[]).reduce((total, item) => {
    const amount = Number(item.amount ?? 0);
    return item.type === "withdrawal" ? total - amount : total + amount;
  }, 0);

  const eligibleAmount = savingsBalance * 2.5;

  const { error } = await supabase.from("loan_applications").insert({
    application_no: `APP-${Date.now()}`,
    member_id: member.id,
    requested_amount: requestedAmount,
    eligible_amount_at_application: eligibleAmount,
    repayment_months: repaymentMonths,
    purpose,
    status: "pending",
  });

  if (error) throw new Error(error.message);

  revalidatePath("/portal/apply-loan");
  revalidatePath("/admin/loan-applications");
  revalidatePath("/admin/dashboard");
}

async function getLoanApplicationData() {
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
      savingsBalance: 0,
      eligibleAmount: 0,
      applications: [],
    };
  }

  const [savingsResult, applicationsResult] = await Promise.all([
    supabase
      .from("savings_transactions")
      .select("type,amount")
      .eq("member_id", member.id),

    supabase
      .from("loan_applications")
      .select("id,application_no,requested_amount,eligible_amount_at_application,repayment_months,purpose,status,created_at")
      .eq("member_id", member.id)
      .order("created_at", { ascending: false }),
  ]);

  if (savingsResult.error) throw new Error(savingsResult.error.message);
  if (applicationsResult.error) throw new Error(applicationsResult.error.message);

  const savingsBalance = ((savingsResult.data ?? []) as SavingsRow[]).reduce(
    (total, item) => {
      const amount = Number(item.amount ?? 0);
      return item.type === "withdrawal" ? total - amount : total + amount;
    },
    0,
  );

  return {
    member: member as MemberRecord,
    savingsBalance,
    eligibleAmount: savingsBalance * 2.5,
    applications: (applicationsResult.data ?? []) as ApplicationRow[],
  };
}

function StatusBadge({ status }: { status: string }) {
  const style =
    status === "approved"
      ? "bg-emerald-50 text-emerald-700 ring-emerald-200"
      : status === "rejected"
        ? "bg-red-50 text-red-700 ring-red-200"
        : status === "under_review"
          ? "bg-sky-50 text-sky-700 ring-sky-200"
          : "bg-amber-50 text-amber-700 ring-amber-200";

  return (
    <span className={`rounded-full px-3 py-1 text-xs font-black capitalize ring-1 ${style}`}>
      {status.replace("_", " ")}
    </span>
  );
}

export default async function ApplyLoanPage() {
  const data = await getLoanApplicationData();

  if (!data?.member) {
    return (
      <div className="rounded-[2rem] border border-amber-200 bg-amber-50 p-8">
        <UserRound className="h-10 w-10 text-amber-700" />
        <h1 className="mt-4 text-2xl font-black text-amber-950">
          Member record not linked
        </h1>
        <p className="mt-2 text-sm font-semibold text-amber-800">
          Please contact the office to link your login with your cooperative member record.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <section className="overflow-hidden rounded-[2rem] bg-[#061528] shadow-[0_24px_80px_rgba(15,23,42,0.18)]">
        <div className="relative p-6 text-white sm:p-8">
          <div className="absolute inset-0 bg-[radial-gradient(circle_at_20%_20%,rgba(56,189,248,0.25),transparent_30%),linear-gradient(135deg,#061528_0%,#0b1f3a_52%,#123b63_100%)]" />
          <div className="relative z-10 flex flex-col justify-between gap-6 lg:flex-row lg:items-end">
            <div>
              <div className="mb-5 inline-flex items-center gap-2 rounded-full border border-sky-300/20 bg-sky-300/10 px-4 py-2 text-sm font-bold text-sky-100">
                <PenLine className="h-4 w-4" />
                Online Loan Request
              </div>
              <h1 className="text-3xl font-black tracking-tight sm:text-4xl">
                Apply for Loan
              </h1>
              <p className="mt-4 max-w-2xl text-sm leading-7 text-slate-300">
                Submit a loan application online for review by the cooperative office.
              </p>
            </div>

            <div className="rounded-[1.5rem] border border-white/10 bg-white/10 p-5 backdrop-blur-xl">
              <p className="text-sm font-bold text-sky-200">Maximum Eligible</p>
              <p className="mt-2 text-3xl font-black">{formatCurrency(data.eligibleAmount)}</p>
            </div>
          </div>
        </div>
      </section>

      <section className="grid gap-5 md:grid-cols-3">
        <div className="rounded-[1.7rem] border border-slate-200 bg-white p-5 shadow-[0_18px_50px_rgba(15,23,42,0.08)]">
          <PiggyBank className="h-8 w-8 text-sky-600" />
          <p className="mt-4 text-sm font-bold text-slate-500">Savings Balance</p>
          <p className="mt-2 text-2xl font-black text-[#061528]">
            {formatCurrency(data.savingsBalance)}
          </p>
        </div>
        <div className="rounded-[1.7rem] border border-slate-200 bg-white p-5 shadow-[0_18px_50px_rgba(15,23,42,0.08)]">
          <Calculator className="h-8 w-8 text-sky-600" />
          <p className="mt-4 text-sm font-bold text-slate-500">Formula</p>
          <p className="mt-2 text-2xl font-black text-[#061528]">2.5 × Savings</p>
        </div>
        <div className="rounded-[1.7rem] border border-slate-200 bg-white p-5 shadow-[0_18px_50px_rgba(15,23,42,0.08)]">
          <BadgeDollarSign className="h-8 w-8 text-sky-600" />
          <p className="mt-4 text-sm font-bold text-slate-500">Eligible Loan</p>
          <p className="mt-2 text-2xl font-black text-[#061528]">
            {formatCurrency(data.eligibleAmount)}
          </p>
        </div>
      </section>

      <section className="grid gap-6 xl:grid-cols-[0.8fr_1.2fr]">
        <div className="rounded-[2rem] border border-slate-200 bg-white p-5 shadow-[0_18px_50px_rgba(15,23,42,0.08)] sm:p-6">
          <p className="text-sm font-bold uppercase tracking-[0.18em] text-sky-600">
            New Application
          </p>
          <h2 className="mt-2 text-2xl font-black tracking-tight text-[#061528]">
            Submit Loan Request
          </h2>

          <div className="mt-5 rounded-3xl border border-sky-200 bg-sky-50 p-4">
            <div className="flex gap-3">
              <AlertTriangle className="h-5 w-5 shrink-0 text-sky-700" />
              <p className="text-sm font-semibold leading-6 text-sky-900">
                Your maximum eligible loan is calculated automatically based on your current savings.
              </p>
            </div>
          </div>

          <form action={submitLoanApplication} className="mt-6 space-y-5">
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

            <label className="block">
              <span className="mb-2 block text-sm font-bold text-slate-700">
                Purpose of Loan
              </span>
              <textarea
                name="purpose"
                rows={5}
                required
                placeholder="Explain why you are applying for this loan"
                className="w-full rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm font-semibold text-slate-900 outline-none focus:border-sky-400 focus:bg-white focus:ring-4 focus:ring-sky-100"
              />
            </label>

            <button
              type="submit"
              className="inline-flex w-full items-center justify-center gap-2 rounded-2xl bg-[#061528] px-5 py-4 text-sm font-black uppercase tracking-[0.16em] text-white shadow-xl shadow-slate-900/20 transition hover:-translate-y-0.5 hover:bg-[#0b1f3a]"
            >
              <Send className="h-5 w-5 text-sky-300" />
              Submit Application
            </button>
          </form>
        </div>

        <div className="rounded-[2rem] border border-slate-200 bg-white p-5 shadow-[0_18px_50px_rgba(15,23,42,0.08)] sm:p-6">
          <p className="text-sm font-bold uppercase tracking-[0.18em] text-sky-600">
            My Applications
          </p>
          <h2 className="mt-2 text-2xl font-black tracking-tight text-[#061528]">
            Application History
          </h2>

          <div className="mt-6 space-y-4">
            {data.applications.length === 0 ? (
              <div className="rounded-3xl border border-dashed border-slate-300 bg-slate-50 p-10 text-center">
                <ClipboardList className="mx-auto h-12 w-12 text-slate-400" />
                <h3 className="mt-4 text-lg font-black text-[#061528]">
                  No applications yet
                </h3>
              </div>
            ) : (
              data.applications.map((application) => (
                <div
                  key={application.id}
                  className="rounded-[1.5rem] border border-slate-100 bg-slate-50/70 p-4"
                >
                  <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-start">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="font-black text-[#061528]">
                          {application.application_no}
                        </h3>
                        <StatusBadge status={application.status} />
                      </div>
                      <p className="mt-2 text-sm font-semibold leading-6 text-slate-500">
                        {application.purpose ?? "No purpose provided"}
                      </p>
                      <p className="mt-3 text-xs font-bold text-slate-400">
                        {new Date(application.created_at).toLocaleDateString("en-GB")}
                      </p>
                    </div>

                    <div className="rounded-2xl bg-white p-4 text-right ring-1 ring-slate-200">
                      <p className="text-xs font-bold text-slate-500">Requested</p>
                      <p className="mt-1 text-xl font-black text-[#061528]">
                        {formatCurrency(application.requested_amount)}
                      </p>
                      <p className="mt-1 text-xs font-semibold text-slate-500">
                        {application.repayment_months} months
                      </p>
                    </div>
                  </div>

                  <div className="mt-4 flex items-center gap-2 border-t border-slate-200 pt-4 text-xs font-black text-[#061528]">
                    <ShieldCheck className="h-4 w-4 text-sky-600" />
                    Application submitted securely
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      </section>
    </div>
  );
}
