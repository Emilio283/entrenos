import "server-only";
import { headers } from "next/headers";
import { cache } from "react";
import { currentAccount } from "./access";
import { languageFor } from "./text/language";

export const preferences = cache(async () => {
  const browser = (await headers()).get("accept-language");
  const person = (await currentAccount())?.person;
  return {
    language: languageFor(browser, person?.language),
    theme: person?.theme ?? null,
  };
});
