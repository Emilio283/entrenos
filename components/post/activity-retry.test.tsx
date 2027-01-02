import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, expect, it, vi } from "vitest";
import { LanguageProvider } from "../language";
import * as feedback from "../ui/feedback";
import { ActivityRetry, LeaveNetworkError } from "./activity-retry";

afterEach(() => vi.restoreAllMocks());

it.each([
  ["es", "Sin conexión", "Reintentar salida", "Cargar comentarios"],
  ["en", "Offline", "Retry leaving", "Load comments"],
] as const)("reports one offline error per post with independent retries in %s", (language, message, leaving, loading) => {
  vi.spyOn(feedback, "useOffline").mockReturnValue(true);
  const leave = vi.fn();
  const comments = vi.fn();
  const actions: (() => void)[] = [];
  function Pair() {
    const first = ActivityRetry({ action: "leave", retry: leave });
    const second = ActivityRetry({ action: "comments", retry: comments });
    actions.push(first.props.retry, second.props.retry);
    return <>{first}{second}</>;
  }
  const html = renderToStaticMarkup(<LanguageProvider language={language} theme={null}>
    <LeaveNetworkError value={[true, vi.fn()]}><Pair /></LeaveNetworkError>
    <LeaveNetworkError value={[false, vi.fn()]}><ActivityRetry action="comments" retry={comments} /></LeaveNetworkError>
  </LanguageProvider>);
  expect(html.split(message)).toHaveLength(3);
  expect(html).toMatch(new RegExp('data-kind="primary"[^>]*>' + leaving + '</button>.*data-kind="quiet"[^>]*>' + loading));
  actions[1]();
  expect(comments).toHaveBeenCalledOnce();
  expect(leave).not.toHaveBeenCalled();
  actions[0]();
  expect(leave).toHaveBeenCalledOnce();
  expect(comments).toHaveBeenCalledOnce();
});

it("keeps server errors visible even if the device goes offline afterwards", () => {
  vi.spyOn(feedback, "useOffline").mockReturnValue(true);
  const html = renderToStaticMarkup(<LeaveNetworkError value={[false, vi.fn()]}>
    <ActivityRetry action="leave" retry={vi.fn()} />
    <ActivityRetry action="comments" retry={vi.fn()} server />
  </LeaveNetworkError>);
  expect(html).toContain("Couldn’t save.");
  expect(html).toContain("We couldn’t load the comments.");
  expect(html).not.toContain("Offline");
});
