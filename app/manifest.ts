import { es } from "@/lib/text/es";
import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: es.brand,
    short_name: es.brand,
    start_url: "/",
    display: "standalone",
    background_color: "#ffbf50",
    theme_color: "#ffbf50",
    icons: [
      { src: "/android-192.png", sizes: "192x192", type: "image/png" },
      { src: "/android.png", sizes: "512x512", type: "image/png" },
      { src: "/maskable.png", sizes: "512x512", purpose: "maskable", type: "image/png" },
    ],
  };
}
