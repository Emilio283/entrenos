import { renderToStaticMarkup as render } from "react-dom/server";
import { expect, it, vi } from "vitest";
import type { Member } from "@/lib/domain/types";
import type { Post } from "@/lib/domain/posts";
import { LanguageProvider } from "@/components/language";
import { Year } from "./year";

const me = { id: "me", name: "Sam", photo: null, joined: true };
const history: Member[] = [me];
vi.mock("@/components/group/context", () => ({
  useGroup: () => ({
    id: "g", me, history, members: [me], today: "2027-01-01",
    types: ["gym", "otro"].map(id => ({ id, own: true })),
  }),
}));
const post: Post = {
  id: "x", type: "gym", date: "2026-12-31", createdAt: "", people: ["me"],
  mine: true, photos: [], notes: [],
};

it("labels the phone year separately and keeps the desktop heading numeric", () => {
  const single = render(<LanguageProvider language="es" theme={null}>
    <Year posts={[post]} />
  </LanguageProvider>);
  expect(single).toContain("<h2>El año</h2><small>2026</small>");
  expect(render(<Year posts={[post]} compact />)).toContain("<h2>2026</h2>");
  expect(single.match(/<li\b/g)).toHaveLength(1);
  const years = render(<Year posts={[{ ...post, id: "y", date: "2027-01-01" }, post]} />);
  expect(years).toContain("<small><select");
  expect(years.match(/<select/g)).toHaveLength(1);
  expect(years).toContain("2026");
  expect(years).toContain("2027");
});

it("keeps the full ranking and historical counts without linking former members", () => {
  history.push(...Array.from({length: 28}, (_, i) => ({ ...me, id: String(i) })));
  history.push({ ...me, id: "past", name: "Lee", left: true });
  try {
    const html = render(<Year posts={[{ ...post, people: ["past"] }]} />);
    expect(html.match(/<li\b/g)).toHaveLength(30);
    expect(html).toContain("Lee");
    expect(html).not.toContain("/personas/past");
    expect(html).not.toContain("Infinity");
  } finally {
    history.splice(1);
  }
});

it("shows every group type with empty bars for zero counts, even in an inactive year", () => {
  const profile = (year: string) => render(<Year member={me} posts={[post]} year={year} />);
  const mixed = profile("2026");
  expect(mixed).toContain("width:100%");
  expect(mixed.match(/<b>0<\/b>/g)).toHaveLength(1);
  expect(mixed.match(/width:0%/g)).toHaveLength(1);
  const empty = profile("2027");
  expect(empty.match(/<b>0<\/b>/g)).toHaveLength(2);
  expect(empty.match(/width:0%/g)).toHaveLength(2);
});
