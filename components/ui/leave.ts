import { createContext, useContext } from "react";

export function pendingWork(node: Pick<Element, "querySelector">) {
  if (node.querySelector('[data-draft][aria-busy="true"]')) return "saving";
  if (node.querySelector("[data-draft]:not([data-untouched])")) return "unsaved";
}

export const LeaveContext = createContext((run: () => void) => run());

export const useLeave = () => useContext(LeaveContext);
