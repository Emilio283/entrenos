import { es } from "@/lib/text/es";
import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: es.brand,
    short_name: es.brand,
    start_url: "/",
    display: "standalone",
    background_color: "#f0f3ee",
    theme_color: "#f0f3ee",
    icons: [
      { src: "/icon", sizes: "512x512", type: "image/png" },
      { src: "/apple-icon", sizes: "180x180", type: "image/png" },
    ],
  };
}
