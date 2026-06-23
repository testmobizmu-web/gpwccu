"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  FileText,
  FolderLock,
  Gauge,
  Headphones,
  Landmark,
  PenLine,
  PiggyBank,
  UserRound,
  WalletCards,
} from "lucide-react";

type MemberNavProps = {
  variant?: "sidebar" | "mobile";
};

const navItems = [
  { href: "/portal/dashboard", label: "Dashboard", icon: Gauge },
  { href: "/portal/profile", label: "My Profile", icon: UserRound },
  { href: "/portal/savings", label: "My Savings", icon: PiggyBank },
  { href: "/portal/loans", label: "My Loans", icon: Landmark },
  { href: "/portal/transactions", label: "Transactions", icon: WalletCards },
  { href: "/portal/statements", label: "Statements", icon: FileText },
  { href: "/portal/documents", label: "Documents", icon: FolderLock },
  { href: "/portal/apply-loan", label: "Apply Loan", icon: PenLine },
  { href: "/portal/contact", label: "Contact", icon: Headphones },
];

function isActivePath(pathname: string, href: string) {
  if (href === "/portal/dashboard") {
    return pathname === href;
  }

  return pathname === href || pathname.startsWith(`${href}/`);
}

export function MemberNav({ variant = "sidebar" }: MemberNavProps) {
  const pathname = usePathname();

  if (variant === "mobile") {
    return (
      <nav className="flex gap-2 overflow-x-auto pb-1">
        {navItems.map((item) => {
          const Icon = item.icon;
          const active = isActivePath(pathname, item.href);

          return (
            <Link
              key={item.href}
              href={item.href}
              className={[
                "flex shrink-0 items-center gap-2 rounded-xl px-3 py-2 text-xs font-black transition",
                active
                  ? "bg-[#061528] text-white shadow-sm"
                  : "bg-slate-100 text-slate-700 ring-1 ring-slate-200 hover:bg-slate-200",
              ].join(" ")}
            >
              <Icon className="h-4 w-4" />
              <span>{item.label}</span>
            </Link>
          );
        })}
      </nav>
    );
  }

  return (
    <nav className="flex flex-1 flex-col gap-1 overflow-y-auto px-3 py-3">
      {navItems.map((item) => {
        const Icon = item.icon;
        const active = isActivePath(pathname, item.href);

        return (
          <Link
            key={item.href}
            href={item.href}
            className={[
              "group flex items-center gap-2.5 rounded-xl px-3 py-2 text-[13px] font-bold transition",
              active
                ? "bg-white text-[#061528] shadow-sm"
                : "text-slate-300 hover:bg-white/10 hover:text-white",
            ].join(" ")}
          >
            <Icon
              className={[
                "h-4 w-4 shrink-0 transition",
                active ? "text-sky-600" : "text-slate-400 group-hover:text-white",
              ].join(" ")}
            />
            <span className="truncate">{item.label}</span>
          </Link>
        );
      })}
    </nav>
  );
}

export default MemberNav;
