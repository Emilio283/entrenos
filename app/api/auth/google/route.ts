import { beginGoogle } from "@/lib/google";
import { loginError } from "@/lib/login";

export async function GET(request: Request) {
  const { origin, searchParams } = new URL(request.url);
  try {
    return Response.redirect(await beginGoogle(origin, searchParams.get("returnTo")), 303);
  } catch (error) {
    return loginError(origin, error);
  }
}
