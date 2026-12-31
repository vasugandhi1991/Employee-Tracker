import "server-only";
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

/** Lets a developer sign in as anyone without Google. Needs TEST_LOGIN=yes, and is compiled out of every build. */
export const testLogin = process.env.NODE_ENV === "development" && process.env.TEST_LOGIN === "yes";
export const TEST_COOKIE = "worktrack-test-login";

/** The verified Gmail of whoever is asking, or empty. */
export async function signedInEmail(): Promise<string> {
  if (testLogin) {
    const as = (await cookies()).get(TEST_COOKIE)?.value;
    if (as) return as;
  }
  const session = await auth?.api.getSession({ headers: await headers() });
  return session?.user.emailVerified ? session.user.email : "";
}
