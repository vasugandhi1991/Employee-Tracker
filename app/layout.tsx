import type { Metadata } from "next";
import { Outfit } from "next/font/google";
import "./globals.css";

const outfit = Outfit({ variable: "--font-outfit", subsets: ["latin"] });
export const metadata: Metadata = { title: "SparkupReach Worktrack", description: "Daily hours and work done, by project", other: { "darkreader-lock": "true" } }; // the site has its own dark theme
// Runs before anything is painted, so a dark page never flashes white.
const theme = `(function(){var t;try{t=localStorage.getItem("theme")}catch(e){}document.documentElement.dataset.theme=t==="dark"||t==="light"?t:matchMedia("(prefers-color-scheme: dark)").matches?"dark":"light"})()`;

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return <html lang="en" className={`${outfit.variable} antialiased`} suppressHydrationWarning><head><script dangerouslySetInnerHTML={{ __html: theme }} /></head><body>{children}</body></html>;
}
