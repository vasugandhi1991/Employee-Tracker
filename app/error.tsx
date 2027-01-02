"use client";
import { useEffect } from "react";
import { Frame } from "@/components/SignIn";
import Metal from "@/components/motion/Metal";

/** Shown when the page can't be made, nearly always because Google Sheets can't be reached. Tries again by itself. */
export default function Failed({ retry }: { error: unknown; retry: () => void }) {
  useEffect(() => { const again = setInterval(retry, 15_000); return () => clearInterval(again); }, [retry]);
  return <Frame title="Worktrack can't load right now">
    <p>Most likely it can&apos;t reach the Google Sheet. Everything already saved is safe. This page tries again every 15 seconds.</p>
    <Metal className="w-full" onClick={retry}>Try again now</Metal>
    <p className="text-soft">Still here after a few minutes? Tell your admin.</p>
  </Frame>;
}
