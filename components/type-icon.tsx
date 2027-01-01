import { isBuiltIn } from "@/lib/domain/group-types";
import type { BuiltInType, WorkoutType } from "@/lib/domain/types";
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

const ICONS: Record<BuiltInType, LucideIcon> = {
  gym: Dumbbell,
  calistenia: BicepsFlexed,
  natacion: Waves,
  kickboxing: HandFist,
  cardio: HeartPulse,
  escalada: Mountain,
  otro: Shapes,
};

export function TypeIcon({ type, size = 20 }: { type: WorkoutType; size?: number }) {
  const Icon = ICONS[isBuiltIn(type) ? type : "otro"];
  return <Icon size={size} aria-hidden />;
}
