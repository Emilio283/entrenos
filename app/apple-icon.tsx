import { ImageResponse } from "next/og";

export const size = { width: 180, height: 180 };
export const contentType = "image/png";

export default function Icon() {
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          background: "#ff6b35",
          color: "#13231d",
          fontSize: size.width * 0.56,
          fontWeight: 800,
          letterSpacing: "-0.04em",
        }}
      >
        +1
      </div>
    ),
    size,
  );
}
