import "server-only";
import { cookies, headers } from "next/headers";
import { cache } from "react";
import { currentAccount } from "./access";
import type { Language, Theme } from "./domain/types";
import { languageFor } from "./text/language";

// An account nobody has added yet has no person to save these in.
async function device() {
  const jar = await cookies();
  const language = jar.get("language")?.value;
  const theme = jar.get("theme")?.value;
  return {
    language: language === "es" || language === "en" ? language as Language : null,
    theme: theme === "light" || theme === "dark" ? theme as Theme : null,
  };
}

export const preferences = cache(async () => {
  const browser = (await headers()).get("accept-language");
  const account = await currentAccount();
  const chosen = account && !account.person ? await device() : account?.person;
  return {
    language: languageFor(browser, chosen?.language),
    theme: chosen?.theme ?? null,
    chosen: chosen?.language ?? null,
  };
});
