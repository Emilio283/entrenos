import Image from "next/image";
import type { PersonId } from "@/lib/data";

/** Decorativo: el nombre siempre aparece escrito al lado. */
export function Avatar({ person, size }: { person: PersonId; size: number }) {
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
