import { headers } from "next/headers";
import { connection } from "next/server";
import { Suspense } from "react";
import { Board } from "@/components/board";
import { PinForm } from "@/components/pin-form";
import { hasAccess } from "@/lib/auth";
import { listWorkouts } from "@/lib/store";

async function LoadedBoard() {
  await connection();
  if (!(await hasAccess())) return <PinForm />;
  const timeZone = (await headers()).get("x-vercel-ip-timezone") ?? "America/Montevideo";
  const workouts = await listWorkouts();
  const today = new Intl.DateTimeFormat("en-CA", { timeZone }).format(new Date());
  return <Board initialWorkouts={workouts} initialToday={today} />;
}

export default function Page() {
  return (
    <Suspense fallback={<main className="page loading" aria-busy="true" aria-label="Cargando" />}>
      <LoadedBoard />
    </Suspense>
  );
}
