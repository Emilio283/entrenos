import { cookies } from "next/headers";
import { currentAccount } from "@/lib/access";
import { savePreferences } from "@/lib/domain/groups";
import { write } from "../../groups/[group]/people/write";

const choices = { language: ["es", "en"], theme: ["light", "dark"] };

export async function PATCH(request: Request) {
  const account = await currentAccount();
  if (!account || account.person) return write(request, savePreferences);
  const fields = await request.json().catch(() => null);
  const changes = Object.entries(choices).filter(([name]) => fields?.[name] !== undefined);
  if (!changes.length || changes.some(([name, values]) => fields[name] !== null && !values.includes(fields[name])))
    return Response.json({ error: "invalid" }, { status: 400 });
  const jar = await cookies();
  for (const [name] of changes) {
    if (fields[name]) jar.set(name, fields[name], { path: "/", maxAge: 90 * 86400, sameSite: "lax", httpOnly: true, secure: process.env.NODE_ENV === "production" });
    else jar.delete(name);
  }
  return Response.json({});
}
