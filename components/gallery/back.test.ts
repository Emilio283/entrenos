import { expect, it } from "vitest";
import { canGoBack, albumRoute } from "./back";

it("only goes back to a known Entrenos page", () => {
  const location = { origin: "https://example.test" };
  const from = (url: string | null) => canGoBack({
    location, navigation: { currentEntry: { index: 1 }, entries: () => [{ url }, {}, {}] },
  });
  expect(canGoBack({ location })).toBe(false);
  expect(from(null)).toBe(false);
  expect(from("https://outside.test/g/one")).toBe(false);
  expect(from(location.origin + "/api/auth/logout")).toBe(false);
  expect(from(location.origin + "/g/one/galeria")).toBe(true);
  expect(from(location.origin + "/")).toBe(true);
});

it("returns to the original gallery filters after switching month or friend", () => {
  const months = ["2027-01", "2026-12"];
  const history = [{ id: "a" }, { id: "b" }];
  const gallery = albumRoute("club", new URLSearchParams("person=a&month=2026-12"), months, history);
  const link = new URLSearchParams(gallery.profileQuery);
  expect(link.get("month")).toBe("2026-12");
  link.set("month", "2027-01");
  const friend = albumRoute("club", link, months, history, "b");
  expect(friend.month).toBe("2027-01");
  expect(friend.back).toBe("/g/club/galeria?month=2026-12&person=a");
  expect(albumRoute("club", new URLSearchParams(friend.profileQuery), months, history, "a").back).toBe(friend.back);
});

it("never follows a supplied URL or an unknown month and ignores stale filters", () => {
  const params = new URLSearchParams("gallery=https://else.test&month=2029-01&person=gone");
  const route = albumRoute("a/b", params, ["2026-01"], [], "a");
  expect(route.back).toBe("/g/a%2Fb");
  expect(route.month).toBeUndefined();
  expect(route.profileQuery).not.toContain("gone");
});

it("keeps the group's page and type when a profile changes both", () => {
  const months = ["2027-01", "2026-12"];
  const query = new URLSearchParams("month=2026-12&type=gym&at=workout42");
  const profile = new URLSearchParams(albumRoute("club", query, months, []).profileQuery);
  expect(profile.get("type")).toBe("gym");
  expect(profile.has("at")).toBe(false);
  profile.set("month", "2027-01");
  profile.set("type", "rowing");
  profile.set("at", "workout7");
  expect(albumRoute("club", profile, months, [], "a").back).toBe("/g/club/galeria?" + query);
});
