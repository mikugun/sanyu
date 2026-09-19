import type { Metadata } from "next";
import "./globals.css";
import { OfflineShell } from '../components/offline-shell';

export const metadata: Metadata = {
  title: "三余 — 每天一句、一曲、一文",
  description: "每天认真挑好的三样。留一句，听一曲，读一文。",
  other: {
    "codex-preview": "development",
  },
  icons: {
    icon: "/favicon.svg",
    shortcut: "/favicon.svg",
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="zh-CN">
      <body className="antialiased">{children}<OfflineShell/></body>
    </html>
  );
}
