export type AppRole = "super_admin" | "admin" | "executive" | "member";

export type MemberStatus = "active" | "inactive" | "suspended" | "closed";

export type SavingsTransactionType = "deposit" | "withdrawal" | "adjustment";

export type LoanStatus =
  | "pending"
  | "approved"
  | "active"
  | "completed"
  | "rejected"
  | "cancelled"
  | "defaulted";

export type LoanApplicationStatus =
  | "pending"
  | "under_review"
  | "approved"
  | "rejected"
  | "cancelled";

export type CashbookEntryType =
  | "income"
  | "expense"
  | "transfer"
  | "adjustment";

export type ReceiptType =
  | "savings_deposit"
  | "savings_withdrawal"
  | "loan_disbursement"
  | "loan_repayment"
  | "cashbook";
export type DocumentCategory =
  | "statement"
  | "notice"
  | "policy"
  | "receipt"
  | "loan_document"
  | "savings_document"
  | "general";

export type DocumentAudience = "all_members" | "status_group" | "specific";
