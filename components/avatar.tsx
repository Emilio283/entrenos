import { initial } from "@/lib/text/limits";
import styles from "./avatar.module.css";
import Image from "next/image";
import type { Member } from "@/lib/domain/types";

export function Avatar({ person, size, loading = "eager" }: { person: Pick<Member, "name" | "photo">; size: number; loading?: "lazy" | "eager" }) {
  if (person.photo) {
    return (
      <Image
        className={`avatar ${styles.avatar}`}
        src={person.photo}
        unoptimized={person.photo.startsWith("/api/people/photos/") || person.photo.startsWith("https://lh3.googleusercontent.com/")}
        alt=""
        width={size}
        height={size}
        loading={loading}
      />
    );
  }
  const initials = person.name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map(initial)
    .join("")
    .toUpperCase();
  return (
    <svg aria-hidden className={`avatar ${styles.avatar}`} width={size} height={size} viewBox="0 0 40 40">
      <text x="20" y="25">{initials}</text>
    </svg>
  );
}
