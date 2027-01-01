import "server-only";
import { io } from "next/cache";
import { headers } from "next/headers";

export async function today() {
  if (process.env.NODE_ENV === "development" && process.env.LOCAL_DATA_DIR && process.env.SAMPLE_DATE) {
    return process.env.SAMPLE_DATE;
  }
  const timeZone = (await headers()).get("x-vercel-ip-timezone") ?? "America/Montevideo";
  await io();
  return new Intl.DateTimeFormat("en-CA", { timeZone }).format(new Date());
}
