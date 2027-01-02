import { readFile } from "node:fs/promises";
import { ImageResponse } from "next/og";
import { Logo } from "@/components/logo";
import type { Language } from "./domain/types";
import { linkMetadata, type PreviewKind } from "./preview";

const yellow = "#ffbf50";
const black = "#101010";

export function tile(width: number, scale = 0.64) {
  return new ImageResponse(
    <div style={{ display: "flex", width, height: width, background: yellow, alignItems: "center", justifyContent: "center" }}>
      <Logo size={Math.round(width * scale)} color={black} />
    </div>, { width, height: width });
}

export async function preview(kind: PreviewKind, lang: Language = "es") {
  const { title, description } = linkMetadata(kind, lang);
  const [regular, bold] = await Promise.all([
    readFile(process.cwd() + "/lib/fonts/LiberationSans-Regular.ttf"),
    readFile(process.cwd() + "/lib/fonts/LiberationSans-Bold.ttf"),
  ]);
  return new ImageResponse(
    <div style={{ display: "flex", flexDirection: "column", background: black, width: 1200, height: 630, padding: "90px 88px", color: yellow }}>
      <div style={{ display: "flex", height: 192, gap: 50, color: "white", fontSize: 154, fontWeight: 700, letterSpacing: -8 }}>
        <Logo size={192} color={yellow} />
        <span style={{ marginTop: 10 }}>{title}</span>
      </div>
      <div style={{ display: "flex", marginTop: "auto", marginBottom: 7, fontSize: 72, gap: 16 }}>
        {description.split(" ").map(word => <span key={word}>{word}</span>)}
      </div>
    </div>, {
      width: 1200, height: 630,
      fonts: [
        { name: "Liberation Sans", data: regular, weight: 400 },
        { name: "Liberation Sans", data: bold, weight: 700 },
      ],
    });
}
