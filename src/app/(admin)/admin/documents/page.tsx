import {
  Archive,
  FileText,
  FolderLock,
  Power,
  ShieldCheck,
  Trash2,
  UploadCloud,
  Users,
} from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { formatDate } from "@/lib/utils";
import {
  PageHeader,
  StatCard,
  DataCard,
  EmptyState,
  Badge,
  Field,
  inputClass,
  buttonClass,
  CompactTable,
  Th,
  Td,
  MobileCardList,
  MobileRow,
} from "@/components/ui/primitives";
import { DocumentDownloadButton } from "@/components/ui/DocumentDownloadButton";
import {
  uploadDocument,
  toggleDocumentActive,
  archiveDocument,
  deleteDocument,
} from "./actions";

const CATEGORIES = [
  "statement",
  "notice",
  "policy",
  "receipt",
  "loan_document",
  "savings_document",
  "general",
] as const;

function formatBytes(bytes: number | null): string {
  if (!bytes) return "—";
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

async function getDocumentsData() {
  const supabase = await createClient();

  const [documentsResult, membersResult, rulesResult] = await Promise.all([
    supabase
      .from("member_documents")
      .select(
        "id,title,description,category,file_name,file_size,audience,access_status,is_active,is_archived,created_at",
      )
      .order("created_at", { ascending: false })
      .limit(200),
    supabase
      .from("members")
      .select("id,member_no,full_name,status")
      .order("full_name", { ascending: true })
      .limit(500),
    supabase.from("document_access_rules").select("document_id,member_id"),
  ]);

  const documents = documentsResult.data ?? [];
  const members = membersResult.data ?? [];
  const rules = rulesResult.data ?? [];

  const ruleCount = new Map<string, number>();
  for (const r of rules) {
    ruleCount.set(r.document_id, (ruleCount.get(r.document_id) ?? 0) + 1);
  }

  const active = documents.filter((d) => d.is_active && !d.is_archived).length;
  const archived = documents.filter((d) => d.is_archived).length;

  return {
    documents: documents.map((d) => ({ ...d, ruleCount: ruleCount.get(d.id) ?? 0 })),
    members,
    totalDocuments: documents.length,
    activeDocuments: active,
    archivedDocuments: archived,
  };
}

function audienceLabel(audience: string, accessStatus: string | null, ruleCount: number) {
  if (audience === "all_members") return "All members";
  if (audience === "status_group") return `Status: ${accessStatus ?? "—"}`;
  return `${ruleCount} selected member(s)`;
}

export default async function AdminDocumentsPage() {
  const data = await getDocumentsData();

  return (
    <div className="space-y-5">
      <PageHeader
        eyebrow="Secure Document Library"
        title="Member Documents"
        description="Upload documents to a private store and control exactly which members can access each file."
      />

      <section className="grid gap-3 sm:grid-cols-3">
        <StatCard label="Total Documents" value={data.totalDocuments.toString()} icon={FolderLock} tone="navy" />
        <StatCard label="Active" value={data.activeDocuments.toString()} icon={ShieldCheck} tone="emerald" />
        <StatCard label="Archived" value={data.archivedDocuments.toString()} icon={Archive} tone="violet" />
      </section>

      <section className="grid gap-4 xl:grid-cols-[0.95fr_1.05fr]">
        <DataCard title="Upload Document" subtitle="Stored in a private bucket · served via signed URLs" icon={UploadCloud}>
          <form action={uploadDocument} className="space-y-3">
            <Field label="Title" required>
              <input name="title" required placeholder="e.g. Annual Statement 2025" className={inputClass} />
            </Field>
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="Category">
                <select name="category" defaultValue="general" className={inputClass}>
                  {CATEGORIES.map((c) => (
                    <option key={c} value={c}>{c.replace(/_/g, " ")}</option>
                  ))}
                </select>
              </Field>
              <Field label="Audience">
                <select name="audience" defaultValue="all_members" className={inputClass}>
                  <option value="all_members">All members</option>
                  <option value="status_group">Members by status</option>
                  <option value="specific">Selected members</option>
                </select>
              </Field>
            </div>
            <Field label="Status group" hint="Used only when audience = Members by status">
              <select name="access_status" defaultValue="" className={inputClass}>
                <option value="">—</option>
                <option value="active">Active</option>
                <option value="inactive">Inactive</option>
                <option value="suspended">Suspended</option>
                <option value="closed">Closed</option>
              </select>
            </Field>
            <Field label="Selected members" hint="Used only when audience = Selected members (Ctrl/Cmd-click to multi-select)">
              <select name="member_ids" multiple size={4} className={`${inputClass} h-auto`}>
                {data.members.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.member_no} — {m.full_name}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Description">
              <textarea name="description" rows={2} placeholder="Optional notes about this document" className={inputClass} />
            </Field>
            <Field label="File" required>
              <input
                name="file"
                type="file"
                required
                className="block w-full text-xs font-medium text-slate-600 file:mr-3 file:rounded-lg file:border-0 file:bg-[#061528] file:px-3 file:py-2 file:text-xs file:font-semibold file:text-white hover:file:bg-[#0b1f3a]"
              />
            </Field>
            <div className="flex justify-end">
              <button type="submit" className={buttonClass("primary", "md")}>
                <UploadCloud className="h-4 w-4" />
                Upload Document
              </button>
            </div>
          </form>
        </DataCard>

        <DataCard title="Document Library" subtitle={`${data.documents.length} document(s)`} icon={FileText} bodyClassName="p-0">
          {data.documents.length === 0 ? (
            <div className="p-5">
              <EmptyState icon={FolderLock} title="No documents yet" description="Upload the first document using the form." />
            </div>
          ) : (
            <>
              <div className="hidden md:block">
                <CompactTable
                  head={
                    <>
                      <Th>Document</Th>
                      <Th>Access</Th>
                      <Th>State</Th>
                      <Th align="right">Actions</Th>
                    </>
                  }
                >
                  {data.documents.map((d) => (
                    <tr key={d.id} className="align-top hover:bg-slate-50/60">
                      <Td>
                        <div className="font-bold text-[#061528]">{d.title}</div>
                        <div className="text-[11px] text-slate-400">
                          {d.category.replace(/_/g, " ")} • {formatBytes(d.file_size)} • {formatDate(d.created_at)}
                        </div>
                      </Td>
                      <Td className="text-xs text-slate-600">
                        {audienceLabel(d.audience, d.access_status, d.ruleCount)}
                      </Td>
                      <Td>
                        {d.is_archived ? (
                          <Badge tone="slate">archived</Badge>
                        ) : d.is_active ? (
                          <Badge tone="emerald">active</Badge>
                        ) : (
                          <Badge tone="amber">inactive</Badge>
                        )}
                      </Td>
                      <Td align="right">
                        <div className="flex flex-wrap items-center justify-end gap-1.5">
                          <DocumentDownloadButton documentId={d.id} label="View" />
                          {!d.is_archived ? (
                            <>
                              <form action={toggleDocumentActive}>
                                <input type="hidden" name="document_id" value={d.id} />
                                <input type="hidden" name="next" value={(!d.is_active).toString()} />
                                <button type="submit" className={buttonClass("ghost", "sm")} title={d.is_active ? "Deactivate" : "Activate"}>
                                  <Power className="h-3.5 w-3.5" />
                                </button>
                              </form>
                              <form action={archiveDocument}>
                                <input type="hidden" name="document_id" value={d.id} />
                                <button type="submit" className={buttonClass("ghost", "sm")} title="Archive">
                                  <Archive className="h-3.5 w-3.5" />
                                </button>
                              </form>
                            </>
                          ) : null}
                          <form action={deleteDocument}>
                            <input type="hidden" name="document_id" value={d.id} />
                            <button type="submit" className={buttonClass("ghost", "sm")} title="Delete">
                              <Trash2 className="h-3.5 w-3.5 text-rose-600" />
                            </button>
                          </form>
                        </div>
                      </Td>
                    </tr>
                  ))}
                </CompactTable>
              </div>

              <MobileCardList className="p-4">
                {data.documents.map((d) => (
                  <MobileRow
                    key={d.id}
                    title={d.title}
                    badge={
                      d.is_archived ? (
                        <Badge tone="slate">archived</Badge>
                      ) : d.is_active ? (
                        <Badge tone="emerald">active</Badge>
                      ) : (
                        <Badge tone="amber">inactive</Badge>
                      )
                    }
                    rows={[
                      { label: "Category", value: d.category.replace(/_/g, " ") },
                      { label: "Access", value: audienceLabel(d.audience, d.access_status, d.ruleCount) },
                      { label: "Size", value: formatBytes(d.file_size) },
                      { label: "Uploaded", value: formatDate(d.created_at) },
                    ]}
                  />
                ))}
              </MobileCardList>
            </>
          )}
        </DataCard>
      </section>

      <div className="flex items-start gap-2 rounded-xl border border-sky-100 bg-sky-50 p-3.5">
        <Users className="h-4 w-4 shrink-0 text-sky-600" />
        <p className="text-xs leading-5 text-sky-900">
          Files are kept in a private Supabase Storage bucket and are never publicly accessible.
          Members receive a short-lived signed link only for documents they are permitted to see,
          and every access is logged.
        </p>
      </div>
    </div>
  );
}
