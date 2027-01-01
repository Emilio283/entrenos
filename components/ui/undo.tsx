"use client";

import { createContext, useContext, type ReactNode } from "react";

type Offer = (text: string, undo: () => void | Promise<void>) => void;

const Context = createContext<Offer>(() => {});

export function UndoProvider({ children }: { children: ReactNode }) {
  return <Context value={() => {}}>{children}</Context>;
}

export const useUndo = () => useContext(Context);
