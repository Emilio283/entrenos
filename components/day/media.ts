import type { Post } from "@/lib/domain/posts";
import { canAttach, firstAvailable } from "@/components/news/rules";

export function spent(post: Post, me: string) {
  return !canAttach(post, me) && !firstAvailable(post);
}
