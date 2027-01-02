import { Suspense } from "react";
import App from "@/components/App";
import { SignIn, Unknown } from "@/components/SignIn";
import { Loading } from "@/components/ui";
import { auth } from "@/lib/auth";
import { visit } from "@/lib/source";

type Query = Promise<Record<string, string | string[] | undefined>>;
export default function Page({ searchParams }: { searchParams: Query }) {
  return <Suspense fallback={<Loading />}><Loaded searchParams={searchParams} /></Suspense>;
}
async function Loaded({ searchParams }: { searchParams: Query }) {
  const v = await visit();
  if (v.kind === "signed-out") {
    const q = await searchParams;
    return <SignIn ready={!!auth} failed={"failed" in q} testers={v.testers} askCode={v.askCode} wrongCode={"code" in q} />;
  }
  if (v.kind === "unknown") return <Unknown email={v.email} />;
  return <App key={v.kind === "in" ? v.sheet.viewer.id : ""} sheet={v.kind === "in" ? v.sheet : null} />;
}
