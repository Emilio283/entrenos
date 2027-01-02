"use client";

import { useContext } from "react";
import { GalleryRouteContext } from "@/components/gallery/progress";
import GalleryLoading from "./galeria/loading";
import { Loading } from "@/components/ui/loading";

export default function GroupLoading() {
  if (useContext(GalleryRouteContext)) return <GalleryLoading />;
  return <div className="brand-state" style={{ minHeight: "100dvh" }}><Loading size={28} /></div>;
}
