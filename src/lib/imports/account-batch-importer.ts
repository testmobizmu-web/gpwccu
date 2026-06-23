import * as XLSX from "xlsx";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/types/database";

/**
 * Member/User account batch provisioning.
 *
 * SECURITY: This module creates Supabase Auth users using the service-role
 * admin client. It must only be invoked from a server action that has already
 * verified the caller is super_admin / admin. Plaintext passwords are NEVER
 * written to the database — they are passed only to Supabase Auth at creation
 * time. Auto-generated passwords are returned to the caller for a one-time
 * display in the result report and are never persisted.
 */

type AdminClient = SupabaseClient<Database>;

export type BatchRowResult = {
  row: number;
  memberNo: string | null;
  fullName: string | null;
  email: string | null;
  outcome: "created" | "updated" | "skipped" | "failed";
  /** Only populated when a password was auto-generated for a newly created user. */
  generatedPassword?: string;
  profileLinked: boolean;
  memberLinked: boolean;
  message: string;
};

export type BatchUploadSummary = {
  totalRows: number;
  created: number;
  updatedProfiles: number;
  linkedMembers: number;
  skipped: number;
  failed: number;
  results: BatchRowResult[];
};

type RawRow = Record<string, unknown>;

function pick(row: RawRow, keys: string[]): string | null {
  for (const key of Object.keys(row)) {
    const norm = key.trim().toLowerCase().replace(/\s+/g, "_");
    if (keys.includes(norm)) {
      const value = row[key];
      if (value === null || value === undefined) return null;
      const str = String(value).trim();
      return str === "" ? null : str;
    }
  }
  return null;
}

function truthy(value: string | null): boolean {
  if (!value) return false;
  return ["1", "true", "yes", "y", "auto", "auto_generate", "generate"].includes(
    value.toLowerCase(),
  );
}

/** Generate a reasonably strong temporary password. */
function generatePassword(): string {
  const upper = "ABCDEFGHJKLMNPQRSTUVWXYZ";
  const lower = "abcdefghijkmnpqrstuvwxyz";
  const digits = "23456789";
  const symbols = "!@#$%*";
  const all = upper + lower + digits + symbols;
  const pickFrom = (set: string) => set[Math.floor(Math.random() * set.length)];
  let pwd =
    pickFrom(upper) + pickFrom(lower) + pickFrom(digits) + pickFrom(symbols);
  for (let i = 0; i < 8; i += 1) pwd += pickFrom(all);
  // shuffle
  return pwd
    .split("")
    .sort(() => Math.random() - 0.5)
    .join("");
}

function isValidEmail(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

/**
 * Parse the uploaded workbook into normalized account rows.
 * Recognized columns (case/space-insensitive): member_no, full_name, email,
 * phone, temporary_password, auto_generate_password, status, address,
 * national_id.
 */
export function parseAccountWorkbook(buffer: Buffer): {
  rows: {
    rowNumber: number;
    memberNo: string | null;
    fullName: string | null;
    email: string | null;
    phone: string | null;
    temporaryPassword: string | null;
    autoGenerate: boolean;
    status: string | null;
    address: string | null;
    nationalId: string | null;
  }[];
} {
  const workbook = XLSX.read(buffer, { type: "buffer" });
  const firstSheet = workbook.Sheets[workbook.SheetNames[0]];
  const raw = XLSX.utils.sheet_to_json<RawRow>(firstSheet, { defval: null });

  const rows = raw.map((row, index) => {
    const autoCol = pick(row, ["auto_generate_password", "auto_generate", "autogenerate"]);
    return {
      rowNumber: index + 2, // +2: header row is row 1, data starts at row 2
      memberNo: pick(row, ["member_no", "member_number", "memberno"]),
      fullName: pick(row, ["full_name", "name", "fullname"]),
      email: pick(row, ["email", "email_address"]),
      phone: pick(row, ["phone", "telephone", "mobile", "phone_number"]),
      temporaryPassword: pick(row, ["temporary_password", "temp_password", "password"]),
      autoGenerate: truthy(autoCol),
      status: pick(row, ["status"]),
      address: pick(row, ["address"]),
      nationalId: pick(row, ["national_id", "nic", "id_number"]),
    };
  });

  return { rows };
}

/**
 * Provision accounts from a parsed workbook. Creates auth users + profiles and
 * links them to members where a matching member_no exists.
 */
export async function provisionAccountsFromBuffer(params: {
  admin: AdminClient;
  buffer: Buffer;
}): Promise<BatchUploadSummary> {
  const { admin, buffer } = params;
  const { rows } = parseAccountWorkbook(buffer);

  const results: BatchRowResult[] = [];
  let created = 0;
  let updatedProfiles = 0;
  let linkedMembers = 0;
  let skipped = 0;
  let failed = 0;

  for (const row of rows) {
    const base: BatchRowResult = {
      row: row.rowNumber,
      memberNo: row.memberNo,
      fullName: row.fullName,
      email: row.email,
      outcome: "failed",
      profileLinked: false,
      memberLinked: false,
      message: "",
    };

    // Skip fully empty rows.
    if (!row.email && !row.fullName && !row.memberNo) {
      continue;
    }

    if (!row.email || !isValidEmail(row.email)) {
      failed += 1;
      results.push({ ...base, outcome: "failed", message: "Missing or invalid email." });
      continue;
    }
    if (!row.fullName) {
      failed += 1;
      results.push({ ...base, outcome: "failed", message: "Missing full name." });
      continue;
    }

    const email = row.email.toLowerCase();

    try {
      // Does a profile already exist for this email?
      const { data: existingProfile } = await admin
        .from("profiles")
        .select("id,full_name")
        .eq("email", email)
        .maybeSingle();

      let userId = existingProfile?.id ?? null;
      let generatedPassword: string | undefined;
      let didCreate = false;

      if (!userId) {
        // Determine the password: explicit temp password, or auto-generate.
        let password = row.temporaryPassword;
        if (!password && row.autoGenerate) {
          password = generatePassword();
          generatedPassword = password;
        }
        if (!password) {
          skipped += 1;
          results.push({
            ...base,
            outcome: "skipped",
            message:
              "No password provided and auto_generate_password not set. Account not created.",
          });
          continue;
        }

        const { data: createdUser, error: createError } =
          await admin.auth.admin.createUser({
            email,
            password,
            email_confirm: true,
            user_metadata: { full_name: row.fullName },
          });

        if (createError || !createdUser?.user) {
          failed += 1;
          results.push({
            ...base,
            outcome: "failed",
            message: createError?.message ?? "Failed to create auth user.",
          });
          continue;
        }

        userId = createdUser.user.id;
        didCreate = true;
      }

      // Upsert the profile (role = member). Never store the password.
      const profilePayload = {
        id: userId,
        full_name: row.fullName,
        email,
        phone: row.phone,
        role: "member" as const,
        is_active: (row.status ?? "active").toLowerCase() !== "inactive",
      };

      const { error: profileError } = await admin
        .from("profiles")
        .upsert(profilePayload, { onConflict: "id" });

      if (profileError) {
        failed += 1;
        results.push({
          ...base,
          outcome: "failed",
          message: `User exists but profile failed: ${profileError.message}`,
          generatedPassword,
        });
        continue;
      }

      let memberLinked = false;
      // Link to a member record by member_no when present.
      if (row.memberNo) {
        const { data: member } = await admin
          .from("members")
          .select("id,profile_id")
          .eq("member_no", row.memberNo)
          .maybeSingle();

        if (member) {
          const { error: linkError } = await admin
            .from("members")
            .update({ profile_id: userId })
            .eq("id", member.id);
          if (!linkError) {
            memberLinked = true;
            linkedMembers += 1;
          }
        }
      }

      if (didCreate) {
        created += 1;
      } else {
        updatedProfiles += 1;
      }

      results.push({
        ...base,
        outcome: didCreate ? "created" : "updated",
        generatedPassword,
        profileLinked: true,
        memberLinked,
        message: didCreate
          ? memberLinked
            ? "User created, profile saved, member linked."
            : "User created and profile saved."
          : memberLinked
            ? "Existing user; profile updated, member linked."
            : "Existing user; profile updated.",
      });
    } catch (error) {
      failed += 1;
      results.push({
        ...base,
        outcome: "failed",
        message: error instanceof Error ? error.message : "Unexpected error.",
      });
    }
  }

  const totalRows = results.length;

  return {
    totalRows,
    created,
    updatedProfiles,
    linkedMembers,
    skipped,
    failed,
    results,
  };
}
