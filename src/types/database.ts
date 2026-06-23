/**
 * Database types for the GPWCCU Cooperative Management System.
 *
 * This file mirrors the shape produced by `supabase gen types typescript`.
 * It is hand-maintained to match `supabase/migrations/0001_initial_schema.sql`.
 * When the schema changes, regenerate with:
 *
 *   supabase gen types typescript --project-id <id> --schema public > src/types/database.ts
 *
 * Until the Supabase CLI is wired up, keep this file in sync with the migration.
 */

import type {
  AppRole,
  MemberStatus,
  SavingsTransactionType,
  LoanStatus,
  LoanApplicationStatus,
  CashbookEntryType,
  ReceiptType,
  DocumentCategory,
  DocumentAudience,
} from "@/types/app";

export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[];

/** A single foreign-key relationship, matching Supabase's GenericRelationship. */
type Rel<
  Column extends string,
  Ref extends string,
  RefCol extends string = "id",
> = {
  foreignKeyName: string;
  columns: [Column];
  isOneToOne: false;
  referencedRelation: Ref;
  referencedColumns: [RefCol];
};

/** Helper: a table definition with Row / Insert / Update / Relationships shapes.
 *  `Relationships` declares foreign keys so PostgREST embedded selects
 *  (e.g. `members(...)`) resolve to typed results instead of SelectQueryError. */
type TableDef<Row, Insert, Update, Relationships extends readonly unknown[] = []> = {
  Row: Row;
  Insert: Insert;
  Update: Update;
  Relationships: Relationships;
}

/* ────────────────────────────── Row types ────────────────────────────── */

export type ProfileRow = {
  id: string;
  full_name: string;
  email: string | null;
  phone: string | null;
  role: AppRole;
  is_active: boolean;
  last_login_at: string | null;
  created_at: string;
}

export type MemberRow = {
  id: string;
  profile_id: string | null;
  member_no: string;
  full_name: string;
  national_id: string | null;
  address: string | null;
  telephone: string | null;
  email: string | null;
  beneficiary_name: string | null;
  beneficiary_relationship: string | null;
  beneficiary_phone: string | null;
  beneficiary_address: string | null;
  status: MemberStatus;
  joined_at: string | null;
  notes: string | null;
  created_by: string | null;
  updated_by: string | null;
  created_at: string;
  updated_at: string;
}

export type SavingsTransactionRow = {
  id: string;
  member_id: string;
  transaction_no: string;
  type: SavingsTransactionType;
  amount: number;
  transaction_date: string;
  description: string | null;
  reference_no: string | null;
  created_by: string | null;
  created_at: string;
}

export type LoanRow = {
  id: string;
  loan_no: string;
  member_id: string;
  principal_amount: number;
  interest_rate: number;
  repayment_months: number;
  start_date: string | null;
  expected_end_date: string | null;
  status: LoanStatus;
  notes: string | null;
  approved_by: string | null;
  created_by: string | null;
  application_id: string | null;
  created_at: string;
}

export type LoanRepaymentRow = {
  id: string;
  repayment_no: string;
  loan_id: string;
  member_id: string;
  amount: number;
  repayment_date: string;
  description: string | null;
  reference_no: string | null;
  created_by: string | null;
  created_at: string;
}

export type LoanApplicationRow = {
  id: string;
  application_no: string;
  member_id: string;
  requested_amount: number;
  eligible_amount_at_application: number | null;
  repayment_months: number | null;
  purpose: string | null;
  status: LoanApplicationStatus;
  review_notes: string | null;
  reviewed_at: string | null;
  reviewed_by: string | null;
  created_at: string;
}

export type CashbookEntryRow = {
  id: string;
  entry_no: string;
  entry_type: CashbookEntryType;
  entry_date: string;
  category: string | null;
  description: string | null;
  debit: number;
  credit: number;
  reference_no: string | null;
  created_by: string | null;
  created_at: string;
}

export type ReceiptRow = {
  id: string;
  receipt_no: string;
  receipt_type: ReceiptType;
  amount: number;
  issued_date: string;
  notes: string | null;
  member_id: string | null;
  savings_transaction_id: string | null;
  loan_repayment_id: string | null;
  loan_id: string | null;
  cashbook_entry_id: string | null;
  issued_by: string | null;
  created_at: string;
}

export type LoanPaymentScheduleRow = {
  id: string;
  loan_id: string;
  installment_no: number;
  due_date: string;
  expected_amount: number;
  paid_amount: number;
  is_paid: boolean;
  created_at: string;
}

export type AuditLogRow = {
  id: string;
  actor_id: string | null;
  action: string;
  table_name: string;
  record_id: string | null;
  old_data: Json | null;
  new_data: Json | null;
  ip_address: string | null;
  user_agent: string | null;
  created_at: string;
}

export type MemberDocumentRow = {
  id: string;
  title: string;
  description: string | null;
  category: DocumentCategory;
  bucket_id: string;
  storage_path: string;
  file_name: string;
  mime_type: string | null;
  file_size: number | null;
  audience: DocumentAudience;
  access_status: MemberStatus | null;
  is_active: boolean;
  is_archived: boolean;
  uploaded_by: string | null;
  created_at: string;
  updated_at: string;
}

export type DocumentAccessRuleRow = {
  id: string;
  document_id: string;
  member_id: string;
  created_at: string;
}

export type DocumentDownloadLogRow = {
  id: string;
  document_id: string;
  member_id: string | null;
  actor_id: string | null;
  action: string;
  created_at: string;
}

export type SystemSettingsRow = {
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
  updated_at: string;
  updated_by: string | null;
}

export type ShareTransactionRow = {
  id: string;
  member_id: string;
  transaction_no: string;
  transaction_date: string | null;
  cash_book_no: string | null;
  shares_purchased: number;
  shares_withdrawn: number;
  balance_shares: number;
  source_file: string | null;
  created_at: string;
}

export type ExcelImportRow = {
  id: string;
  member_id: string | null;
  member_no: string | null;
  member_name: string | null;
  source_file: string | null;
  excel_row: number | null;
  row_data: Json | null;
  imported_at: string;
}

export type ImportBatchRow = {
  id: string;
  batch_name: string | null;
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
}

export type ImportFileLogRow = {
  id: string;
  batch_id: string | null;
  source_file: string | null;
  last_source_file: string | null;
  member_no: string | null;
  member_name: string | null;
  status: string;
  savings_count: number;
  repayment_count: number;
  share_count: number;
  raw_count: number;
  error_message: string | null;
  import_count: number;
  imported_at: string;
  last_imported_at: string | null;
}

/* ──────────────────────── Insert / Update helpers ─────────────────────── */
/* Inserts: server-generated / defaulted columns are optional.              */
/* Implemented as a single flat mapped type (not an intersection) so the     */
/* result satisfies the Supabase GenericTable `Record<string, unknown>`      */
/* contract — an `Omit & Partial` intersection does not.                     */

type WithGenerated<Row, Generated extends keyof Row> = {
  [K in keyof Row as K extends Generated ? never : K]: Row[K];
} & {
  [K in Generated]?: Row[K];
} extends infer R
  ? { [K in keyof R]: R[K] }
  : never;

type ProfileInsert = WithGenerated<
  ProfileRow,
  "created_at" | "email" | "phone" | "role" | "is_active" | "last_login_at"
>;
type MemberInsert = WithGenerated<
  MemberRow,
  | "id"
  | "created_at"
  | "updated_at"
  | "status"
  | "profile_id"
  | "national_id"
  | "address"
  | "telephone"
  | "email"
  | "beneficiary_name"
  | "beneficiary_relationship"
  | "beneficiary_phone"
  | "beneficiary_address"
  | "joined_at"
  | "notes"
  | "created_by"
  | "updated_by"
>;
type SavingsInsert = WithGenerated<
  SavingsTransactionRow,
  "id" | "created_at" | "description" | "reference_no" | "created_by"
>;
type LoanInsert = WithGenerated<
  LoanRow,
  | "id"
  | "created_at"
  | "status"
  | "interest_rate"
  | "repayment_months"
  | "start_date"
  | "expected_end_date"
  | "notes"
  | "approved_by"
  | "created_by"
  | "application_id"
>;
type LoanRepaymentInsert = WithGenerated<
  LoanRepaymentRow,
  "id" | "created_at" | "description" | "reference_no" | "created_by"
>;
type LoanApplicationInsert = WithGenerated<
  LoanApplicationRow,
  | "id"
  | "created_at"
  | "status"
  | "eligible_amount_at_application"
  | "repayment_months"
  | "purpose"
  | "review_notes"
  | "reviewed_at"
  | "reviewed_by"
>;
type CashbookInsert = WithGenerated<
  CashbookEntryRow,
  | "id"
  | "created_at"
  | "category"
  | "description"
  | "debit"
  | "credit"
  | "reference_no"
  | "created_by"
>;
type ReceiptInsert = WithGenerated<
  ReceiptRow,
  | "id"
  | "created_at"
  | "issued_date"
  | "notes"
  | "member_id"
  | "savings_transaction_id"
  | "loan_repayment_id"
  | "loan_id"
  | "cashbook_entry_id"
  | "issued_by"
>;
type LoanPaymentScheduleInsert = WithGenerated<
  LoanPaymentScheduleRow,
  "id" | "created_at" | "paid_amount" | "is_paid"
>;
type MemberDocumentInsert = WithGenerated<
  MemberDocumentRow,
  | "id"
  | "created_at"
  | "updated_at"
  | "description"
  | "category"
  | "bucket_id"
  | "mime_type"
  | "file_size"
  | "audience"
  | "access_status"
  | "is_active"
  | "is_archived"
  | "uploaded_by"
>;
type DocumentAccessRuleInsert = WithGenerated<
  DocumentAccessRuleRow,
  "id" | "created_at"
>;
type DocumentDownloadLogInsert = WithGenerated<
  DocumentDownloadLogRow,
  "id" | "created_at" | "member_id" | "actor_id" | "action"
>;
type AuditLogInsert = WithGenerated<
  AuditLogRow,
  | "id"
  | "created_at"
  | "actor_id"
  | "record_id"
  | "old_data"
  | "new_data"
  | "ip_address"
  | "user_agent"
>;
type SystemSettingsInsert = WithGenerated<
  SystemSettingsRow,
  | "id"
  | "updated_at"
  | "updated_by"
  | "organization_address"
  | "organization_phone"
  | "organization_email"
  | "loan_multiplier"
  | "currency_code"
  | "receipt_prefix"
  | "savings_prefix"
  | "withdrawal_prefix"
  | "loan_prefix"
  | "repayment_prefix"
  | "application_prefix"
  | "cashbook_prefix"
>;
type ShareInsert = WithGenerated<
  ShareTransactionRow,
  | "id"
  | "created_at"
  | "transaction_date"
  | "cash_book_no"
  | "shares_purchased"
  | "shares_withdrawn"
  | "balance_shares"
  | "source_file"
>;
type ExcelImportInsert = WithGenerated<
  ExcelImportRow,
  | "id"
  | "imported_at"
  | "member_id"
  | "member_no"
  | "member_name"
  | "source_file"
  | "excel_row"
  | "row_data"
>;
type ImportBatchInsert = WithGenerated<
  ImportBatchRow,
  | "id"
  | "started_at"
  | "status"
  | "batch_name"
  | "source_folder"
  | "total_files"
  | "imported_files"
  | "skipped_files"
  | "failed_files"
  | "total_savings"
  | "total_repayments"
  | "total_shares"
  | "total_raw_rows"
  | "completed_at"
>;
type ImportFileLogInsert = WithGenerated<
  ImportFileLogRow,
  | "id"
  | "imported_at"
  | "batch_id"
  | "source_file"
  | "last_source_file"
  | "member_no"
  | "member_name"
  | "status"
  | "savings_count"
  | "repayment_count"
  | "share_count"
  | "raw_count"
  | "error_message"
  | "import_count"
  | "last_imported_at"
>;

/* ──────────────────────────── Database schema ─────────────────────────── */

export type Database = {
  public: {
    Tables: {
      profiles: TableDef<ProfileRow, ProfileInsert, Partial<ProfileRow>>;
      members: TableDef<MemberRow, MemberInsert, Partial<MemberRow>>;
      savings_transactions: TableDef<
        SavingsTransactionRow,
        SavingsInsert,
        Partial<SavingsTransactionRow>,
        [Rel<"member_id", "members">]
      >;
      loans: TableDef<
        LoanRow,
        LoanInsert,
        Partial<LoanRow>,
        [Rel<"member_id", "members">]
      >;
      loan_repayments: TableDef<
        LoanRepaymentRow,
        LoanRepaymentInsert,
        Partial<LoanRepaymentRow>,
        [Rel<"loan_id", "loans">, Rel<"member_id", "members">]
      >;
      loan_applications: TableDef<
        LoanApplicationRow,
        LoanApplicationInsert,
        Partial<LoanApplicationRow>,
        [Rel<"member_id", "members">]
      >;
      cashbook_entries: TableDef<
        CashbookEntryRow,
        CashbookInsert,
        Partial<CashbookEntryRow>
      >;
      receipts: TableDef<
        ReceiptRow,
        ReceiptInsert,
        Partial<ReceiptRow>,
        [
          Rel<"member_id", "members">,
          Rel<"savings_transaction_id", "savings_transactions">,
          Rel<"loan_repayment_id", "loan_repayments">,
          Rel<"loan_id", "loans">,
          Rel<"cashbook_entry_id", "cashbook_entries">,
        ]
      >;
      loan_payment_schedules: TableDef<
        LoanPaymentScheduleRow,
        LoanPaymentScheduleInsert,
        Partial<LoanPaymentScheduleRow>,
        [Rel<"loan_id", "loans">]
      >;
      audit_logs: TableDef<
        AuditLogRow,
        AuditLogInsert,
        Partial<AuditLogRow>,
        [Rel<"actor_id", "profiles">]
      >;
      member_documents: TableDef<
        MemberDocumentRow,
        MemberDocumentInsert,
        Partial<MemberDocumentRow>,
        [Rel<"uploaded_by", "profiles">]
      >;
      document_access_rules: TableDef<
        DocumentAccessRuleRow,
        DocumentAccessRuleInsert,
        Partial<DocumentAccessRuleRow>,
        [Rel<"document_id", "member_documents">, Rel<"member_id", "members">]
      >;
      document_download_logs: TableDef<
        DocumentDownloadLogRow,
        DocumentDownloadLogInsert,
        Partial<DocumentDownloadLogRow>,
        [Rel<"document_id", "member_documents">, Rel<"member_id", "members">]
      >;
      system_settings: TableDef<
        SystemSettingsRow,
        SystemSettingsInsert,
        Partial<SystemSettingsRow>
      >;
      share_transactions: TableDef<
        ShareTransactionRow,
        ShareInsert,
        Partial<ShareTransactionRow>
      >;
      excel_import_rows: TableDef<
        ExcelImportRow,
        ExcelImportInsert,
        Partial<ExcelImportRow>
      >;
      import_batches: TableDef<
        ImportBatchRow,
        ImportBatchInsert,
        Partial<ImportBatchRow>
      >;
      import_file_logs: TableDef<
        ImportFileLogRow,
        ImportFileLogInsert,
        Partial<ImportFileLogRow>
      >;
    };
    Views: {
      [_ in never]: never;
    };
    Functions: {
      [_ in never]: never;
    };
    Enums: {
      app_role: AppRole;
      member_status: MemberStatus;
      savings_transaction_type: SavingsTransactionType;
      loan_status: LoanStatus;
      loan_application_status: LoanApplicationStatus;
      cashbook_entry_type: CashbookEntryType;
      receipt_type: ReceiptType;
    };
    CompositeTypes: {
      [_ in never]: never;
    };
  };
}
