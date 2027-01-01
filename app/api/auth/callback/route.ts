import { currentAccount } from "@/lib/access";
import { assignEmail } from "@/lib/domain/people";
import { beginGoogle, finishGoogle } from "@/lib/google";
import { login, loginError } from "@/lib/login";
import { updateState } from "@/lib/state";

export async function GET(request: Request) {
  const url = new URL(request.url);
  try {
    const { email, path, change, name, picture, invite } = await finishGoogle(url);
    if (change) {
      const account = await currentAccount();
      if (account?.person?.id !== change.id || account.email !== change.email) throw new Error("Session changed");
      if (change.step === "current") {
        if (email !== change.email) throw new Error("Wrong account");
        return Response.redirect(await beginGoogle(url.origin, path, { ...change, step: "new" }), 303);
      }
      await updateState(state => {
        const owner = state.people.find(p => p.id === change.id);
        if (owner?.email?.toLowerCase() !== change.email || owner.version !== account.person?.version)
          throw new Error("Session changed");
        return assignEmail(state, change.id, email, "verified");
      });
    }
    return await login(email, path, url.origin, name, picture, invite);
  } catch (error) {
    return loginError(url.origin, error);
  }
}
