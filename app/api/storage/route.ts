import { currentAccount } from "@/lib/access";
import { canCreate } from "@/lib/domain/groups";
import { checkGoogle } from "@/lib/google-check";
import { formOrigin } from "@/lib/login";

// Temporary: shows whether production may use the new bucket. The app does not use it yet.
async function allowed() {
  const account = await currentAccount();
  return process.env.VERCEL_ENV === "production" && account && canCreate(account.email, process.env.GROUP_CREATORS);
}

const escape = (text: string) => text.replace(/[&<>]/g, sign => `&#${sign.charCodeAt(0)};`);

const page = (body: string) => new Response(`<!doctype html><html lang="en"><meta name="viewport" content="width=device-width">
<title>Storage check</title><body style="font:18px system-ui;margin:24px;color:#111;background:#fff">${body}
<form method="post"><button style="font:inherit;padding:12px 20px">Check Google storage</button></form>`, {
  headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "private, no-store" },
});

export async function GET() {
  if (!await allowed()) return new Response(null, { status: 404 });
  return page("<p>Writes, reads and deletes one test file in the new storage. The app and its data are not touched.</p>");
}

export async function POST(request: Request) {
  if (!formOrigin(request) || !await allowed()) return new Response(null, { status: 404 });
  const steps = await checkGoogle();
  const failed = steps.some(step => step.error);
  return page(`<h1>${failed ? "Not ready" : "Everything works"}</h1><ol>${steps.map(({ name, error }) =>
    `<li style="color:${error ? "#b00020" : "#08752f"}">${name}: ${error ? "failed. " + escape(error) : "OK"}</li>`).join("")}</ol>`);
}
