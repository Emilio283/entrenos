import { Empty } from "@/components/ui/feedback";
import { useText } from "./language";
import { Logo } from "./logo";
import { Button } from "./ui/button";

export function EmptyGroup({ add, busy }: { add: () => void; busy?: boolean }) {
  const { t } = useText();
  return <section className="brand-state">
    <Logo /><Empty>{t.noWorkouts}</Empty>
    <Button disabled={busy} onClick={add}>{t.addFirst}</Button>
  </section>;
}
