import "server-only";
import { io } from "next/cache";
import { headers } from "next/headers";

function sampleDate() {
  if (process.env.NODE_ENV === "development" && process.env.LOCAL_DATA_DIR) return process.env.SAMPLE_DATE;
}

export async function requestTimeZone() {
  if (sampleDate()) return;
  return (await headers()).get("x-vercel-ip-timezone") ?? "America/Montevideo";
}

export async function today() {
  const sample = sampleDate();
  if (sample) return sample;
  const timeZone = await requestTimeZone();
  await io();
  return new Intl.DateTimeFormat("en-CA", { timeZone }).format(new Date());
}
