import Image from "next/image";
import type { PersonId } from "@/lib/data";

/** Decorative: the name is always written next to it. */
export function Avatar({ person, size }: { person: PersonId | "grupo"; size: number }) {
  return (
    <Image
      className="avatar"
      src={`/fotos/${person}.jpg`}
      alt=""
      width={size}
      height={size}
      loading="eager"
    />
  );
}
