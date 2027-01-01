import { formOrigin } from "@/lib/login";
import { endSession } from "@/lib/session";

export async function POST(request: Request) {
  const origin = formOrigin(request);
  if (!origin) return new Response(null, { status: 403 });
  await endSession();
  return Response.redirect(new URL("/", origin), 303);
}
