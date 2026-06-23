"use client";

import { useState, useTransition } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  Copy,
  Download,
  FileSpreadsheet,
  ShieldCheck,
  UploadCloud,
  XCircle,
} from "lucide-react";
import {
  PageHeader,
  StatCard,
  DataCard,
  EmptyState,
  Badge,
  buttonClass,
  CompactTable,
  Th,
  Td,
} from "@/components/ui/primitives";
import {
  batchUploadAccounts,
  type BatchUploadActionState,
} from "./actions";

const SAMPLE_COLUMNS = [
  "member_no",
  "full_name",
  "email",
  "phone",
  "temporary_password",
  "auto_generate_password",
  "status",
  "address",
  "national_id",
];

export default function BatchUploadPage() {
  const [state, setState] = useState<BatchUploadActionState>(null);
  const [fileName, setFileName] = useState<string>("");
  const [isPending, startTransition] = useTransition();

  function onSubmit(formData: FormData) {
    startTransition(async () => {
      const result = await batchUploadAccounts(null, formData);
      setState(result);
    });
  }

  const summary = state?.ok ? state.summary : null;

  function buildReportCsv() {
    if (!summary) return "";
    const header = [
      "row",
      "member_no",
      "full_name",
      "email",
      "outcome",
      "generated_password",
      "profile_linked",
      "member_linked",
      "message",
    ].join(",");
    const lines = summary.results.map((r) =>
      [
        r.row,
        r.memberNo ?? "",
        r.fullName ?? "",
        r.email ?? "",
        r.outcome,
        r.generatedPassword ?? "",
        r.profileLinked ? "yes" : "no",
        r.memberLinked ? "yes" : "no",
        `"${r.message.replace(/"/g, '""')}"`,
      ].join(","),
    );
    return [header, ...lines].join("\n");
  }

  function downloadReport() {
    const csv = buildReportCsv();
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `gpwccu-account-upload-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }

  async function copyReport() {
    try {
      await navigator.clipboard.writeText(buildReportCsv());
    } catch {
      /* clipboard not available */
    }
  }

  return (
    <div className="space-y-5">
      <PageHeader
        eyebrow="Member Login Accounts"
        title="Batch Account Upload"
        description="Create member login accounts in bulk from an Excel file. This is separate from the monthly financial ledger import."
        actions={
          <a href="/admin/users" className={buttonClass("secondary", "md")}>
            Back to Users
          </a>
        }
      />

      <div className="flex gap-2 rounded-xl border border-amber-100 bg-amber-50 p-3.5">
        <ShieldCheck className="h-4 w-4 shrink-0 text-amber-600" />
        <p className="text-xs font-medium leading-5 text-amber-900">
          Passwords are never stored in the database — they are sent only to Supabase Auth at
          account creation. Auto-generated passwords are shown once in the report below; copy or
          download them before leaving this page.
        </p>
      </div>

      <section className="grid gap-4 xl:grid-cols-[0.95fr_1.05fr]">
        <DataCard title="Upload Excel File" subtitle="Super admin / admin only · .xlsx" icon={UploadCloud}>
          <form action={onSubmit} className="space-y-3">
            <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50/60 p-4">
              <input
                name="file"
                type="file"
                accept=".xlsx"
                required
                onChange={(e) => setFileName(e.target.files?.[0]?.name ?? "")}
                className="block w-full text-xs font-medium text-slate-600 file:mr-3 file:rounded-lg file:border-0 file:bg-[#061528] file:px-3 file:py-2 file:text-xs file:font-semibold file:text-white hover:file:bg-[#0b1f3a]"
              />
              {fileName ? (
                <p className="mt-2 flex items-center gap-1.5 text-xs font-semibold text-slate-500">
                  <FileSpreadsheet className="h-3.5 w-3.5 text-emerald-600" />
                  {fileName}
                </p>
              ) : null}
            </div>
            <button
              type="submit"
              disabled={isPending}
              className={buttonClass("primary", "md", "w-full")}
            >
              <UploadCloud className="h-4 w-4" />
              {isPending ? "Processing..." : "Validate & Create Accounts"}
            </button>
          </form>

          {state && !state.ok ? (
            <div className="mt-3 flex gap-2 rounded-xl border border-rose-100 bg-rose-50 p-3">
              <AlertTriangle className="h-4 w-4 shrink-0 text-rose-600" />
              <p className="text-xs font-medium text-rose-800">{state.error}</p>
            </div>
          ) : null}
        </DataCard>

        <DataCard title="Excel Column Guide" subtitle="Header row required (row 1)" icon={FileSpreadsheet}>
          <p className="mb-3 text-xs leading-5 text-slate-500">
            Include a header row with any of the columns below. <strong>email</strong> and{" "}
            <strong>full_name</strong> are required. Provide either a{" "}
            <strong>temporary_password</strong> or set{" "}
            <strong>auto_generate_password</strong> to <code>yes</code>. When{" "}
            <strong>member_no</strong> matches an existing member, the new login is linked to it.
          </p>
          <div className="flex flex-wrap gap-1.5">
            {SAMPLE_COLUMNS.map((c) => (
              <span
                key={c}
                className="rounded-md bg-slate-100 px-2 py-1 font-mono text-[11px] font-semibold text-slate-600 ring-1 ring-slate-200"
              >
                {c}
              </span>
            ))}
          </div>
          <ul className="mt-3 space-y-1 text-[11px] text-slate-500">
            <li>• status: <code>active</code> (default) or <code>inactive</code></li>
            <li>• role is always set to <code>member</code></li>
            <li>• existing emails update the profile instead of creating a duplicate</li>
          </ul>
        </DataCard>
      </section>

      {summary ? (
        <>
          <section className="grid gap-3 sm:grid-cols-3 xl:grid-cols-6">
            <StatCard label="Total Rows" value={summary.totalRows.toString()} icon={FileSpreadsheet} tone="navy" />
            <StatCard label="Created" value={summary.created.toString()} icon={CheckCircle2} tone="emerald" />
            <StatCard label="Updated" value={summary.updatedProfiles.toString()} icon={ShieldCheck} tone="sky" />
            <StatCard label="Members Linked" value={summary.linkedMembers.toString()} icon={CheckCircle2} tone="violet" />
            <StatCard label="Skipped" value={summary.skipped.toString()} icon={AlertTriangle} tone="amber" />
            <StatCard label="Failed" value={summary.failed.toString()} icon={XCircle} tone="rose" />
          </section>

          <DataCard
            title="Upload Result Report"
            subtitle="Auto-generated passwords are shown once — save them now"
            icon={ShieldCheck}
            action={
              <div className="flex gap-2">
                <button type="button" onClick={copyReport} className={buttonClass("secondary", "sm")}>
                  <Copy className="h-3.5 w-3.5" />
                  Copy CSV
                </button>
                <button type="button" onClick={downloadReport} className={buttonClass("primary", "sm")}>
                  <Download className="h-3.5 w-3.5" />
                  Download
                </button>
              </div>
            }
            bodyClassName="p-0"
          >
            {summary.results.length === 0 ? (
              <div className="p-5">
                <EmptyState icon={FileSpreadsheet} title="No data rows found in the file" />
              </div>
            ) : (
              <div className="overflow-x-auto">
                <CompactTable
                  head={
                    <>
                      <Th>Row</Th>
                      <Th>Member / Name</Th>
                      <Th>Email</Th>
                      <Th>Outcome</Th>
                      <Th>Temp Password</Th>
                      <Th>Notes</Th>
                    </>
                  }
                >
                  {summary.results.map((r) => (
                    <tr key={`${r.row}-${r.email}`} className="align-top">
                      <Td className="text-xs text-slate-400">{r.row}</Td>
                      <Td>
                        <div className="text-xs font-bold text-[#061528]">{r.fullName ?? "—"}</div>
                        <div className="text-[11px] text-sky-700">{r.memberNo ?? "—"}</div>
                      </Td>
                      <Td className="text-xs text-slate-600">{r.email ?? "—"}</Td>
                      <Td>
                        <Badge
                          tone={
                            r.outcome === "created"
                              ? "emerald"
                              : r.outcome === "updated"
                                ? "sky"
                                : r.outcome === "skipped"
                                  ? "amber"
                                  : "rose"
                          }
                        >
                          {r.outcome}
                        </Badge>
                      </Td>
                      <Td>
                        {r.generatedPassword ? (
                          <code className="rounded bg-slate-900 px-1.5 py-0.5 font-mono text-[11px] text-sky-200">
                            {r.generatedPassword}
                          </code>
                        ) : (
                          <span className="text-[11px] text-slate-400">—</span>
                        )}
                      </Td>
                      <Td className="text-[11px] text-slate-500">{r.message}</Td>
                    </tr>
                  ))}
                </CompactTable>
              </div>
            )}
          </DataCard>
        </>
      ) : null}
    </div>
  );
}
