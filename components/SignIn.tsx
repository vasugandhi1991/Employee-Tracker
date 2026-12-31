import type { ReactNode } from "react";
import ThemeToggle from "./ThemeToggle";
import { signIn, signInAs, signOut } from "@/app/actions";

function Frame({ title, children }: { title: string; children: ReactNode }) {
  return <main className="mx-auto max-w-md px-4 py-16"><div className="fixed top-4 right-4"><ThemeToggle /></div>
    {/* eslint-disable-next-line @next/next/no-img-element */}
    <p className="mb-6 flex items-center justify-center gap-3"><img src="/logo.svg" alt="SparkupReach" width={105} height={48} /><span className="wordmark">Worktrack</span></p>
    <div className="banner banner-tall !mb-0 !rounded-b-none"><h1>{title}</h1></div>
    <div className="card space-y-4 !rounded-t-none p-7 text-sm">{children}</div>
  </main>;
}

export function SignIn({ ready, failed, testers }: { ready: boolean; failed: boolean; testers: { email: string; label: string }[] }) {
  return <Frame title="Sign in to log your day">
    {failed && <p role="alert" className="font-medium text-bad">Google sign-in didn&apos;t finish. Please try again.</p>}
    {ready ? <><p>Use the Gmail address SparkupReach has for you.</p><form action={signIn}><button className="btn btn-main w-full">Continue with Google</button></form></>
      : <p>Google sign-in is not set up yet.</p>}
    {testers.length > 0 && <form action={signInAs} className="space-y-3 border-t border-line pt-4">
      <label className="block">Test sign-in, on this computer only<select name="email" className="field mt-1">{testers.map((t) => <option key={t.email + t.label} value={t.email}>{t.label}</option>)}</select></label>
      <button className="btn w-full">Sign in as this person</button>
    </form>}
  </Frame>;
}

export function Unknown({ email }: { email: string }) {
  return <Frame title="This account doesn't have access">
    <p>You signed in as <strong>{email}</strong>, which isn&apos;t on the team list. Try your work Gmail, or ask your admin to check the address they have for you.</p>
    <form action={signOut}><button className="btn w-full">Use another account</button></form>
  </Frame>;
}
