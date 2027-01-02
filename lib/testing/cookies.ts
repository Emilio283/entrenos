import { afterEach, vi } from "vitest";

export const requestHeaders = new Headers();
export const jar = new Map<string, string>();
export const set = vi.fn((name: string, value: string) => jar.set(name, value));

vi.mock("next/headers", () => ({
  headers: async () => requestHeaders,
  cookies: async () => ({
    set,
    get: (name: string) => ({ value: jar.get(name) }),
    delete: (name: string) => jar.delete(name),
  }),
}));

afterEach(() => {
  requestHeaders.delete("x-page-account");
  jar.clear();
  set.mockClear();
});
