import { returnPath } from "@/lib/google";
import { formOrigin, localAccounts, login } from "@/lib/login";

export async function POST(request: Request) {
  const accounts = localAccounts();
  if (!accounts.length) return new Response(null, { status: 404 });
  const origin = formOrigin(request);
  if (!origin) return new Response(null, { status: 403 });
  const form = await request.formData();
  const email = String(form.get("email"));
  if (!accounts.includes(email)) return new Response(null, { status: 403 });
  const invite = form.get("invite");
  return login(email, returnPath(String(form.get("returnTo"))), origin, undefined, undefined,
    typeof invite === "string" && invite ? invite : undefined);
}
