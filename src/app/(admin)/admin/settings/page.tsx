import { revalidatePath } from "next/cache";
import {
  BadgeDollarSign,
  Building2,
  Mail,
  Phone,
  Save,
  Settings,
  ShieldCheck,
  SlidersHorizontal,
} from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { PageHeader } from "@/components/ui/primitives";
import { createAdminClient } from "@/lib/supabase/admin";

type SystemSettings = {
  id: string;
  organization_name: string;
  organization_address: string | null;
  organization_phone: string | null;
  organization_email: string | null;
  loan_multiplier: number;
  currency_code: string;
  receipt_prefix: string;
  savings_prefix: string;
  withdrawal_prefix: string;
  loan_prefix: string;
  repayment_prefix: string;
  application_prefix: string;
  cashbook_prefix: string;
};

const defaultSettings = {
  organization_name: "Government Printing Workers’ Co-operative Credit Union",
  organization_address: "194 Royal Road, Beau Bassin",
  organization_phone: "466 6088",
  organization_email: "gpwccu@hotmail.com",
  loan_multiplier: 2.5,
  currency_code: "MUR",
  receipt_prefix: "RCT",
  savings_prefix: "SVG",
  withdrawal_prefix: "WDL",
  loan_prefix: "LOAN",
  repayment_prefix: "RPM",
  application_prefix: "APP",
  cashbook_prefix: "CB",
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

async function updateSystemSettings(formData: FormData) {
  "use server";

  const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    throw new Error("Unauthorised request.");
  }

  const { data: profile } = await supabase
    .from("profiles")
    .select("role,is_active")
    .eq("id", user.id)
    .single();

  if (!profile?.is_active || profile.role !== "super_admin") {
    throw new Error("Only Super Admin can update system settings.");
  }

  const settingsId = getText(formData, "settings_id");

  if (!settingsId) {
    throw new Error("Settings ID missing.");
  }

  const loanMultiplier = getNumber(formData, "loan_multiplier");

  if (loanMultiplier <= 0) {
    throw new Error("Loan multiplier must be greater than zero.");
  }

  const adminSupabase = createAdminClient();

  const { error } = await adminSupabase
    .from("system_settings")
    .update({
      organization_name:
        getText(formData, "organization_name") ??
        defaultSettings.organization_name,
      organization_address: getText(formData, "organization_address"),
      organization_phone: getText(formData, "organization_phone"),
      organization_email: getText(formData, "organization_email"),
      loan_multiplier: loanMultiplier,
      currency_code: "MUR",
      receipt_prefix: getText(formData, "receipt_prefix") ?? "RCT",
      savings_prefix: getText(formData, "savings_prefix") ?? "SVG",
      withdrawal_prefix: getText(formData, "withdrawal_prefix") ?? "WDL",
      loan_prefix: getText(formData, "loan_prefix") ?? "LOAN",
      repayment_prefix: getText(formData, "repayment_prefix") ?? "RPM",
      application_prefix: getText(formData, "application_prefix") ?? "APP",
      cashbook_prefix: getText(formData, "cashbook_prefix") ?? "CB",
    })
    .eq("id", settingsId);

  if (error) {
    throw new Error(error.message);
  }

  revalidatePath("/admin/settings");
  revalidatePath("/admin/dashboard");
}

async function getSettingsData() {
  const supabase = await createClient();

  const { data, error } = await supabase
    .from("system_settings")
    .select(
      `
      id,
      organization_name,
      organization_address,
      organization_phone,
      organization_email,
      loan_multiplier,
      currency_code,
      receipt_prefix,
      savings_prefix,
      withdrawal_prefix,
      loan_prefix,
      repayment_prefix,
      application_prefix,
      cashbook_prefix
    `,
    )
    .order("created_at", { ascending: true })
    .limit(1)
    .maybeSingle();

  if (error) {
    throw new Error(error.message);
  }

  if (data) {
    return data as SystemSettings;
  }

  const adminSupabase = createAdminClient();

  const { data: createdSettings, error: createError } = await adminSupabase
    .from("system_settings")
    .insert(defaultSettings)
    .select(
      `
      id,
      organization_name,
      organization_address,
      organization_phone,
      organization_email,
      loan_multiplier,
      currency_code,
      receipt_prefix,
      savings_prefix,
      withdrawal_prefix,
      loan_prefix,
      repayment_prefix,
      application_prefix,
      cashbook_prefix
    `,
    )
    .single();

  if (createError) {
    throw new Error(createError.message);
  }

  return createdSettings as SystemSettings;
}

function SettingsCard({
  title,
  value,
  subtitle,
  icon: Icon,
}: {
  title: string;
  value: string;
  subtitle: string;
  icon: typeof Settings;
}) {
  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-[0_8px_24px_rgba(15,23,42,0.05)]">
      <div className="flex items-start justify-between gap-4">
        <div>
          <p className="text-sm font-bold text-slate-500">{title}</p>
          <h3 className="mt-3 text-2xl font-extrabold tracking-tight text-[#061528]">
            {value}
          </h3>
          <p className="mt-2 text-sm leading-6 text-slate-500">{subtitle}</p>
        </div>

        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-[#061528] text-white shadow-lg">
          <Icon className="h-6 w-6 text-sky-300" />
        </div>
      </div>
    </div>
  );
}

function Input({
  label,
  name,
  defaultValue,
  type = "text",
  required = false,
}: {
  label: string;
  name: string;
  defaultValue?: string | number | null;
  type?: string;
  required?: boolean;
}) {
  return (
    <label className="block">
      <span className="mb-1 block text-xs font-semibold text-slate-600">{label}</span>
      <input
        name={name}
        type={type}
        required={required}
        defaultValue={defaultValue ?? ""}
        className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-[#061528] shadow-sm outline-none transition focus:border-sky-400 focus:ring-2 focus:ring-sky-100"
      />
    </label>
  );
}

export default async function SettingsPage() {
  const settings = await getSettingsData();

  return (
    <div className="space-y-5">
      <PageHeader
        eyebrow="System Configuration"
        title="Settings"
        description="Manage organisation details, currency, loan multiplier and document numbering prefixes."
      />

      <section className="grid gap-5 sm:grid-cols-2 xl:grid-cols-4">
        <SettingsCard
          title="Organisation"
          value="GPWCCU"
          subtitle="Government cooperative profile"
          icon={Building2}
        />

        <SettingsCard
          title="Currency"
          value="Rs"
          subtitle="Mauritius Rupees only"
          icon={BadgeDollarSign}
        />

        <SettingsCard
          title="Loan Multiplier"
          value={`${Number(settings.loan_multiplier).toFixed(2)}×`}
          subtitle="Maximum loan eligibility rule"
          icon={SlidersHorizontal}
        />

        <SettingsCard
          title="Security"
          value="Protected"
          subtitle="Super Admin controlled settings"
          icon={ShieldCheck}
        />
      </section>

      <section className="grid gap-6 xl:grid-cols-[0.9fr_1.1fr]">
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-[0_8px_24px_rgba(15,23,42,0.05)] sm:p-6">
          <p className="text-sm font-bold uppercase tracking-[0.18em] text-sky-600">
            Organisation Details
          </p>
          <h2 className="mt-2 text-2xl font-extrabold tracking-tight text-[#061528]">
            Cooperative Profile
          </h2>

          <div className="mt-6 space-y-4">
            <div className="rounded-2xl bg-slate-50 p-5">
              <div className="flex gap-4">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-[#061528] text-white">
                  <Building2 className="h-6 w-6 text-sky-300" />
                </div>
                <div>
                  <p className="text-sm font-bold text-slate-500">Organisation Name</p>
                  <p className="mt-1 text-lg font-extrabold text-[#061528]">
                    {settings.organization_name}
                  </p>
                </div>
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div className="rounded-2xl bg-slate-50 p-5">
                <p className="flex items-center gap-2 text-sm font-bold text-slate-500">
                  <Phone className="h-4 w-4 text-sky-600" />
                  Phone
                </p>
                <p className="mt-2 font-extrabold text-[#061528]">
                  {settings.organization_phone ?? "Not set"}
                </p>
              </div>

              <div className="rounded-2xl bg-slate-50 p-5">
                <p className="flex items-center gap-2 text-sm font-bold text-slate-500">
                  <Mail className="h-4 w-4 text-sky-600" />
                  Email
                </p>
                <p className="mt-2 font-extrabold text-[#061528]">
                  {settings.organization_email ?? "Not set"}
                </p>
              </div>
            </div>

            <div className="rounded-2xl bg-slate-50 p-5">
              <p className="text-sm font-bold text-slate-500">Address</p>
              <p className="mt-2 font-extrabold leading-7 text-[#061528]">
                {settings.organization_address ?? "Not set"}
              </p>
            </div>

            <div className="rounded-2xl border border-amber-200 bg-amber-50 p-5">
              <p className="text-sm font-semibold leading-6 text-amber-800">
                Settings changes are restricted to Super Admin accounts only. This protects the cooperative’s loan formula and financial document prefixes.
              </p>
            </div>
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-[0_8px_24px_rgba(15,23,42,0.05)] sm:p-6">
          <h2 className="text-sm font-bold tracking-tight text-[#061528]">System Controls</h2>
          <form action={updateSystemSettings} className="mt-4 space-y-4">
            <input type="hidden" name="settings_id" value={settings.id} />

            <Input
              label="Organisation Name"
              name="organization_name"
              defaultValue={settings.organization_name}
              required
            />

            <label className="block">
              <span className="mb-2 block text-sm font-bold text-slate-700">
                Organisation Address
              </span>
              <textarea
                name="organization_address"
                rows={3}
                defaultValue={settings.organization_address ?? ""}
                className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-[#061528] shadow-sm outline-none transition focus:border-sky-400 focus:ring-2 focus:ring-sky-100"
              />
            </label>

            <div className="grid gap-4 sm:grid-cols-2">
              <Input
                label="Phone"
                name="organization_phone"
                defaultValue={settings.organization_phone}
              />
              <Input
                label="Email"
                name="organization_email"
                type="email"
                defaultValue={settings.organization_email}
              />
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <Input
                label="Currency Code"
                name="currency_code"
                defaultValue="MUR"
                required
              />
              <Input
                label="Currency Display"
                name="currency_display"
                defaultValue="Rs"
                required
              />
            </div>

            <Input
              label="Loan Eligibility Multiplier"
              name="loan_multiplier"
              type="number"
              defaultValue={settings.loan_multiplier}
              required
            />

            <div className="rounded-2xl bg-slate-50 p-4">
              <p className="mb-4 text-sm font-extrabold text-[#061528]">
                Document Number Prefixes
              </p>

              <div className="grid gap-4 sm:grid-cols-2">
                <Input
                  label="Receipt Prefix"
                  name="receipt_prefix"
                  defaultValue={settings.receipt_prefix}
                />
                <Input
                  label="Savings Prefix"
                  name="savings_prefix"
                  defaultValue={settings.savings_prefix}
                />
                <Input
                  label="Withdrawal Prefix"
                  name="withdrawal_prefix"
                  defaultValue={settings.withdrawal_prefix}
                />
                <Input
                  label="Loan Prefix"
                  name="loan_prefix"
                  defaultValue={settings.loan_prefix}
                />
                <Input
                  label="Repayment Prefix"
                  name="repayment_prefix"
                  defaultValue={settings.repayment_prefix}
                />
                <Input
                  label="Application Prefix"
                  name="application_prefix"
                  defaultValue={settings.application_prefix}
                />
                <Input
                  label="Cash Book Prefix"
                  name="cashbook_prefix"
                  defaultValue={settings.cashbook_prefix}
                />
              </div>
            </div>

            <button
              type="submit"
              className="inline-flex w-full items-center justify-center gap-2 rounded-2xl bg-[#061528] px-5 py-4 text-sm font-extrabold uppercase tracking-[0.16em] text-white shadow-xl shadow-slate-900/20 transition hover:-translate-y-0.5 hover:bg-[#0b1f3a]"
            >
              <Save className="h-5 w-5 text-sky-300" />
              Save Settings
            </button>
          </form>
        </div>
      </section>
    </div>
  );
}
