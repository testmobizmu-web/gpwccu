import type { ReactNode, ElementType } from "react";
import { cn } from "@/lib/utils";

/* ============================================================================
 * GPWCCU shared UI primitives — compact enterprise design system.
 *
 * Server components (no "use client") so they add zero JS to the client bundle.
 * Design language: dark navy (#061528), sky accents, soft-grey surfaces,
 * tight rounded-xl/2xl cards, executive typography, compact spacing.
 * ========================================================================== */

/* ----------------------------------- Card ---------------------------------- */

export function Card({
  children,
  className,
  as: Tag = "div",
  padded = true,
}: {
  children: ReactNode;
  className?: string;
  as?: ElementType;
  padded?: boolean;
}) {
  return (
    <Tag
      className={cn(
        "rounded-2xl border border-slate-200 bg-white shadow-[0_1px_2px_rgba(15,23,42,0.04),0_8px_24px_rgba(15,23,42,0.04)]",
        padded && "p-5",
        className,
      )}
    >
      {children}
    </Tag>
  );
}

/** A titled content card with optional header action. */
export function DataCard({
  title,
  subtitle,
  action,
  icon: Icon,
  children,
  className,
  bodyClassName,
}: {
  title?: string;
  subtitle?: string;
  action?: ReactNode;
  icon?: ElementType;
  children: ReactNode;
  className?: string;
  bodyClassName?: string;
}) {
  return (
    <section
      className={cn(
        "rounded-2xl border border-slate-200 bg-white shadow-[0_1px_2px_rgba(15,23,42,0.04),0_8px_24px_rgba(15,23,42,0.04)]",
        className,
      )}
    >
      {(title || action) && (
        <header className="flex items-center justify-between gap-3 border-b border-slate-100 px-5 py-3.5">
          <div className="flex min-w-0 items-center gap-2.5">
            {Icon ? (
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-sky-50 text-sky-600">
                <Icon className="h-4 w-4" />
              </span>
            ) : null}
            <div className="min-w-0">
              {title ? (
                <h2 className="truncate text-sm font-bold tracking-tight text-[#061528]">
                  {title}
                </h2>
              ) : null}
              {subtitle ? (
                <p className="truncate text-xs text-slate-500">{subtitle}</p>
              ) : null}
            </div>
          </div>
          {action ? <div className="shrink-0">{action}</div> : null}
        </header>
      )}
      <div className={cn("p-5", bodyClassName)}>{children}</div>
    </section>
  );
}

/* --------------------------------- PageHeader ------------------------------ */

export function PageHeader({
  eyebrow,
  title,
  description,
  actions,
}: {
  eyebrow?: string;
  title: string;
  description?: string;
  actions?: ReactNode;
}) {
  return (
    <header className="mb-5 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
      <div className="min-w-0">
        {eyebrow ? (
          <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-sky-600">
            {eyebrow}
          </p>
        ) : null}
        <h1 className="mt-0.5 text-xl font-extrabold tracking-tight text-[#061528] sm:text-2xl">
          {title}
        </h1>
        {description ? (
          <p className="mt-1 max-w-2xl text-sm text-slate-500">{description}</p>
        ) : null}
      </div>
      {actions ? (
        <div className="flex shrink-0 flex-wrap items-center gap-2">{actions}</div>
      ) : null}
    </header>
  );
}

/* ---------------------------------- StatCard ------------------------------- */

const statTone: Record<string, string> = {
  navy: "bg-[#061528] text-sky-300",
  sky: "bg-sky-50 text-sky-600",
  emerald: "bg-emerald-50 text-emerald-600",
  amber: "bg-amber-50 text-amber-600",
  rose: "bg-rose-50 text-rose-600",
  violet: "bg-violet-50 text-violet-600",
};

export function StatCard({
  label,
  value,
  hint,
  icon: Icon,
  tone = "sky",
}: {
  label: string;
  value: ReactNode;
  hint?: string;
  icon?: ElementType;
  tone?: "navy" | "sky" | "emerald" | "amber" | "rose" | "violet";
}) {
  return (
    <div className="flex items-center gap-3 rounded-2xl border border-slate-200 bg-white px-4 py-3.5 shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
      {Icon ? (
        <span
          className={cn(
            "flex h-9 w-9 shrink-0 items-center justify-center rounded-xl",
            statTone[tone],
          )}
          aria-hidden="true"
        >
          <Icon className="h-4 w-4" />
        </span>
      ) : null}
      <div className="min-w-0">
        <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
          {label}
        </p>
        <p className="truncate text-lg font-extrabold leading-tight tracking-tight text-[#061528]">
          {value}
        </p>
        {hint ? <p className="truncate text-[11px] text-slate-400">{hint}</p> : null}
      </div>
    </div>
  );
}

/* ----------------------------------- Badge --------------------------------- */

type BadgeTone =
  | "navy"
  | "sky"
  | "emerald"
  | "amber"
  | "rose"
  | "slate"
  | "violet";

const badgeTones: Record<BadgeTone, string> = {
  navy: "bg-[#061528] text-white",
  sky: "bg-sky-50 text-sky-700 ring-1 ring-sky-100",
  emerald: "bg-emerald-50 text-emerald-700 ring-1 ring-emerald-100",
  amber: "bg-amber-50 text-amber-700 ring-1 ring-amber-100",
  rose: "bg-rose-50 text-rose-700 ring-1 ring-rose-100",
  slate: "bg-slate-100 text-slate-600 ring-1 ring-slate-200",
  violet: "bg-violet-50 text-violet-700 ring-1 ring-violet-100",
};

export function Badge({
  children,
  tone = "slate",
  className,
}: {
  children: ReactNode;
  tone?: BadgeTone;
  className?: string;
}) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-bold tracking-wide",
        badgeTones[tone],
        className,
      )}
    >
      {children}
    </span>
  );
}

/** Maps common status strings to a sensible badge tone. */
export function StatusBadge({ status }: { status: string }) {
  const key = (status || "").toLowerCase();
  const tone: BadgeTone =
    ["active", "approved", "completed", "paid"].includes(key)
      ? "emerald"
      : ["pending", "under_review", "processing"].includes(key)
        ? "amber"
        : ["suspended", "defaulted", "failed", "overdue"].includes(key)
          ? "rose"
          : ["rejected", "cancelled", "closed", "inactive", "archived"].includes(
                key,
              )
            ? "slate"
            : "sky";

  return (
    <Badge tone={tone} className="uppercase">
      {(status || "").replace(/_/g, " ")}
    </Badge>
  );
}

/* --------------------------------- Buttons --------------------------------- */

export function buttonClass(
  variant: "primary" | "secondary" | "ghost" | "danger" = "primary",
  size: "sm" | "md" = "md",
  className?: string,
) {
  const base =
    "inline-flex items-center justify-center gap-1.5 rounded-xl font-semibold transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400 focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-60";
  const sizes = {
    sm: "px-3 py-1.5 text-xs",
    md: "px-4 py-2.5 text-sm",
  };
  const variants = {
    primary: "bg-[#061528] text-white shadow-sm hover:bg-[#0b1f3a]",
    secondary:
      "border border-slate-200 bg-white text-[#061528] shadow-sm hover:bg-slate-50",
    ghost: "text-[#061528] hover:bg-slate-100",
    danger: "bg-rose-600 text-white shadow-sm hover:bg-rose-700",
  };
  return cn(base, sizes[size], variants[variant], className);
}

/** Anchor styled as a button. */
export function ActionButton({
  href,
  children,
  variant = "primary",
  size = "md",
  icon: Icon,
  className,
}: {
  href: string;
  children: ReactNode;
  variant?: "primary" | "secondary" | "ghost" | "danger";
  size?: "sm" | "md";
  icon?: ElementType;
  className?: string;
}) {
  return (
    <a href={href} className={buttonClass(variant, size, className)}>
      {Icon ? <Icon className="h-4 w-4" /> : null}
      {children}
    </a>
  );
}

/* -------------------------------- EmptyState ------------------------------- */

export function EmptyState({
  icon: Icon,
  title,
  description,
  action,
}: {
  icon?: ElementType;
  title: string;
  description?: string;
  action?: ReactNode;
}) {
  return (
    <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-slate-300 bg-slate-50/60 px-6 py-10 text-center">
      {Icon ? (
        <span className="mb-3 flex h-11 w-11 items-center justify-center rounded-xl bg-white text-sky-600 shadow-sm">
          <Icon className="h-5 w-5" />
        </span>
      ) : null}
      <p className="text-sm font-bold text-[#061528]">{title}</p>
      {description ? (
        <p className="mt-1 max-w-sm text-xs text-slate-500">{description}</p>
      ) : null}
      {action ? <div className="mt-4">{action}</div> : null}
    </div>
  );
}

/* ------------------------------- FormSection ------------------------------- */

export function FormSection({
  title,
  description,
  children,
  className,
}: {
  title?: string;
  description?: string;
  children: ReactNode;
  className?: string;
}) {
  return (
    <div className={cn("space-y-3", className)}>
      {(title || description) && (
        <div>
          {title ? (
            <h3 className="text-sm font-bold text-[#061528]">{title}</h3>
          ) : null}
          {description ? (
            <p className="text-xs text-slate-500">{description}</p>
          ) : null}
        </div>
      )}
      {children}
    </div>
  );
}

/** Label + input wrapper with consistent compact styling. */
export function Field({
  label,
  htmlFor,
  required,
  hint,
  children,
}: {
  label: string;
  htmlFor?: string;
  required?: boolean;
  hint?: string;
  children: ReactNode;
}) {
  return (
    <div className="space-y-1">
      <label
        htmlFor={htmlFor}
        className="block text-xs font-semibold text-slate-600"
      >
        {label}
        {required ? <span className="ml-0.5 text-rose-500">*</span> : null}
      </label>
      {children}
      {hint ? <p className="text-[11px] text-slate-400">{hint}</p> : null}
    </div>
  );
}

/** Shared input/select/textarea class for consistent forms. */
export const inputClass =
  "w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-[#061528] shadow-sm transition placeholder:text-slate-400 focus:border-sky-400 focus:outline-none focus:ring-2 focus:ring-sky-100";

/* ------------------------------- CompactTable ------------------------------ */

export function CompactTable({
  head,
  children,
  className,
}: {
  head: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  return (
    <div className={cn("overflow-x-auto", className)}>
      <table className="w-full min-w-full border-collapse text-sm">
        <thead>
          <tr className="border-b border-slate-200 text-left text-[11px] font-bold uppercase tracking-wide text-slate-500">
            {head}
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100">{children}</tbody>
      </table>
    </div>
  );
}

export function Th({
  children,
  className,
  align = "left",
}: {
  children?: ReactNode;
  className?: string;
  align?: "left" | "right" | "center";
}) {
  return (
    <th
      className={cn(
        "px-3 py-2.5 font-bold",
        align === "right" && "text-right",
        align === "center" && "text-center",
        className,
      )}
    >
      {children}
    </th>
  );
}

export function Td({
  children,
  className,
  align = "left",
}: {
  children?: ReactNode;
  className?: string;
  align?: "left" | "right" | "center";
}) {
  return (
    <td
      className={cn(
        "px-3 py-2.5 text-slate-700",
        align === "right" && "text-right tabular-nums",
        align === "center" && "text-center",
        className,
      )}
    >
      {children}
    </td>
  );
}

/* ------------------------------ MobileCardList ----------------------------- */
/* A responsive helper: render a table on md+ and stacked cards on mobile.    */

export function MobileCardList({
  children,
  className,
}: {
  children: ReactNode;
  className?: string;
}) {
  return (
    <div className={cn("space-y-2.5 md:hidden", className)}>{children}</div>
  );
}

export function MobileRow({
  title,
  badge,
  rows,
  href,
}: {
  title: ReactNode;
  badge?: ReactNode;
  rows: { label: string; value: ReactNode }[];
  href?: string;
}) {
  const inner = (
    <>
      <div className="flex items-center justify-between gap-2">
        <p className="truncate text-sm font-bold text-[#061528]">{title}</p>
        {badge}
      </div>
      <dl className="mt-2 grid grid-cols-2 gap-x-3 gap-y-1.5">
        {rows.map((r) => (
          <div key={r.label} className="min-w-0">
            <dt className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">
              {r.label}
            </dt>
            <dd className="truncate text-xs font-medium text-slate-700">
              {r.value}
            </dd>
          </div>
        ))}
      </dl>
    </>
  );

  const cls =
    "block rounded-2xl border border-slate-200 bg-white p-4 shadow-[0_1px_2px_rgba(15,23,42,0.04)]";
  return href ? (
    <a href={href} className={cn(cls, "transition hover:border-sky-200")}>
      {inner}
    </a>
  ) : (
    <div className={cls}>{inner}</div>
  );
}

/* -------------------------------- SectionTitle ----------------------------- */

export function SectionTitle({
  children,
  count,
}: {
  children: ReactNode;
  count?: number;
}) {
  return (
    <div className="mb-3 flex items-center justify-between">
      <h2 className="text-sm font-bold tracking-tight text-[#061528]">
        {children}
      </h2>
      {typeof count === "number" ? (
        <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-bold text-slate-500">
          {count}
        </span>
      ) : null}
    </div>
  );
}
