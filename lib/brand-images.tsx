import { ImageResponse } from "next/og";
import { Logo } from "@/components/logo";
import { es } from "./text/es";

const yellow = "#ffbf50";
const black = "#101010";

export function tile(width: number, scale = 0.64) {
  return new ImageResponse(
    <div style={{ display: "flex", width, height: width, background: yellow, alignItems: "center", justifyContent: "center" }}>
      <Logo size={Math.round(width * scale)} color={black} />
    </div>, { width, height: width });
}

export function preview(kind: keyof typeof es.preview) {
  return new ImageResponse(
    <div style={{ display: "flex", flexDirection: "column", background: black, width: 1200, height: 630, padding: "90px 88px", color: yellow }}>
      <div style={{ display: "flex", height: 192, gap: 50, color: "white", fontSize: 154, fontWeight: 700, letterSpacing: -8 }}>
        <Logo size={192} color={yellow} />
        <span style={{ marginTop: -7, WebkitTextStroke: "6px white" }}>{es.brand}</span>
      </div>
      <div style={{ marginTop: "auto", fontSize: 72 }}>{es.preview[kind]}</div>
    </div>, { width: 1200, height: 630 });
}
