import { renderToStaticMarkup as render } from "react-dom/server";
import type { ReactNode } from "react";
import { expect, it, vi } from "vitest";
import { LanguageProvider } from "@/components/language";
import { PhoneHeader, PhoneNames } from "./phone-header";

vi.mock("@/components/group/context", () => ({ useGroup: () => ({ id: "club" }) }));
vi.mock("@/components/ui/sheet", () => ({
  Sheet: ({ children }: { children: ReactNode }) => <dialog>{children}</dialog>,
}));

const people = ["Damián", "Jano", "Ana", "Luz", "Sam", "Kai"].map((name, i) => ({
  id: String(i), name, photo: null, joined: true,
}));

for (const language of ["es", "en"] as const) {
  function names(count: number, compact: boolean) {
    return render(<LanguageProvider language={language} theme={null}>
      <PhoneNames people={people.slice(0, count)} compact={compact} />
    </LanguageProvider>);
  }

  it(language + " keeps both profile links and the localized summary when they fit", () => {
    const pair = names(2, false);
    expect(pair.replace(/<[^>]+>/g, "")).toBe(language === "es" ? "Damián y Jano" : "Damián and Jano");
    expect(pair).toContain('/personas/1"');
    const summary = names(5, false).split("<dialog>")[0];
    expect(summary.replace(/<[^>]+>/g, "")).toBe(language === "es" ? "Damián y 4 más" : "Damián and 4 more");
  });

  it.each([1, 2, 3, 4, 5, 6])(language + " preserves every profile when %i names overflow", count => {
    const [line, list] = names(count, true).split("<dialog>");
    expect(line).toContain('/personas/0"');
    if (count === 1) {
      expect(line).not.toContain("<button");
      return;
    }
    expect(line).toContain('aria-haspopup="dialog"');
    const title = (language === "es" ? "Personas" : "People") + " · " + count;
    expect(list).toContain("<h2>" + title + "</h2>");
    expect(list.match(/width="32" height="32"/g)).toHaveLength(count);
    const suffix = language === "es" ? "y " + (count - 1) + " más" : "and " + (count - 1) + " more";
    expect(line).toContain((count === 2 ? "+1" : suffix) + "</button>");
    for (const person of people.slice(0, count)) {
      expect(list).toContain('/personas/' + person.id + '"');
    }
  });
}

it("keeps the full clock separate from long names and activity types", () => {
  const name = "Damián".repeat(10);
  const type = "Training".repeat(10);
  const html = render(<PhoneHeader people={[{ ...people[0], name }]} type={type}
    date="2026-12-31T13:00:00Z" time="12:59 PM" />);
  expect(html).toContain(name + "</a>");
  expect(html).toContain(type + '</span><time dateTime="2026-12-31T13:00:00Z"> · 12:59 PM</time>');
});

it("hands the list to the open photo instead of opening a second panel", () => {
  const html = render(<LanguageProvider language="es" theme={null}>
    <PhoneNames people={people} compact={false} view={{ open: true, toggle: vi.fn(), onNavigate: vi.fn() }} />
  </LanguageProvider>);
  expect(html).toContain('aria-expanded="true" aria-label="Personas · 6"');
  expect(html).not.toContain("aria-haspopup");
  expect(html).not.toContain("<dialog>");
});
