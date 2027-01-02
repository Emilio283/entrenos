import { useText } from "@/components/language";
import type { MenuItem } from "@/components/ui/menu";

export function useDeleteConfirmation(busy: boolean, refusal?: string): NonNullable<MenuItem["confirm"]> {
  const { t } = useText();
  return {
    title: t.post.confirm,
    cancelLabel: t.post.cancel,
    confirmLabel: t.delete,
    busyLabel: busy ? t.camera.saving : undefined,
    failure: refusal ?? t.camera.eraseFailed,
    children: <p>{t.post.consequences}</p>,
  };
}
