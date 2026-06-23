import { revalidatePath } from "next/cache";
import {
  CheckCircle2,
  Database,
  FileSpreadsheet,
  FolderOpen,
  ListChecks,
  Search,
  ShieldCheck,
  UploadCloud,
  XCircle,
} from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import {
  PageHeader,
  StatCard as UIStatCard,
  DataCard,
  buttonClass,
} from "@/components/ui/primitives";
import { createAdminClient } from "@/lib/supabase/admin";
import { importMemberExcelBuffer } from "@/lib/imports/member-excel-importer";
import { formatDate } from "@/lib/utils";

type ImportBatch = {
  id: string;
  batch_name: string;
  source_folder: string | null;
  total_files: number;
  imported_files: number;
  skipped_files: number;
  failed_files: number;
  total_savings: number;
  total_repayments: number;
  total_shares: number;
  total_raw_rows: number;
  status: string;
  started_at: string;
  completed_at: string | null;
};

type ImportFileLog = {
  id: string;
  batch_id: string | null;
  source_file: string;
  last_source_file: string | null;
  member_no: string | null;
  member_name: string | null;
  status: string;
  savings_count: number;
  repayment_count: number;
  share_count: number;
  raw_count: number;
  error_message: string | null;
  imported_at: string;
  import_count: number;
  last_imported_at: string | null;
};

function formatDateTime(value: string | null | undefined) {
  if (!value) return "-";

  return new Intl.DateTimeFormat("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date(value));
}

async function ensureSuperAdmin() {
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
    throw new Error("Only Super Admin can upload Excel imports.");
  }
}

async function uploadExcelFiles(formData: FormData) {
  "use server";

  await ensureSuperAdmin();

  const files = formData.getAll("files").filter((file): file is File => {
    return file instanceof File && file.name.toLowerCase().endsWith(".xlsx");
  });

  if (files.length === 0) {
    throw new Error("Please upload at least one .xlsx file.");
  }

  const adminSupabase = createAdminClient();

  const { data: batch, error: batchError } = await adminSupabase
    .from("import_batches")
    .insert({
      batch_name: `Portal Excel Import ${new Date().toISOString()}`,
      source_folder: "Uploaded from /admin/imports",
      total_files: files.length,
      status: "running",
    })
    .select("id")
    .single();

  if (batchError) {
    throw new Error(batchError.message);
  }

  const totals = {
    imported: 0,
    skipped: 0,
    failed: 0,
    savings: 0,
    repayments: 0,
    shares: 0,
    rawRows: 0,
  };

  for (const file of files) {
    try {
      const arrayBuffer = await file.arrayBuffer();
      const buffer = Buffer.from(arrayBuffer);

      const result = await importMemberExcelBuffer({
        buffer,
        sourceFile: file.name,
        batchId: batch.id,
      });

      if (result.skipped) {
        totals.skipped++;
      } else {
        totals.imported++;
      }

      totals.savings += result.savingsCount;
      totals.repayments += result.repaymentCount;
      totals.shares += result.shareCount;
      totals.rawRows += result.rawCount;
    } catch (error) {
      totals.failed++;

      await adminSupabase.from("import_file_logs").insert({
        batch_id: batch.id,
        source_file: file.name,
        last_source_file: file.name,
        status: "failed",
        error_message: error instanceof Error ? error.message : "Unknown import error",
        import_count: 1,
        last_imported_at: new Date().toISOString(),
      });
    }
  }

  await adminSupabase
    .from("import_batches")
    .update({
      imported_files: totals.imported,
      skipped_files: totals.skipped,
      failed_files: totals.failed,
      total_savings: totals.savings,
      total_repayments: totals.repayments,
      total_shares: totals.shares,
      total_raw_rows: totals.rawRows,
      status: totals.failed > 0 ? "completed_with_errors" : "completed",
      completed_at: new Date().toISOString(),
    })
    .eq("id", batch.id);

  revalidatePath("/admin/imports");
  revalidatePath("/admin/members");
  revalidatePath("/admin/dashboard");
}

async function getImportData(searchParams: {
  q?: string;
  status?: string;
  month?: string;
  year?: string;
}) {
  const supabase = await createClient();

  const [batchesResult, logsResult] = await Promise.all([
    supabase
      .from("import_batches")
      .select(
        `
        id,
        batch_name,
        source_folder,
        total_files,
        imported_files,
        skipped_files,
        failed_files,
        total_savings,
        total_repayments,
        total_shares,
        total_raw_rows,
        status,
        started_at,
        completed_at
      `,
      )
      .order("started_at", { ascending: false })
      .limit(20),

    supabase
      .from("import_file_logs")
      .select(
        `
        id,
        batch_id,
        source_file,
        last_source_file,
        member_no,
        member_name,
        status,
        savings_count,
        repayment_count,
        share_count,
        raw_count,
        error_message,
        imported_at,
        import_count,
        last_imported_at
      `,
      )
      .order("last_imported_at", { ascending: false })
      .limit(500),
  ]);

  if (batchesResult.error) throw new Error(batchesResult.error.message);
  if (logsResult.error) throw new Error(logsResult.error.message);

  let logs = (logsResult.data ?? []) as ImportFileLog[];
  const batches = (batchesResult.data ?? []) as ImportBatch[];

  if (
    searchParams.status &&
    ["imported", "failed", "skipped", "pending"].includes(searchParams.status)
  ) {
    logs = logs.filter((log) => log.status === searchParams.status);
  }

  if (searchParams.q) {
    const q = searchParams.q.toLowerCase();

    logs = logs.filter((log) => {
      return (
        log.source_file.toLowerCase().includes(q) ||
        log.last_source_file?.toLowerCase().includes(q) ||
        log.member_no?.toLowerCase().includes(q) ||
        log.member_name?.toLowerCase().includes(q) ||
        log.error_message?.toLowerCase().includes(q)
      );
    });
  }

  // Build the list of years present in the data (for the year filter), based
  // on the latest import timestamp of each member file log.
  const logDate = (log: ImportFileLog) =>
    log.last_imported_at ?? log.imported_at ?? null;

  const availableYears = Array.from(
    new Set(
      (logsResult.data ?? [])
        .map((log) => {
          const d = log.last_imported_at ?? log.imported_at;
          return d ? new Date(d).getFullYear().toString() : null;
        })
        .filter((y): y is string => y !== null),
    ),
  ).sort((a, b) => Number(b) - Number(a));

  // Month / year filters (monthly import review).
  if (searchParams.year) {
    logs = logs.filter((log) => {
      const d = logDate(log);
      return d ? new Date(d).getFullYear().toString() === searchParams.year : false;
    });
  }
  if (searchParams.month) {
    logs = logs.filter((log) => {
      const d = logDate(log);
      return d
        ? (new Date(d).getMonth() + 1).toString().padStart(2, "0") ===
            searchParams.month
        : false;
    });
  }

  const uniqueFilesLogged = logs.length;
  const importedMembers = logs.filter((log) => log.status === "imported").length;
  const skippedFiles = logs.filter((log) => log.status === "skipped").length;
  const failedFiles = logs.filter((log) => log.status === "failed").length;

  const totalImportRuns = logs.reduce(
    (total, log) => total + Number(log.import_count ?? 1),
    0,
  );

  const totalSavings = logs.reduce((total, log) => total + Number(log.savings_count ?? 0), 0);
  const totalRepayments = logs.reduce((total, log) => total + Number(log.repayment_count ?? 0), 0);
  const totalShares = logs.reduce((total, log) => total + Number(log.share_count ?? 0), 0);
  const totalRawRows = logs.reduce((total, log) => total + Number(log.raw_count ?? 0), 0);

  return {
    batches,
    logs,
    availableYears,
    uniqueFilesLogged,
    importedMembers,
    skippedFiles,
    failedFiles,
    totalImportRuns,
    totalSavings,
    totalRepayments,
    totalShares,
    totalRawRows,
  };
}

function StatusBadge({ status }: { status: string }) {
  const style =
    status === "imported" || status === "completed"
      ? "bg-emerald-50 text-emerald-700 ring-emerald-200"
      : status === "failed"
        ? "bg-red-50 text-red-700 ring-red-200"
        : status === "skipped"
          ? "bg-amber-50 text-amber-700 ring-amber-200"
          : "bg-sky-50 text-sky-700 ring-sky-200";

  return (
    <span className={`rounded-full px-3 py-1 text-xs font-extrabold capitalize ring-1 ${style}`}>
      {status.replace("_", " ")}
    </span>
  );
}

function MiniBox({ label, value }: { label: string; value: number }) {
  return (
    <div className="rounded-lg bg-slate-50 px-2.5 py-1.5 text-center ring-1 ring-slate-100">
      <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">{label}</p>
      <p className="text-sm font-bold text-[#061528]">{value ?? 0}</p>
    </div>
  );
}

export default async function AdminImportsPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; status?: string; month?: string; year?: string }>;
}) {
  const resolvedSearchParams = await searchParams;
  const data = await getImportData(resolvedSearchParams);

  return (
    <div className="space-y-5">
      <PageHeader
        eyebrow="Excel Data Migration · Super Admin"
        title="Import Centre"
        description="Upload monthly member Excel ledgers. Members are updated by account number; only the latest file per member is kept and every run is counted."
      />

      <DataCard title="Bulk Import Excel Files" subtitle="Super admin only · .xlsx member ledgers" icon={UploadCloud}>
        <div className="grid gap-5 lg:grid-cols-[1fr_1.2fr] lg:items-center">
          <p className="text-xs leading-5 text-slate-500">
            Select multiple <strong>.xlsx</strong> files. Existing members are updated by account number.
            Previously imported data (IMP- / LEGACY-LOAN-) for that member is replaced by the latest file;
            manual records are preserved.
          </p>
          <form action={uploadExcelFiles} className="rounded-xl border border-dashed border-slate-300 bg-slate-50/60 p-4">
            <input
              name="files"
              type="file"
              multiple
              accept=".xlsx"
              required
              className="block w-full text-xs font-medium text-slate-600 file:mr-3 file:rounded-lg file:border-0 file:bg-[#061528] file:px-3 file:py-2 file:text-xs file:font-semibold file:text-white hover:file:bg-[#0b1f3a]"
            />
            <button type="submit" className={buttonClass("primary", "md", "mt-3 w-full")}>
              <UploadCloud className="h-4 w-4" />
              Upload and Import
            </button>
          </form>
        </div>
      </DataCard>

      <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <UIStatCard label="Files Logged" value={data.uniqueFilesLogged.toString()} icon={FileSpreadsheet} tone="navy" />
        <UIStatCard label="Imported Members" value={data.importedMembers.toString()} icon={CheckCircle2} tone="emerald" />
        <UIStatCard label="Total Imports" value={data.totalImportRuns.toString()} icon={UploadCloud} tone="sky" />
        <UIStatCard label="Failed" value={data.failedFiles.toString()} icon={XCircle} tone="rose" />
      </section>

      <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <UIStatCard label="Savings Records" value={data.totalSavings.toString()} icon={Database} tone="emerald" />
        <UIStatCard label="Repayments" value={data.totalRepayments.toString()} icon={ListChecks} tone="sky" />
        <UIStatCard label="Share Records" value={data.totalShares.toString()} icon={FolderOpen} tone="violet" />
        <UIStatCard label="Raw Backup Rows" value={data.totalRawRows.toString()} icon={ShieldCheck} tone="amber" />
      </section>

      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-[0_8px_24px_rgba(15,23,42,0.05)] sm:p-6">
        <div className="mb-6">
          <p className="text-sm font-bold uppercase tracking-[0.18em] text-sky-600">
            Latest Import Batches
          </p>
          <h2 className="mt-2 text-2xl font-extrabold tracking-tight text-[#061528]">
            Batch Summary
          </h2>
        </div>

        {data.batches.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-slate-300 bg-slate-50 p-6 text-center">
            <UploadCloud className="mx-auto h-10 w-10 text-slate-400" />
            <h3 className="mt-4 text-lg font-extrabold text-[#061528]">
              No import batches yet
            </h3>
          </div>
        ) : (
          <div className="space-y-4">
            {data.batches.map((batch) => (
              <div key={batch.id} className="rounded-2xl border border-slate-100 bg-slate-50 p-4">
                <div className="flex flex-col justify-between gap-4 xl:flex-row xl:items-start">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="font-extrabold text-[#061528]">{batch.batch_name}</h3>
                      <StatusBadge status={batch.status} />
                    </div>

                    <p className="mt-2 text-sm font-semibold text-slate-500">
                      Source: {batch.source_folder ?? "-"}
                    </p>

                    <p className="mt-1 text-sm font-semibold text-slate-500">
                      Started: {formatDateTime(batch.started_at)} - Completed: {formatDateTime(batch.completed_at)}
                    </p>
                  </div>

                  <div className="grid gap-3 sm:grid-cols-4">
                    <MiniBox label="Files" value={batch.total_files} />
                    <MiniBox label="Imported" value={batch.imported_files} />
                    <MiniBox label="Skipped" value={batch.skipped_files} />
                    <MiniBox label="Failed" value={batch.failed_files} />
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-[0_8px_24px_rgba(15,23,42,0.05)] sm:p-6">
        <div className="mb-6 flex flex-col justify-between gap-4 lg:flex-row lg:items-end">
          <div>
            <h2 className="text-sm font-bold tracking-tight text-[#061528]">One Latest File Per Member</h2>
            <p className="text-xs text-slate-500">Showing {data.logs.length} member file log(s)</p>
          </div>

          <form className="grid w-full gap-2 sm:grid-cols-2 lg:w-auto lg:grid-cols-[1.4fr_0.8fr_0.7fr_0.8fr_auto]">
            <div className="flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5">
              <Search className="h-3.5 w-3.5 text-slate-400" />
              <input
                name="q"
                defaultValue={resolvedSearchParams.q ?? ""}
                placeholder="File / member / account..."
                className="w-full bg-transparent text-xs font-medium outline-none placeholder:text-slate-400"
              />
            </div>
            <select name="month" defaultValue={resolvedSearchParams.month ?? ""} className="rounded-lg border border-slate-200 bg-slate-50 px-2 py-1.5 text-xs font-semibold text-slate-600 outline-none">
              <option value="">All Months</option>
              {[
                ["01", "January"], ["02", "February"], ["03", "March"], ["04", "April"],
                ["05", "May"], ["06", "June"], ["07", "July"], ["08", "August"],
                ["09", "September"], ["10", "October"], ["11", "November"], ["12", "December"],
              ].map(([v, label]) => (
                <option key={v} value={v}>{label}</option>
              ))}
            </select>
            <select name="year" defaultValue={resolvedSearchParams.year ?? ""} className="rounded-lg border border-slate-200 bg-slate-50 px-2 py-1.5 text-xs font-semibold text-slate-600 outline-none">
              <option value="">All Years</option>
              {data.availableYears.map((y) => (
                <option key={y} value={y}>{y}</option>
              ))}
            </select>
            <select
              name="status"
              defaultValue={resolvedSearchParams.status ?? ""}
              className="rounded-lg border border-slate-200 bg-slate-50 px-2 py-1.5 text-xs font-semibold text-slate-600 outline-none"
            >
              <option value="">All Status</option>
              <option value="imported">Imported</option>
              <option value="skipped">Skipped</option>
              <option value="failed">Failed</option>
            </select>
            <button type="submit" className={buttonClass("primary", "sm")}>Filter</button>
          </form>
        </div>

        {data.logs.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-slate-300 bg-slate-50 p-6 text-center">
            <FileSpreadsheet className="mx-auto h-10 w-10 text-slate-400" />
            <h3 className="mt-4 text-lg font-extrabold text-[#061528]">
              No file logs found
            </h3>
          </div>
        ) : (
          <div className="space-y-3">
            {data.logs.map((log) => (
              <div key={log.id} className="rounded-2xl border border-slate-100 bg-slate-50 p-4 transition hover:border-sky-200 hover:bg-white">
                <div className="flex flex-col justify-between gap-4 xl:flex-row xl:items-start">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="font-extrabold text-[#061528]">
                        {log.last_source_file ?? log.source_file}
                      </h3>
                      <StatusBadge status={log.status} />
                      <span className="rounded-full bg-white px-3 py-1 text-xs font-extrabold text-[#061528] ring-1 ring-slate-200">
                        Imported {log.import_count}x
                      </span>
                    </div>

                    <p className="mt-2 text-sm font-bold text-sky-700">
                      {log.member_no ?? "No account no"} - {log.member_name ?? "No member name"}
                    </p>

                    <p className="mt-1 text-sm font-semibold text-slate-500">
                      Last imported: {formatDate(log.last_imported_at ?? log.imported_at)}
                    </p>

                    {log.error_message ? (
                      <div className="mt-3 rounded-2xl border border-red-200 bg-red-50 p-3 text-sm font-semibold text-red-800">
                        {log.error_message}
                      </div>
                    ) : null}
                  </div>

                  <div className="grid min-w-[320px] grid-cols-4 gap-3">
                    <MiniBox label="Savings" value={log.savings_count} />
                    <MiniBox label="Repay" value={log.repayment_count} />
                    <MiniBox label="Shares" value={log.share_count} />
                    <MiniBox label="Rows" value={log.raw_count} />
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}