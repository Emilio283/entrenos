import "server-only";
import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { io } from "next/cache";
import { cookies } from "next/headers";

function signature(name: string, payload: string) {
  let secret = process.env.SESSION_SECRET;
  if (!secret && process.env.NODE_ENV === "development" && process.env.LOCAL_DATA_DIR) {
    const runtime = globalThis as typeof globalThis & { localSessionKey?: string };
    secret = runtime.localSessionKey ??= randomBytes(32).toString("hex");
  }
  if (!secret) throw new Error("SESSION_SECRET is required");
  return createHmac("sha256", secret).update(name + "." + payload).digest("base64url");
}

export function signedCookie<T>(purpose: string, maxAge: number) {
  const name = "entrenos_" + purpose;
  return {
    async write(value: T) {
      const expires = Date.now() + maxAge * 1000;
      const payload = Buffer.from(JSON.stringify({ value, expires })).toString("base64url");
      (await cookies()).set(name, payload + "." + signature(name, payload), {
        maxAge,
        path: "/",
        httpOnly: true,
        secure: process.env.NODE_ENV !== "development",
        sameSite: "lax",
      });
    },
    async read(): Promise<T | null> {
      const raw = (await cookies()).get(name)?.value;
      if (!raw) return null;
      const [payload, mac, extra] = raw.split(".");
      if (!payload || !mac || extra !== undefined) return null;
      const expected = Buffer.from(signature(name, payload));
      const received = Buffer.from(mac);
      if (received.length !== expected.length || !timingSafeEqual(received, expected)) return null;
      const { value, expires } = JSON.parse(Buffer.from(payload, "base64url").toString());
      await io();
      return expires > Date.now() ? value : null;
    },
    async clear() {
      (await cookies()).delete(name);
    },
  };
}
