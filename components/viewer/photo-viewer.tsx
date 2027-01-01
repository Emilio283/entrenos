"use client";

import type { ReactNode } from "react";
import type { Post } from "@/lib/domain/posts";

export type PhotoViewerProps = {
  posts: Post[];
  start: { post: string; photo?: string };
  onClose: () => void;
  footer?: (post: Post) => ReactNode;
};

export function PhotoViewer({}: PhotoViewerProps) {
  return null;
}
