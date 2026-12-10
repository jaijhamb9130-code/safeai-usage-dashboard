import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = { title: "Service Operations | SafeAI", description: "Historical service usage and data quality review" };

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="en"><body>{children}</body></html>;
}
