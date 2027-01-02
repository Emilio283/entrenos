"use client";

import Link from "next/link";
import { createContext, useContext, type ReactNode } from "react";
import { useGroup } from "@/components/group/context";

export const ProfileQuery = createContext("");

type Props = { person: string; children: ReactNode; className?: string; replace?: boolean; onNavigate?: () => void; month?: string };

export function ProfileLink({ person, month, ...props }: Props) {
  const { id } = useGroup();
  const query = useContext(ProfileQuery) || (month ? "month=" + month : "");
  const path = `/g/${encodeURIComponent(id)}/personas/${encodeURIComponent(person)}`;
  return <Link {...props} href={query ? path + "?" + query : path} />;
}
