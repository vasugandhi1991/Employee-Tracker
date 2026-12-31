"use server";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { auth, TEST_COOKIE, testLogin } from "@/lib/auth";
import type { Change } from "@/lib/changes";
import { change, type Saved } from "@/lib/source";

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
  if (!testLogin) redirect("/");
  (await cookies()).set(TEST_COOKIE, String(form.get("email") ?? ""), { httpOnly: true, sameSite: "lax", path: "/" });
  redirect("/");
}
/** The one way the browser saves anything. All checks are in change(). */
export async function save(c: Change): Promise<Saved> { return change(c); }
