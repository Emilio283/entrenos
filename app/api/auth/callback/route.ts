import { currentAccount } from "@/lib/access";
import { assignEmail } from "@/lib/domain/people";
import { verifiedChange, finishGoogle } from "@/lib/google";
import { login, loginError } from "@/lib/login";
import { updateState } from "@/lib/state";

export async function GET(request: Request) {
  const url = new URL(request.url);
  try {
    const { email, path, change, name, picture, invite } = await finishGoogle(url);
    let updated;
    if (change) {
      const account = await currentAccount();
      if (account?.person?.id !== change.id || account.email !== change.email) throw new Error("Session changed");
      if (change.step === "current") {
        if (email !== change.email) throw new Error("Wrong account");
        await verifiedChange.write({ id: change.id, email, path, version: account.person.version });
        return Response.redirect(new URL(path + "#verify", url.origin), 303);
      }
      updated = await updateState(state => {
        const owner = state.people.find(p => p.id === change.id);
        if (owner?.email?.toLowerCase() !== change.email || owner.version !== account.person?.version)
          throw new Error("Session changed");
        if (state.people.some(p => p.id !== change.id && p.email?.toLowerCase() === email)) return state;
        return assignEmail(state, change.id, email, "verified");
      });
      if (!updated.people.some(p => p.id === change.id && p.email === email))
        return Response.redirect(new URL(path + "#taken", url.origin), 303);
    }
    return await login(email, path, url.origin, name, picture, invite, updated);
  } catch (error) {
    return loginError(url.origin, error);
  }
}
