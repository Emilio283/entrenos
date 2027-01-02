"use client";

import { Loading } from "@/components/ui/feedback";
import { Logo } from "@/components/logo";

export default function LoadingPage() {
  return <main className="brand-state" role="status"><Logo /><Loading /></main>;
}
