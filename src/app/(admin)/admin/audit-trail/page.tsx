import {
  Activity,
  CalendarDays,
  Database,
  FileJson,
  Filter,
  Search,
  ShieldAlert,
  ShieldCheck,
  UserRound,
} from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { formatDate } from "@/lib/utils";

type AuditLogRow = {
  id: string;
  actor_id: string | null;
  action: string;
  table_name: string;
  record_id: string | null;
  old_data: Record<string, unknown> | null;
  new_data: Record<string, unknown> | null;
  ip_address: string | null;
  user_agent: string | null;
  created_at: string;
  profiles: {
    full_name: string;
    email: string | null;
    role: string;
  } | null;
};

function formatDateTime(value: string | null | undefined) {
  if (!value) return "—";

  return new Intl.DateTimeFormat("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date(value));
}

function getActionTone(action: string) {
  const normalized = action.toUpperCase();

  if (normalized === "INSERT") {
    return "bg-emerald-50 text-emerald-700 ring-emerald-200";
  }

  if (normalized === "UPDATE") {
    return "bg-sky-50 text-sky-700 ring-sky-200";
  }

  if (normalized === "DELETE") {
    return "bg-red-50 text-red-700 ring-red-200";
  }

  return "bg-slate-50 text-slate-700 ring-slate-200";
}

function getModuleLabel(tableName: string) {
  const labels: Record<string, string> = {
    members: "Members",
    savings_transactions: "Savings / Withdrawals",
    loan_applications: "Loan Applications",
    loans: "Loans",
    loan_repayments: "Loan Repayments",
    cashbook_entries: "Cash Book",
    receipts: "Receipts",
    profiles: "Users",
    system_settings: "Settings",
  };

  return labels[tableName] ?? tableName.replaceAll("_", " ");
}

function getAuditSummary(log: AuditLogRow) {
  const action = log.action.toUpperCase();
  const module = getModuleLabel(log.table_name);

  if (action === "INSERT") {
    return `New record created in ${module}.`;
  }

  if (action === "UPDATE") {
    return `Record updated in ${module}.`;
  }

  if (action === "DELETE") {
    return `Record deleted from ${module}.`;
  }

  return `Action recorded in ${module}.`;
}

function JsonPreview({
  title,
  data,
}: {
  title: string;
  data: Record<string, unknown> | null;
}) {
  return (
    <details className="rounded-2xl border border-slate-200 bg-slate-50 p-4">
      <summary className="flex cursor-pointer items-center gap-2 text-sm font-black text-[#061528]">
        <FileJson className="h-4 w-4 text-sky-600" />
        {title}
      </summary>

      <pre className="mt-4 max-h-72 overflow-auto rounded-2xl bg-[#061528] p-4 text-xs leading-5 text-sky-100">
        {JSON.stringify(data ?? {}, null, 2)}
      </pre>
    </details>
  );
}

async function getAuditTrailData(searchParams: {
  q?: string;
  action?: string;
  table?: string;
}) {
  const supabase = await createClient();

  const { data, error } = await supabase
    .from("audit_logs")
    .select(
      `
      id,
      actor_id,
      action,
      table_name,
      record_id,
      old_data,
      new_data,
      ip_address,
      user_agent,
      created_at,
      profiles (
        full_name,
        email,
        role
      )
    `,
    )
    .order("created_at", { ascending: false })
    .limit(200);

  if (error) {
    throw new Error(error.message);
  }

  type RawAuditLogRow = Omit<AuditLogRow, "profiles"> & {
  profiles:
    | {
        full_name: string;
        email: string | null;
        role: string;
      }
    | {
        full_name: string;
        email: string | null;
        role: string;
      }[]
    | null;
};

let logs = ((data ?? []) as unknown as RawAuditLogRow[]).map((log) => ({
  ...log,
  profiles: Array.isArray(log.profiles) ? log.profiles[0] ?? null : log.profiles,
}));

  if (
    searchParams.action &&
    ["INSERT", "UPDATE", "DELETE"].includes(searchParams.action.toUpperCase())
  ) {
    logs = logs.filter(
      (log) => log.action.toUpperCase() === searchParams.action?.toUpperCase(),
    );
  }

  if (searchParams.table) {
    logs = logs.filter((log) => log.table_name === searchParams.table);
  }

  if (searchParams.q) {
    const q = searchParams.q.toLowerCase();

    logs = logs.filter((log) => {
      return (
        log.action.toLowerCase().includes(q) ||
        log.table_name.toLowerCase().includes(q) ||
        log.record_id?.toLowerCase().includes(q) ||
        log.profiles?.full_name.toLowerCase().includes(q) ||
        log.profiles?.email?.toLowerCase().includes(q)
      );
    });
  }

  const insertCount = logs.filter((log) => log.action.toUpperCase() === "INSERT").length;
  const updateCount = logs.filter((log) => log.action.toUpperCase() === "UPDATE").length;
  const deleteCount = logs.filter((log) => log.action.toUpperCase() === "DELETE").length;

  const uniqueTables = Array.from(new Set((data ?? []).map((log) => log.table_name))).sort();

  return {
    logs,
    insertCount,
    updateCount,
    deleteCount,
    totalLogs: logs.length,
    uniqueTables,
  };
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
  icon: typeof Activity;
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

export default async function AuditTrailPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; action?: string; table?: string }>;
}) {
  const resolvedSearchParams = await searchParams;
  const data = await getAuditTrailData(resolvedSearchParams);

  return (
    <div className="space-y-6">
      <section className="overflow-hidden rounded-[2rem] bg-[#061528] shadow-[0_24px_80px_rgba(15,23,42,0.18)]">
        <div className="relative p-6 text-white sm:p-8">
          <div className="absolute inset-0 bg-[radial-gradient(circle_at_20%_20%,rgba(56,189,248,0.25),transparent_30%),linear-gradient(135deg,#061528_0%,#0b1f3a_52%,#123b63_100%)]" />

          <div className="relative z-10 flex flex-col justify-between gap-6 lg:flex-row lg:items-end">
            <div>
              <div className="mb-5 inline-flex items-center gap-2 rounded-full border border-sky-300/20 bg-sky-300/10 px-4 py-2 text-sm font-bold text-sky-100">
                <ShieldCheck className="h-4 w-4" />
                Accountability & Security Log
              </div>

              <h1 className="text-3xl font-black tracking-tight sm:text-4xl">
                Audit Trail
              </h1>

              <p className="mt-4 max-w-2xl text-sm leading-7 text-slate-300">
                Every important financial and member record action is tracked for transparency,
                accountability and internal control.
              </p>
            </div>

            <div className="rounded-[1.5rem] border border-white/10 bg-white/10 p-5 backdrop-blur-xl">
              <p className="text-sm font-bold text-sky-200">Audit Status</p>
              <p className="mt-2 text-3xl font-black">Enabled</p>
            </div>
          </div>
        </div>
      </section>

      <section className="grid gap-5 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          title="Audit Records"
          value={data.totalLogs.toString()}
          subtitle="Logs in current view"
          icon={Activity}
        />

        <StatCard
          title="Created"
          value={data.insertCount.toString()}
          subtitle="New records inserted"
          icon={ShieldCheck}
        />

        <StatCard
          title="Updated"
          value={data.updateCount.toString()}
          subtitle="Existing records modified"
          icon={Database}
        />

        <StatCard
          title="Deleted"
          value={data.deleteCount.toString()}
          subtitle="Deleted records captured"
          icon={ShieldAlert}
        />
      </section>

      <section className="rounded-[2rem] border border-slate-200 bg-white p-5 shadow-[0_18px_50px_rgba(15,23,42,0.08)] sm:p-6">
        <div className="mb-6 flex flex-col justify-between gap-4 lg:flex-row lg:items-end">
          <div>
            <p className="text-sm font-bold uppercase tracking-[0.18em] text-sky-600">
              System Activity
            </p>
            <h2 className="mt-2 text-2xl font-black tracking-tight text-[#061528]">
              Audit Log Records
            </h2>
          </div>

          <form className="grid gap-3 sm:grid-cols-2 xl:grid-cols-[1.4fr_0.8fr_0.8fr_auto]">
            <div className="flex items-center gap-3 rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3">
              <Search className="h-5 w-5 text-slate-400" />
              <input
                name="q"
                defaultValue={resolvedSearchParams.q ?? ""}
                placeholder="Search actor, table, record..."
                className="w-full bg-transparent text-sm font-semibold outline-none placeholder:text-slate-400"
              />
            </div>

            <select
              name="action"
              defaultValue={resolvedSearchParams.action ?? ""}
              className="rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm font-bold text-slate-700 outline-none"
            >
              <option value="">All Actions</option>
              <option value="INSERT">Created</option>
              <option value="UPDATE">Updated</option>
              <option value="DELETE">Deleted</option>
            </select>

            <select
              name="table"
              defaultValue={resolvedSearchParams.table ?? ""}
              className="rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm font-bold text-slate-700 outline-none"
            >
              <option value="">All Modules</option>
              {data.uniqueTables.map((table) => (
                <option key={table} value={table}>
                  {getModuleLabel(table)}
                </option>
              ))}
            </select>

            <button
              type="submit"
              className="inline-flex items-center justify-center gap-2 rounded-2xl bg-[#061528] px-5 py-3 text-sm font-black text-white"
            >
              <Filter className="h-4 w-4 text-sky-300" />
              Filter
            </button>
          </form>
        </div>

        {data.logs.length === 0 ? (
          <div className="rounded-3xl border border-dashed border-slate-300 bg-slate-50 p-10 text-center">
            <Activity className="mx-auto h-12 w-12 text-slate-400" />
            <h3 className="mt-4 text-lg font-black text-[#061528]">
              No audit logs found
            </h3>
            <p className="mt-2 text-sm text-slate-500">
              Logs will appear after records are created, updated or deleted.
            </p>
          </div>
        ) : (
          <div className="space-y-4">
            {data.logs.map((log) => (
              <div
                key={log.id}
                className="rounded-[1.6rem] border border-slate-200 bg-slate-50 p-4 transition hover:border-sky-200 hover:bg-white hover:shadow-sm"
              >
                <div className="flex flex-col justify-between gap-4 xl:flex-row xl:items-start">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="text-lg font-black text-[#061528]">
                        {getAuditSummary(log)}
                      </h3>

                      <span
                        className={`rounded-full px-3 py-1 text-xs font-black ring-1 ${getActionTone(
                          log.action,
                        )}`}
                      >
                        {log.action}
                      </span>
                    </div>

                    <p className="mt-1 text-sm font-bold text-sky-700">
                      {getModuleLabel(log.table_name)}
                    </p>

                    <div className="mt-4 grid gap-3 text-sm text-slate-500 md:grid-cols-2 xl:grid-cols-4">
                      <div className="rounded-2xl bg-white p-3 ring-1 ring-slate-200">
                        <p className="flex items-center gap-2 text-xs font-bold text-slate-400">
                          <UserRound className="h-4 w-4" />
                          Actor
                        </p>
                        <p className="mt-1 truncate font-black text-[#061528]">
                          {log.profiles?.full_name ?? "System / Unknown"}
                        </p>
                        <p className="mt-1 truncate text-xs font-semibold text-slate-500">
                          {log.profiles?.role ?? "No role"}
                        </p>
                      </div>

                      <div className="rounded-2xl bg-white p-3 ring-1 ring-slate-200">
                        <p className="flex items-center gap-2 text-xs font-bold text-slate-400">
                          <CalendarDays className="h-4 w-4" />
                          Date & Time
                        </p>
                        <p className="mt-1 font-black text-[#061528]">
                          {formatDateTime(log.created_at)}
                        </p>
                        <p className="mt-1 text-xs font-semibold text-slate-500">
                          {formatDate(log.created_at)}
                        </p>
                      </div>

                      <div className="rounded-2xl bg-white p-3 ring-1 ring-slate-200">
                        <p className="flex items-center gap-2 text-xs font-bold text-slate-400">
                          <Database className="h-4 w-4" />
                          Table
                        </p>
                        <p className="mt-1 truncate font-black text-[#061528]">
                          {log.table_name}
                        </p>
                        <p className="mt-1 text-xs font-semibold text-slate-500">
                          Database table
                        </p>
                      </div>

                      <div className="rounded-2xl bg-white p-3 ring-1 ring-slate-200">
                        <p className="flex items-center gap-2 text-xs font-bold text-slate-400">
                          <FileJson className="h-4 w-4" />
                          Record ID
                        </p>
                        <p className="mt-1 truncate font-black text-[#061528]">
                          {log.record_id ?? "—"}
                        </p>
                        <p className="mt-1 text-xs font-semibold text-slate-500">
                          Affected record
                        </p>
                      </div>
                    </div>
                  </div>

                  <div className="flex shrink-0 items-center gap-2 rounded-full bg-white px-4 py-2 text-xs font-black text-[#061528] ring-1 ring-slate-200">
                    <ShieldCheck className="h-4 w-4 text-sky-600" />
                    Protected log
                  </div>
                </div>

                <div className="mt-4 grid gap-3 border-t border-slate-200 pt-4 lg:grid-cols-2">
                  <JsonPreview title="Old Data" data={log.old_data} />
                  <JsonPreview title="New Data" data={log.new_data} />
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
