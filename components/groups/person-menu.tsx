"use client";

import { Pencil, Shield, UserMinus } from "lucide-react";
import type { Member } from "@/lib/domain/types";
import { useText } from "../language";
import { Menu, type MenuItem } from "../ui/menu";

export type Row = Member & { count?: number; invitation?: string; undo?: string; fixed?: boolean; email: string | null; admin: boolean; self: boolean };
export type PersonAction = "edit" | "remove" | "promote" | "demote";

export function PersonMenu({ person, select }: { person: Row; select: (action: PersonAction) => void }) {
  const { t: labels } = useText();
  const t = labels.groups;
  const label = (person.invitation || !person.joined) && person.email ? person.email : person.name;
  const action = !person.email || person.invitation || !person.joined ? "edit" : person.admin ? "demote" : "promote";
  const items: MenuItem[] = [{
    label: !person.email ? t.addEmail : person.self ? t.stepDown : t[action],
    icon: action === "edit" ? Pencil : Shield, onSelect: () => select(action),
  }];
  if (person.email && !person.invitation && person.joined && !person.self && !person.admin && !person.fixed) {
    items.push({ label: labels.person.change, icon: Pencil, onSelect: () => select("edit") });
  }
  if (!person.self) {
    items.push({ label: person.invitation ? t.withdraw : t.remove, icon: UserMinus, onSelect: () => select("remove") });
  }
  return <Menu label={t.options(label)} items={items} />;
}
