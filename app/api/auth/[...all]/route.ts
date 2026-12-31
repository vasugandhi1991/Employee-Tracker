import { toNextJsHandler } from "better-auth/next-js";
import { auth } from "@/lib/auth";

const off = () => new Response("Sign-in is not set up.", { status: 503 });
export const { GET, POST } = auth ? toNextJsHandler(auth) : { GET: off, POST: off };
