import type { Metadata } from "next";
import { Outfit } from "next/font/google";
import "./globals.css";

const outfit = Outfit({ variable: "--font-outfit", subsets: ["latin"] });
export const metadata: Metadata = { title: "SparkupReach Worktrack", description: "Daily hours and work done, by project" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return <html lang="en" className={`${outfit.variable} antialiased`}><body>{children}</body></html>;
}
