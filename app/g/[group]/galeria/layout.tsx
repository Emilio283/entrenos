import { GalleryArea } from "@/components/gallery/progress";

export default function GalleryLayout({ children }: { children: React.ReactNode }) {
  return <GalleryArea>{children}</GalleryArea>;
}
