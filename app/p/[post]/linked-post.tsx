"use client";

import { useRouter } from "next/navigation";
import { useGroup } from "@/components/group/context";
import { UndoProvider } from "@/components/ui/undo";
import { PhotoViewer } from "@/components/viewer/photo-viewer";
import type { Post } from "@/lib/domain/posts";

export function LinkedPost({ post }: { post: Post }) {
  const router = useRouter();
  const group = useGroup();
  return <UndoProvider>
    <PhotoViewer posts={[post]} start={{ post: post.id }}
      onClose={() => router.replace("/g/"+encodeURIComponent(group.id)+"/hoy")} />
  </UndoProvider>;
}
