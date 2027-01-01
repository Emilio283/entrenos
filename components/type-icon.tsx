import {
  BicepsFlexed,
  Dumbbell,
  HandFist,
  HeartPulse,
  Mountain,
  Shapes,
  Waves,
  type LucideIcon,
} from "lucide-react";
import type { TypeId } from "@/lib/data";

const ICONS: Record<TypeId, LucideIcon> = {
  gym: Dumbbell,
  calistenia: BicepsFlexed,
  natacion: Waves,
  kickboxing: HandFist,
  cardio: HeartPulse,
  escalada: Mountain,
  otro: Shapes,
};

export function TypeIcon({ type, size = 20 }: { type: TypeId; size?: number }) {
  const Icon = ICONS[type];
  return <Icon size={size} aria-hidden />;
}
