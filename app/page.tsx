import { headers } from "next/headers";
import { connection } from "next/server";
import { Suspense } from "react";
import { Board } from "@/components/board";
import { PinForm } from "@/components/pin-form";
import { hasAccess } from "@/lib/auth";
import { readBoard } from "@/lib/board";

async function LoadedBoard() {
  await connection();
  if (!(await hasAccess())) return <PinForm />;
  const timeZone = (await headers()).get("x-vercel-ip-timezone") ?? "America/Montevideo";
  const { people, workouts } = await readBoard();
  const today = new Intl.DateTimeFormat("en-CA", { timeZone }).format(new Date());
  return <Board people={people} initialWorkouts={workouts} initialToday={today} />;
}

export default function Page() {
  return (
    <Suspense fallback={<main className="page loading" aria-busy="true" aria-label="Cargando" />}>
      <LoadedBoard />
    </Suspense>
  );
}
