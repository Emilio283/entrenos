import { useText } from "@/components/language";
import type { MenuItem } from "@/components/ui/menu";

export function useDeleteConfirmation(busy: boolean): NonNullable<MenuItem["confirm"]> {
  const { t } = useText();
  return {
    title: t.post.confirm,
    cancelLabel: t.post.cancel,
    confirmLabel: t.post.deleteAll,
    busyLabel: busy ? t.camera.saving : undefined,
    children: <p>{t.post.consequences}</p>,
  };
}
