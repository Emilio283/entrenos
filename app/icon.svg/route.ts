import { counter } from "@/components/logo";

export function GET() {
  return new Response(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16">
    <style>path{fill:#101010}@media(prefers-color-scheme:dark){path{fill:#ffbf50}}</style>
    <path fill-rule="evenodd" d="${counter}"/></svg>`, { headers: { "Content-Type": "image/svg+xml" } });
}
