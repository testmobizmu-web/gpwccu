"use server";

import { createAdminClient } from "@/lib/supabase/admin";
import { requireAdmin, writeAuditLog } from "@/lib/auth/guards";
import {
  provisionAccountsFromBuffer,
  type BatchUploadSummary,
} from "@/lib/imports/account-batch-importer";

export type BatchUploadActionState =
  | { ok: true; summary: BatchUploadSummary }
  | { ok: false; error: string }
  | null;

export async function batchUploadAccounts(
  _prev: BatchUploadActionState,
  formData: FormData,
): Promise<BatchUploadActionState> {
  let actorId: string | null = null;
  try {
    const actor = await requireAdmin();
    actorId = actor.id;

    const file = formData.get("file");
    if (!(file instanceof File) || !file.name.toLowerCase().endsWith(".xlsx")) {
      return { ok: false, error: "Please choose a valid .xlsx file." };
    }

    const arrayBuffer = await file.arrayBuffer();
    const buffer = Buffer.from(arrayBuffer);

    const admin = createAdminClient();
    const summary = await provisionAccountsFromBuffer({ admin, buffer });

    await writeAuditLog({
      actorId,
      action: "BATCH_USER_UPLOAD",
      tableName: "profiles",
      newData: {
        file: file.name,
        totalRows: summary.totalRows,
        created: summary.created,
        updatedProfiles: summary.updatedProfiles,
        linkedMembers: summary.linkedMembers,
        skipped: summary.skipped,
        failed: summary.failed,
      },
    });

    return { ok: true, summary };
  } catch (error) {
    return {
      ok: false,
      error:
        error instanceof Error
          ? error.message
          : "Batch upload failed. Please try again.",
    };
  }
}
