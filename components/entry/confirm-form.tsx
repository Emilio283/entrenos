"use client";

import { useEffect, useRef, type ReactNode } from "react";

export function ConfirmForm({ className, children }: { className?: string; children: ReactNode }) {
  const sent = useRef(false);
  useEffect(() => {
    const again = () => { sent.current = false; };
    window.addEventListener("pageshow", again);
    return () => window.removeEventListener("pageshow", again);
  }, []);
  return <form className={className} action="/api/me/confirm" method="post" encType="multipart/form-data"
    onSubmit={event => {
      if (sent.current) event.preventDefault();
      sent.current = true;
    }}>{children}</form>;
}
