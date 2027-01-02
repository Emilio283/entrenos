import { currentAccount } from "@/lib/access";
import { canCreate } from "@/lib/domain/groups";
import { checkGoogle } from "@/lib/google-check";
import { formOrigin } from "@/lib/login";
import { comparePhotos, copyPhotos, moveBack } from "@/lib/storage-move";

// Temporary, for the move to Google. See lib/storage-move.ts.
async function allowed() {
  const account = await currentAccount();
  return process.env.VERCEL_ENV === "production" && account && canCreate(account.email, process.env.GROUP_CREATORS);
}

const escape = (text: string) => text.replace(/[&<>]/g, sign => `&#${sign.charCodeAt(0)};`);

const page = (body: string) => new Response(`<!doctype html><html lang="en"><meta name="viewport" content="width=device-width">
<title>Storage</title><style>body{font:18px system-ui;margin:24px;color:#111;background:#fff}button{font:inherit;padding:12px 20px}hr{margin:40px 0}</style>${body}`, {
  headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "private, no-store" },
});
const button = (action: string, label: string) => `<button name="action" value="${action}">${label}</button>`;

export async function GET() {
  if (!await allowed()) return new Response(null, { status: 404 });
  const { moved, wanted, unused, missing, different } = await comparePhotos();
  return page(`<h1>Storage</h1>
<p>State in Google: ${moved ? "yes" : "not yet, save something in the app first"}</p>
<p>Photos in use: ${wanted}. Not copied yet: ${missing.length}. Different size: ${different}. No longer used, left behind: ${unused}.</p>
<form method="post"><p>${button("check", "Check Google storage")}</p><p>${button("copy", "Copy the photos")}</p></form>
<hr><form method="post"><p><label><input type="checkbox" required> Stop using Google and go back to Blob. The app shows an error until the older version is deployed.</label></p>${button("back", "Go back")}</form>`);
}

export async function POST(request: Request) {
  if (!formOrigin(request) || !await allowed()) return new Response(null, { status: 404 });
  const action = (await request.formData()).get("action");
  if (action === "check") {
    const steps = await checkGoogle();
    return page(`<h1>${steps.some(step => step.error) ? "Not ready" : "Everything works"}</h1><ol>${steps.map(({ name, error }) =>
      `<li style="color:${error ? "#b00020" : "#08752f"}">${name}: ${error ? "failed. " + escape(error) : "OK"}</li>`).join("")}</ol><a href="">Back</a>`);
  }
  if (action === "back") {
    await moveBack();
    return page("<h1>Moved back</h1><p>Deploy the older version now.</p>");
  }
  if (action !== "copy") return new Response(null, { status: 400 });
  await copyPhotos();
  return Response.redirect(new URL("/api/storage", request.url), 303);
}
