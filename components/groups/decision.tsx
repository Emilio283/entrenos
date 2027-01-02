"use client";

import { Feedback } from "@/components/ui/feedback";
import field from "@/components/ui/field.module.css";
import { List } from "@/components/ui/list";
import { useState } from "react";
import { Avatar } from "../avatar";
import { useText } from "../language";
import { Button } from "../ui/button";
import { Sheet } from "../ui/sheet";
import type { Row } from "./person-menu";
import styles from "./groups.module.css";

export type Decision = { action: "leave" | "remove" | "demote" | "destroy"; person?: Row };

export function Confirm({ decision, name, people, close, run, busy, error }: {
  decision: Decision; name: string; people: Row[]; close: () => void;
  run: (replacement?: string) => void; busy: boolean; error: string;
}) {
  const { t: { groups: t, camera } } = useText();
  const [typed, setTyped] = useState("");
  const { action, person } = decision;
  const others = people.filter(p => !p.self && !p.invitation);
  const handover = person?.self && person.admin && !others.some(p => p.admin);
  const choices = others.filter(p => p.joined);
  const title = person?.invitation ? t.withdraw : action === "destroy" ? name : action === "remove" && person
    ? (!person.joined && person.email ? person.email : person.name) : action === "leave" ? t.leave : t.stepDown;
  return <Sheet open title={title} kind="bottom" onClose={close}>
    <div data-hold={busy} data-leave={typed || undefined} className={styles.stack}>
      <h2>{title}</h2>
      {action === "destroy" && <>
        <p>{t.confirm}</p>
        <input className={field.field} aria-label={t.groupName} value={typed} onChange={event => setTyped(event.target.value)} />
      </>}
      {action === "remove" && <p>{person?.invitation ? (person.joined ? t.revokeAccount : t.revokeInfo)(person.email!) : t.warning}</p>}
      {action === "leave" && <p>{t.yours}</p>}
      <Feedback reserve={action === "destroy"}>{error}</Feedback>
      {handover ? <>
        <p>{choices.length ? t.handover : t.wait}</p>
        <List names={choices.map(p => p.name)} expanded>{choices.map(p => <Button className={styles.candidate} key={p.id} disabled={busy} kind="quiet" onClick={() => run(p.id)}>
          <Avatar person={p} size={40} /><span>{p.name}</span>
        </Button>)}</List>
      </> : <Button kind="danger" busyLabel={busy ? camera.saving : undefined} disabled={action === "destroy" && typed !== name} onClick={() => run()}>
        {person?.invitation ? t.revoke : action === "leave" ? t.exit : action === "demote" ? t.stepDown : t[action]}
      </Button>}
    </div>
  </Sheet>;
}
