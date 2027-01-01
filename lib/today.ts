import "server-only";
import { io } from "next/cache";
import { headers } from "next/headers";

export async function today() {
  const timeZone = (await headers()).get("x-vercel-ip-timezone") ?? "America/Montevideo";
  await io();
  return new Intl.DateTimeFormat("en-CA", { timeZone }).format(new Date());
}
