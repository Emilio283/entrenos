"use client";

import { useState } from "react";

export function PinForm() {
  const [pin, setPin] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    const res = await fetch("/api/session", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ pin }),
    }).catch(() => null);
    if (res?.ok) return window.location.reload();
    setError(
      res?.status === 401
        ? "Ese PIN no es. Fijate en el grupo y probá de nuevo."
        : "No se pudo entrar. Revisá la conexión y probá de nuevo.",
    );
    setBusy(false);
  }

  return (
    <main className="page gate">
      <h1>Entrenos</h1>
      <form onSubmit={submit}>
        <label htmlFor="pin">PIN del grupo</label>
        <input
          id="pin"
          inputMode="numeric"
          autoComplete="off"
          required
          value={pin}
          onChange={(e) => setPin(e.target.value)}
          aria-describedby="pin-help"
          aria-invalid={Boolean(error)}
        />
        <p id="pin-help" role="status" className={error ? "pin-error" : undefined}>
          {error || "Lo ponés una sola vez en este celular."}
        </p>
        <button className="primary" disabled={busy}>
          {busy ? "Entrando…" : "Entrar"}
        </button>
      </form>
    </main>
  );
}
