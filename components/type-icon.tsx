import type { WorkoutType } from "@/lib/domain/types";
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

const ICONS: Record<WorkoutType, LucideIcon> = {
  gym: Dumbbell,
  calistenia: BicepsFlexed,
  natacion: Waves,
  kickboxing: HandFist,
  cardio: HeartPulse,
  escalada: Mountain,
  otro: Shapes,
};

export function TypeIcon({ type, size = 20 }: { type: WorkoutType; size?: number }) {
  const Icon = ICONS[type];
  return <Icon size={size} aria-hidden />;
}
