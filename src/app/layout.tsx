import type { Metadata, Viewport } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
  display: "swap",
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
  display: "swap",
});

export const metadata: Metadata = {
  metadataBase: new URL("https://www.gpwccu.com"),
  title: {
    default: "GPWCCU Cooperative Management System",
    template: "%s | GPWCCU",
  },
  description:
    "Secure members’ savings, loans, cash book, receipts, reports and member portal system for Government Printing Workers’ Co-operative Credit Union.",
  applicationName: "GPWCCU Cooperative Management System",
  authors: [{ name: "MoBiz.mu" }],
  creator: "MoBiz.mu",
  publisher: "MoBiz.mu",
  robots: {
    index: false,
    follow: false,
  },
  icons: {
    icon: "/favicon.ico",
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  maximumScale: 1,
  themeColor: "#061528",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      data-scroll-behavior="smooth"
      className={`${geistSans.variable} ${geistMono.variable} h-full scroll-smooth antialiased`}
      suppressHydrationWarning
    >
      <body className="min-h-full bg-slate-50 font-sans text-slate-950">
        <div className="flex min-h-screen flex-col">{children}</div>
      </body>
    </html>
  );
}