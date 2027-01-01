import { signIn, unauthorized } from "@/lib/auth";

export async function POST(request: Request) {
  const body = await request.json().catch(() => null);
  const pin = typeof body?.pin === "string" ? body.pin.trim() : "";
  if (pin && pin.length <= 64 && (await signIn(pin))) return new Response(null, { status: 204 });
  // Slows down guessing.
  await new Promise((resolve) => setTimeout(resolve, 1000));
  return unauthorized();
}
