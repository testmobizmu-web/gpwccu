import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function formatCurrency(value: number | string | null | undefined) {
  const amount = Number(value ?? 0);

  return new Intl.NumberFormat("en-MU", {
    style: "currency",
    currency: "MUR",
    minimumFractionDigits: 2,
  }).format(amount);
}

export function formatDate(value: string | Date | null | undefined) {
  if (!value) return "—";

  return new Intl.DateTimeFormat("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  }).format(new Date(value));
}

/**
 * Convert a numeric amount to words for official receipts.
 * Returns e.g. "One Thousand Two Hundred Fifty Rupees and 50 Cents Only".
 * Supports values up to billions; designed for Mauritian Rupees (MUR).
 */
export function amountToWords(
  value: number | string | null | undefined,
  currencyLabel = "Rupees",
  subunitLabel = "Cents",
): string {
  const amount = Number(value ?? 0);
  if (!Number.isFinite(amount)) return "Zero";

  const rupees = Math.floor(Math.abs(amount));
  const cents = Math.round((Math.abs(amount) - rupees) * 100);

  const ones = [
    "Zero", "One", "Two", "Three", "Four", "Five", "Six", "Seven", "Eight",
    "Nine", "Ten", "Eleven", "Twelve", "Thirteen", "Fourteen", "Fifteen",
    "Sixteen", "Seventeen", "Eighteen", "Nineteen",
  ];
  const tens = [
    "", "", "Twenty", "Thirty", "Forty", "Fifty", "Sixty", "Seventy",
    "Eighty", "Ninety",
  ];

  const threeDigits = (n: number): string => {
    let str = "";
    if (n >= 100) {
      str += ones[Math.floor(n / 100)] + " Hundred";
      n %= 100;
      if (n > 0) str += " ";
    }
    if (n >= 20) {
      str += tens[Math.floor(n / 10)];
      if (n % 10 > 0) str += " " + ones[n % 10];
    } else if (n > 0) {
      str += ones[n];
    }
    return str;
  };

  const toWords = (n: number): string => {
    if (n === 0) return "Zero";
    const scales = ["", " Thousand", " Million", " Billion"];
    let str = "";
    let scaleIndex = 0;
    while (n > 0) {
      const chunk = n % 1000;
      if (chunk > 0) {
        str = threeDigits(chunk) + scales[scaleIndex] + (str ? " " + str : "");
      }
      n = Math.floor(n / 1000);
      scaleIndex++;
    }
    return str.trim();
  };

  const sign = amount < 0 ? "Minus " : "";
  const rupeeWords = `${sign}${toWords(rupees)} ${currencyLabel}`;
  const centWords = cents > 0 ? ` and ${cents} ${subunitLabel}` : "";
  return `${rupeeWords}${centWords} Only`;
}
