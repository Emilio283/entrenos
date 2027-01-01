import { expect, it } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { createElement } from "react";
import { Avatar } from "@/components/avatar";

it("loads private portraits directly while optimizing public portraits", () => {
  const avatar = (photo: string) => renderToStaticMarkup(createElement(Avatar, {
    person: { name: "Kai", photo }, size: 40,
  }));
  expect(avatar("/api/people/photos/one")).toContain('src="/api/people/photos/one"');
  expect(avatar("/fotos/test.jpg")).toContain("/_next/image");
});
