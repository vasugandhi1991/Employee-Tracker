import "server-only";
import { createHash } from "node:crypto";
import { betterAuth } from "better-auth";
import { nextCookies } from "better-auth/next-js";
import { cookies, headers } from "next/headers";

const { AUTH_SECRET, AUTH_GOOGLE_ID, AUTH_GOOGLE_SECRET, AUTH_URL = "http://localhost:3000" } = process.env;

/** Google sign-in, with the session in an encrypted cookie and no database. Null until the keys are set.
 *  A session only proves which Gmail someone owns. What it lets them do is looked up in the sheet on every request. */
export const auth = AUTH_SECRET && AUTH_GOOGLE_ID && AUTH_GOOGLE_SECRET ? betterAuth({
  baseURL: AUTH_URL,
  secret: AUTH_SECRET,
  socialProviders: { google: { clientId: AUTH_GOOGLE_ID, clientSecret: AUTH_GOOGLE_SECRET, prompt: "select_account" } },
  session: { cookieCache: { enabled: true, strategy: "jwe", maxAge: 7 * 24 * 60 * 60, refreshCache: true } },
  account: { storeStateStrategy: "cookie", storeAccountCookie: false }, // Google's own tokens are not needed after sign-in
  plugins: [nextCookies()], // must stay last
}) : null;

/** Lets a tester sign in as anyone without Google. Needs TEST_LOGIN=yes. Online it also needs TEST_CODE, because the address
 *  is public: nobody sees the team list or gets in as someone until they have typed the code. */
export const testLogin = process.env.TEST_LOGIN === "yes";
const local = process.env.NODE_ENV === "development", code = process.env.TEST_CODE ?? "";
export const testNeedsCode = testLogin && !local && code.length >= 12; // a shorter code could be guessed, so it counts as none
export const TEST_COOKIE = "worktrack-test-login", CODE_COOKIE = "worktrack-test-code";
/** What the browser keeps instead of the code itself. */
export const codeMark = (typed: string) => createHash("sha256").update(`worktrack test code ${typed}`).digest("hex");
/** Whether this browser may use test sign-in. */
export async function testOpen(): Promise<boolean> {
  if (!testLogin) return false;
  return local || (testNeedsCode && (await cookies()).get(CODE_COOKIE)?.value === codeMark(code));
}

/** The verified Gmail of whoever is asking, or empty. */
export async function signedInEmail(): Promise<string> {
  if (await testOpen()) {
    const as = (await cookies()).get(TEST_COOKIE)?.value;
    if (as) return as;
  }
  const session = await auth?.api.getSession({ headers: await headers() });
  return session?.user.emailVerified ? session.user.email : "";
}
