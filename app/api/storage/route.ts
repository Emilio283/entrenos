import { currentAccount } from "@/lib/access";
import { canCreate } from "@/lib/domain/groups";
import { formOrigin } from "@/lib/login";
import { comparePhotos, copyPhotos, moveBack } from "@/lib/storage-move";

// Temporary, for the move to Google. See lib/storage-move.ts.
async function allowed() {
  const account = await currentAccount();
  return process.env.VERCEL_ENV === "production" && account && canCreate(account.email, process.env.GROUP_CREATORS);
}

export async function GET() {
  if (!await allowed()) return new Response(null, { status: 404 });
  const { moved, wanted, unused, missing, different } = await comparePhotos();
  return new Response(`<!doctype html><meta name="viewport" content="width=device-width"><title>Storage</title>
<p>State in Google: ${moved ? "yes" : "not yet, save something first"}</p>
<p>Photos in use: ${wanted}. Not copied yet: ${missing.length}. Different size: ${different}. No longer used, left behind: ${unused}.</p>
<form method="post"><button name="action" value="copy">Copy the photos</button></form>
<hr><form method="post"><label><input type="checkbox" required> Stop using Google and go back to Blob. The app shows an error until the older version is deployed.</label>
<button name="action" value="back">Go back</button></form>`, {
    headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "private, no-store" },
  });
}

export async function POST(request: Request) {
  if (!formOrigin(request) || !await allowed()) return new Response(null, { status: 404 });
  const action = (await request.formData()).get("action");
  if (action === "back") {
    await moveBack();
    return new Response("Moved back. Deploy the older version now.");
  }
  if (action !== "copy") return new Response(null, { status: 400 });
  await copyPhotos();
  return Response.redirect(new URL("/api/storage", request.url), 303);
}
