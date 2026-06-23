import { FileText, FolderLock, UserRound } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { formatDate } from "@/lib/utils";
import {
  PageHeader,
  DataCard,
  EmptyState,
  Badge,
  CompactTable,
  Th,
  Td,
  MobileCardList,
  MobileRow,
} from "@/components/ui/primitives";
import { DocumentDownloadButton } from "@/components/ui/DocumentDownloadButton";

function formatBytes(bytes: number | null): string {
  if (!bytes) return "—";
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

async function getMemberDocuments() {
  const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { linked: false, documents: [] as MemberDoc[] };

  const { data: member } = await supabase
    .from("members")
    .select("id")
    .eq("profile_id", user.id)
    .maybeSingle();

  if (!member) return { linked: false, documents: [] as MemberDoc[] };

  // RLS ensures only documents this member may access are returned.
  const { data: documents } = await supabase
    .from("member_documents")
    .select("id,title,description,category,file_name,file_size,created_at")
    .eq("is_active", true)
    .eq("is_archived", false)
    .order("created_at", { ascending: false });

  return { linked: true, documents: (documents ?? []) as MemberDoc[] };
}

type MemberDoc = {
  id: string;
  title: string;
  description: string | null;
  category: string;
  file_name: string;
  file_size: number | null;
  created_at: string;
};

export default async function PortalDocumentsPage() {
  const data = await getMemberDocuments();

  if (!data.linked) {
    return (
      <div className="space-y-5">
        <PageHeader eyebrow="My Documents" title="Account Not Linked" />
        <EmptyState
          icon={UserRound}
          title="Member record not linked"
          description="Please contact the office to link your login with your member record."
        />
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <PageHeader
        eyebrow="My Documents"
        title="Documents & Statements"
        description="Securely view documents the cooperative office has shared with you."
      />

      <DataCard title="Available Documents" subtitle={`${data.documents.length} document(s)`} icon={FolderLock} bodyClassName="p-0">
        {data.documents.length === 0 ? (
          <div className="p-5">
            <EmptyState
              icon={FileText}
              title="No documents available"
              description="When the office shares a document with you it will appear here."
            />
          </div>
        ) : (
          <>
            <div className="hidden md:block">
              <CompactTable
                head={
                  <>
                    <Th>Document</Th>
                    <Th>Category</Th>
                    <Th>Shared</Th>
                    <Th align="right">Action</Th>
                  </>
                }
              >
                {data.documents.map((d) => (
                  <tr key={d.id} className="hover:bg-slate-50/60">
                    <Td>
                      <div className="font-bold text-[#061528]">{d.title}</div>
                      {d.description ? (
                        <div className="text-[11px] text-slate-400">{d.description}</div>
                      ) : null}
                    </Td>
                    <Td><Badge tone="sky">{d.category.replace(/_/g, " ")}</Badge></Td>
                    <Td className="text-xs text-slate-500">{formatDate(d.created_at)}</Td>
                    <Td align="right">
                      <DocumentDownloadButton documentId={d.id} />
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
                  badge={<Badge tone="sky">{d.category.replace(/_/g, " ")}</Badge>}
                  rows={[
                    { label: "Size", value: formatBytes(d.file_size) },
                    { label: "Shared", value: formatDate(d.created_at) },
                    { label: "Action", value: <DocumentDownloadButton documentId={d.id} label="Open" /> },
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
