"use client";

import type { Post } from "@/lib/domain/posts";

export type PostMenuProps = { post: Post; onEdit?: () => void };

export function PostMenu({}: PostMenuProps) {
  return null;
}
