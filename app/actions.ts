"use server";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { auth, CODE_COOKIE, codeMark, TEST_COOKIE, testLogin, testNeedsCode, testOpen } from "@/lib/auth";
import type { Change } from "@/lib/changes";
import { change, type Saved } from "@/lib/source";

const COOKIE = { httpOnly: true, sameSite: "lax", path: "/", secure: process.env.NODE_ENV === "production" } as const;

export async function signIn() {
  if (!auth) redirect("/");
  const { url } = await auth.api.signInSocial({ body: { provider: "google", callbackURL: "/", errorCallbackURL: "/?failed=1" }, headers: await headers() });
  redirect(url ?? "/?failed=1");
}
export async function signOut() {
  if (testLogin) (await cookies()).delete(TEST_COOKIE);
  await auth?.api.signOut({ headers: await headers() });
  redirect("/");
}
export async function signInAs(form: FormData) {
  if (!await testOpen()) redirect("/");
  (await cookies()).set(TEST_COOKIE, String(form.get("email") ?? ""), COOKIE);
  redirect("/");
}
/** Online only: the code that opens the list of people to sign in as. */
export async function openTests(form: FormData) {
  if (!testNeedsCode) redirect("/");
  (await cookies()).set(CODE_COOKIE, codeMark(String(form.get("code") ?? "").trim()), COOKIE);
  redirect(await testOpen() ? "/" : "/?code=wrong");
}
/** The one way the browser saves anything. All checks are in change(). */
export async function save(c: Change): Promise<Saved> { return change(c); }
