"use client";

import field from "@/components/ui/field.module.css";
import { useState, type RefObject } from "react";
import { useText } from "../language";
import { Confirmation } from "../ui/confirmation";
import type { Row } from "./person-menu";

export type Decision = { action: "leave" | "remove" | "demote" | "destroy"; person?: Row };

export function destination(action: Decision["action"] | "promote", self: boolean, href: string, undo: string) {
  if (action === "leave" || action === "destroy") return "/?groups=1&undo=" + undo;
  if (action === "demote" && self) return href + "/admin?view=people";
}

export function successors(person: Row | undefined, people: Row[]) {
  if (!person?.self || !person.admin) return;
  const choices = people.filter(p => !p.self && !p.invitation && p.joined && !p.left);
  if (!choices.some(p => p.admin)) return choices;
}

export function canConfirm(choices: Row[] | undefined, value: string, name?: string) {
  if (name !== undefined) return value === name;
  return !choices || choices.some(p => p.id === value);
}

export function Confirm({ decision, name, people, close, run, busy, error, returnFocus }: {
  decision: Decision; name: string; people: Row[]; close: () => void;
  run: (replacement?: string) => void; busy: boolean; error: string;
  returnFocus?: RefObject<HTMLElement | null>;
}) {
  const { t: labels } = useText();
  const t = labels.groups;
  const [value, setValue] = useState("");
  const { action, person } = decision;
  const choices = successors(person, people);
  const destroy = action === "destroy";
  const title = destroy ? t.destroyTitle
    : action === "leave" ? t.leaveTitle
    : action === "demote" ? t.stepDown : person?.invitation ? t.withdraw
    : t.removeTitle(person?.name || person?.email || "");
  return <Confirmation title={title} cancelLabel={labels.camera.cancel} danger={destroy || action === "remove"}
    confirmLabel={destroy ? labels.delete : person?.invitation ? t.revoke : action === "demote" ? t.stepDown :
      action === "leave" ? t.exit : t.remove}
    disabled={!canConfirm(choices, value, destroy ? name : undefined)} error={error}
    busyLabel={busy ? labels.camera.saving : undefined} returnFocus={returnFocus}
    onCancel={close} onConfirm={() => run(choices ? value : undefined)}>
    {destroy && <>
      <p>{t.keeps}</p>
      <label>{t.typeGroupName}
        <input className={field.field} data-hold={busy} data-leave={value || undefined} type="text" autoComplete="off" autoCapitalize="off" spellCheck={false} placeholder={name}
          value={value} onChange={event => setValue(event.target.value)} />
      </label>
    </>}
    {action === "remove" && <p>{person?.invitation ? t.revokeInfo(person.email!) : t.warning}</p>}
    {action === "leave" && <p>{t.yours}</p>}
    {choices && (choices.length ? <p><label>{t.successor}
      <select value={value} onChange={event => setValue(event.target.value)}>
        <option value="">{t.chooseSuccessor}</option>
        {choices.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
      </select>
    </label></p> : <p>{t.wait}</p>)}
  </Confirmation>;
}
