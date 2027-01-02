import { renderToStaticMarkup } from "react-dom/server";
import { expect, it, vi } from "vitest";
import { LanguageProvider } from "@/components/language";
import { Day } from "@/components/day/screen";
import { preferences } from "@/lib/preferences";
import { generateMetadata } from "./page";

vi.mock("@/lib/preferences", () => ({ preferences: vi.fn() }));
vi.mock("@/lib/access", () => ({ requireMember: async () => ({ group: { name: "Club" } }) }));
vi.mock("@/components/group/context", () => ({
  useGroup: () => ({ id: "club", name: "Club", members: [], today: "2027-01-01", me: { id: "me" } }),
}));
vi.mock("@/components/news/viewer", () => ({ useStories: () => ({ news: [] }) }));
vi.mock("next/navigation", () => ({
  useRouter: () => ({}), useSearchParams: () => new URLSearchParams(),
}));

it.each([["es", "Actividad", "Hoy"], ["en", "Activity", "Today"]] as const)(
  "names the browser tab and landmark in %s and reserves today for the date",
  async (language, title, today) => {
    vi.mocked(preferences).mockResolvedValue({ language, theme: null, chosen: null });
    expect(await generateMetadata({ params: Promise.resolve({ group: "club" }) })).toEqual({ title: title + " · Club" });
    const html = renderToStaticMarkup(<LanguageProvider language={language} theme={null}>
      <Day posts={[]} />
    </LanguageProvider>);
    expect(html).toContain('<main aria-label="' + title + '"');
    expect(html).toContain('<h2 aria-live="polite"><span>' + today + " · ");
    expect(html).toContain('href="/g/club/galeria"');
    expect(html).toContain('href="/g/club/admin?view=people"');
    expect(html.match(/lucide-bell/g)).toHaveLength(1);
    expect(html.split(today)).toHaveLength(2);
  },
);
