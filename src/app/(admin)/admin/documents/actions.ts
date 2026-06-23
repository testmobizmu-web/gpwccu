"use server";

import { revalidatePath } from "next/cache";
import { createAdminClient } from "@/lib/supabase/admin";
import {
  requireStaff,
  getAuthedUser,
  writeAuditLog,
} from "@/lib/auth/guards";
import type { DocumentAudience, DocumentCategory } from "@/types/app";

const BUCKET = "member-documents";

function str(formData: FormData, key: string): string | null {
  const v = formData.get(key);
  return typeof v === "string" && v.trim() ? v.trim() : null;
}

/** Staff: upload a document to the private bucket and create its metadata. */
export async function uploadDocument(formData: FormData) {
  const actor = await requireStaff();
  const admin = createAdminClient();

  const file = formData.get("file");
  if (!(file instanceof File) || file.size === 0) {
    throw new Error("Please choose a file to upload.");
  }

  const title = str(formData, "title");
  if (!title) throw new Error("A document title is required.");

  const category = (str(formData, "category") ?? "general") as DocumentCategory;
  const audience = (str(formData, "audience") ?? "all_members") as DocumentAudience;
  const accessStatus = str(formData, "access_status");
  const selectedMembers = formData.getAll("member_ids").filter((v): v is string => typeof v === "string");

  // Store under a category folder with a timestamped, sanitized name.
  const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, "_");
  const storagePath = `${category}/${Date.now()}-${safeName}`;

  const arrayBuffer = await file.arrayBuffer();
  const { error: uploadError } = await admin.storage
    .from(BUCKET)
    .upload(storagePath, Buffer.from(arrayBuffer), {
      contentType: file.type || "application/octet-stream",
      upsert: false,
    });
  if (uploadError) throw new Error(`Upload failed: ${uploadError.message}`);

  const { data: doc, error: insertError } = await admin
    .from("member_documents")
    .insert({
      title,
      description: str(formData, "description"),
      category,
      bucket_id: BUCKET,
      storage_path: storagePath,
      file_name: file.name,
      mime_type: file.type || null,
      file_size: file.size,
      audience,
      access_status:
        audience === "status_group"
          ? (accessStatus as MemberStatusLiteral | null)
          : null,
      uploaded_by: actor.id,
    })
    .select("id")
    .single();

  if (insertError) {
    // best-effort cleanup of the orphaned object
    await admin.storage.from(BUCKET).remove([storagePath]);
    throw new Error(insertError.message);
  }

  // For "specific" audience, attach the selected members.
  if (audience === "specific" && doc && selectedMembers.length > 0) {
    await admin.from("document_access_rules").insert(
      selectedMembers.map((memberId) => ({
        document_id: doc.id,
        member_id: memberId,
      })),
    );
  }

  await writeAuditLog({
    actorId: actor.id,
    action: "INSERT",
    tableName: "member_documents",
    recordId: doc?.id ?? null,
    newData: { title, category, audience },
  });

  revalidatePath("/admin/documents");
}

type MemberStatusLiteral = "active" | "inactive" | "suspended" | "closed";

/** Staff: toggle active state. */
export async function toggleDocumentActive(formData: FormData) {
  const actor = await requireStaff();
  const admin = createAdminClient();
  const id = str(formData, "document_id");
  const next = str(formData, "next") === "true";
  if (!id) throw new Error("Missing document.");

  await admin.from("member_documents").update({ is_active: next }).eq("id", id);
  await writeAuditLog({
    actorId: actor.id,
    action: "UPDATE",
    tableName: "member_documents",
    recordId: id,
    newData: { is_active: next },
  });
  revalidatePath("/admin/documents");
}

/** Staff: archive a document (kept for records, hidden from members). */
export async function archiveDocument(formData: FormData) {
  const actor = await requireStaff();
  const admin = createAdminClient();
  const id = str(formData, "document_id");
  if (!id) throw new Error("Missing document.");

  await admin
    .from("member_documents")
    .update({ is_archived: true, is_active: false })
    .eq("id", id);
  await writeAuditLog({
    actorId: actor.id,
    action: "UPDATE",
    tableName: "member_documents",
    recordId: id,
    newData: { is_archived: true },
  });
  revalidatePath("/admin/documents");
}

/** Staff: permanently delete a document and its stored file. */
export async function deleteDocument(formData: FormData) {
  const actor = await requireStaff();
  const admin = createAdminClient();
  const id = str(formData, "document_id");
  if (!id) throw new Error("Missing document.");

  const { data: doc } = await admin
    .from("member_documents")
    .select("storage_path,bucket_id")
    .eq("id", id)
    .maybeSingle();

  if (doc) {
    await admin.storage.from(doc.bucket_id).remove([doc.storage_path]);
  }
  await admin.from("member_documents").delete().eq("id", id);

  await writeAuditLog({
    actorId: actor.id,
    action: "DELETE",
    tableName: "member_documents",
    recordId: id,
  });
  revalidatePath("/admin/documents");
}

/**
 * Create a short-lived signed URL for a document, enforcing access:
 *  - staff may access any document
 *  - members may access only documents they are permitted to see
 * Returns the URL string. Logs the download.
 */
export async function getDocumentSignedUrl(documentId: string): Promise<string> {
  const user = await getAuthedUser();
  if (!user) throw new Error("Not authenticated.");

  const admin = createAdminClient();

  const { data: doc } = await admin
    .from("member_documents")
    .select(
      "id,bucket_id,storage_path,audience,access_status,is_active,is_archived",
    )
    .eq("id", documentId)
    .maybeSingle();

  if (!doc) throw new Error("Document not found.");

  const isStaff =
    user.role === "super_admin" || user.role === "admin" || user.role === "executive";

  let memberId: string | null = null;

  if (!isStaff) {
    if (!doc.is_active || doc.is_archived) {
      throw new Error("This document is not available.");
    }
    // Resolve the member's own record.
    const { data: member } = await admin
      .from("members")
      .select("id,status")
      .eq("profile_id", user.id)
      .maybeSingle();
    if (!member) throw new Error("No member record linked to your account.");
    memberId = member.id;

    let allowed = false;
    if (doc.audience === "all_members") {
      allowed = true;
    } else if (doc.audience === "status_group") {
      allowed = doc.access_status != null && member.status === doc.access_status;
    } else if (doc.audience === "specific") {
      const { data: rule } = await admin
        .from("document_access_rules")
        .select("id")
        .eq("document_id", doc.id)
        .eq("member_id", member.id)
        .maybeSingle();
      allowed = Boolean(rule);
    }
    if (!allowed) throw new Error("You do not have access to this document.");
  }

  const { data: signed, error } = await admin.storage
    .from(doc.bucket_id)
    .createSignedUrl(doc.storage_path, 60 * 5); // 5 minutes

  if (error || !signed?.signedUrl) {
    throw new Error("Could not generate a download link. Please try again.");
  }

  // Log the access (best-effort).
  await admin.from("document_download_logs").insert({
    document_id: doc.id,
    member_id: memberId,
    actor_id: user.id,
    action: "download",
  });

  return signed.signedUrl;
}
