import { currentAccount } from "@/lib/access";
import { canCreate } from "@/lib/domain/groups";
import { checkGoogle } from "@/lib/google-check";
import { formOrigin } from "@/lib/login";
import { cookieEmail } from "@/lib/session";
import { cancelMove, comparePhotos, copyPhotos, moveBack, stayWithGoogle } from "@/lib/storage-move";

// Temporary, for the move to Google. See lib/storage-move.ts.
async function allowed() {
  if (process.env.VERCEL_ENV !== "production") return false;
  // This page must also open when the storage is closed: it is what opens it again.
  const email = await currentAccount().then(account => account?.email, () => cookieEmail());
  return !!email && canCreate(email, process.env.GROUP_CREATORS);
}

const escape = (text: string) => text.replace(/[&<>]/g, sign => `&#${sign.charCodeAt(0)};`);

const page = (body: string) => new Response(`<!doctype html><html lang="en"><meta name="viewport" content="width=device-width">
<title>Storage</title><style>body{font:18px system-ui;margin:24px;color:#111;background:#fff}button{font:inherit;padding:12px 20px}hr{margin:40px 0}</style>${body}`, {
  headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "private, no-store" },
});
const button = (action: string, label: string) => `<button name="action" value="${action}">${label}</button>`;

const reason = (error: unknown) => escape(error instanceof Error ? error.message : String(error));
const confirmed = (action: string, label: string, text: string) =>
  `<hr><form method="post"><p><label><input type="checkbox" required> ${text}</label></p>${button(action, label)}</form>`;
const back = confirmed("back", "Go back", "Stop using Google and go back to Blob. The app shows an error until the older version is deployed.");

const actions: Record<string, { run: () => Promise<void>; done: string }> = {
  copy: { run: copyPhotos, done: "The photos were copied" },
  back: { run: moveBack, done: "Moved back. Deploy the older version now" },
  stay: { run: stayWithGoogle, done: "The app uses Google again" },
  cancel: { run: cancelMove, done: "Blob is open again. Deploy the older version now" },
};

async function status() {
  try {
    const { moved, back: closed, wanted, unused, missing, different } = await comparePhotos();
    if (closed) return `<p>The way back has started and the app is closed. Press "Go back" again to finish it, or go on with Google.</p>
<form method="post">${button("stay", "Go on with Google")}</form>${back}`;
    return `<p>State in Google: ${moved ? "yes" : "not yet, save something in the app first"}</p>
<p>Photos in use: ${wanted}. Not copied yet: ${missing.length}. Different size: ${different}. No longer used, left behind: ${unused}.</p>
<form method="post">${button("copy", "Copy the photos")}</form>${moved ? back : ""}`;
  } catch (error) {
    return `<p>The storage cannot be read: ${reason(error)}</p>
${confirmed("cancel", "Cancel the move", "Google refused before the first save was finished. Open Blob again with everything it had. Only if nothing was saved since the move.")}`;
  }
}

export async function GET() {
  if (!await allowed()) return new Response(null, { status: 404 });
  return page(`<h1>Storage</h1>${await status()}<hr><form method="post">${button("check", "Check Google storage")}</form>`);
}

export async function POST(request: Request) {
  if (!formOrigin(request) || !await allowed()) return new Response(null, { status: 404 });
  const action = String((await request.formData()).get("action"));
  if (action === "check") {
    const steps = await checkGoogle();
    return page(`<h1>${steps.some(step => step.error) ? "Not ready" : "Everything works"}</h1><ol>${steps.map(({ name, error }) =>
      `<li style="color:${error ? "#b00020" : "#08752f"}">${name}: ${error ? "failed. " + escape(error) : "OK"}</li>`).join("")}</ol><a href="">Back</a>`);
  }
  if (!Object.hasOwn(actions, action)) return new Response(null, { status: 400 });
  const { run, done } = actions[action];
  try {
    await run();
    return page(`<h1>${done}</h1><a href="">Back</a>`);
  } catch (error) {
    return page(`<h1>That did not work</h1><p>${reason(error)}</p><p>Nothing is lost. Look at the page again before you go on.</p><a href="">Back</a>`);
  }
}
