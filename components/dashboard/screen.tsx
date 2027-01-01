"use client";

import { GroupHeader } from "@/components/group/header";
import type { Post } from "@/lib/domain/posts";

export function Dashboard({ posts }: { posts: Post[] }) {
  return <main><GroupHeader />{posts.length}</main>;
}
