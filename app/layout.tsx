import type { Metadata } from "next";
import { Geist, Nanum_Pen_Script, Outfit } from "next/font/google";
import "./globals.css";

const geist = Geist({ variable: "--font-geist-sans", subsets: ["latin"] });
const outfit = Outfit({ variable: "--font-outfit", subsets: ["latin"] });
const pen = Nanum_Pen_Script({ variable: "--font-pen", weight: "400", subsets: ["latin"] });
export const metadata: Metadata = { title: "SparkupReach Worktrack", description: "Daily hours and work done, by project" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return <html lang="en" className={`${geist.variable} ${outfit.variable} ${pen.variable} antialiased`}><body>{children}</body></html>;
}
