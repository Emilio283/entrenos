"use client";

import { focusCreatedGroup } from "../groups/created";
import Link from "next/link";
import { Avatar } from "../avatar";
import { peopleHref } from "../groups/panel";
import { useText } from "../language";
import { useGroup } from "./context";
import s from "../dashboard/dashboard.module.css";

export function PeopleLink() {
  const { id, name, members } = useGroup();
  const { t } = useText();
  return <Link ref={link => focusCreatedGroup(id, link)} href={peopleHref(id)} className={s.people}>
    <h1 title={name}>{name}</h1>
    <span>
      {members.slice(0, 4).map(person => <Avatar key={person.id} person={person} size={23} loading="lazy" />)}
      {t.dashboard.members(members.length)}
    </span>
  </Link>;
}
