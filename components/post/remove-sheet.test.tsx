import { renderToStaticMarkup } from "react-dom/server";
import { expect, it, vi } from "vitest";
import { LanguageProvider } from "@/components/language";
import { Confirmation } from "@/components/ui/confirmation";
import { useDeleteConfirmation } from "./remove-sheet";

it("explains deletion across groups and defaults to cancel in both languages", () => {
  const remove = vi.fn();
  function Question() {
    return <Confirmation {...useDeleteConfirmation(false)} onCancel={vi.fn()} onConfirm={remove} />;
  }
  for (const language of ["es", "en"] as const) {
    const html = renderToStaticMarkup(
      <LanguageProvider language={language} theme={null}>
        <Question />
      </LanguageProvider>
    );
    expect(html).toContain(language === "es" ? "¿Eliminar el entreno de todos los grupos?" : "Delete this workout from all groups?");
    expect(html).toContain(language === "es"
      ? "Se borran las fotos y se descuenta el entreno de cada participante."
      : "The photos will be deleted and each participant’s workout count will go down by one.");
    expect(html.match(/<button[^>]*>([^<]+)/)?.[1]).toBe(language === "es" ? "Cancelar" : "Cancel");
    expect(html.match(/<button[^>]*data-kind="danger"[^>]*>([^<]+)/)?.[1]).toBe(language === "es" ? "Eliminar" : "Delete");
    expect(html).not.toContain("<dialog");
  }
  expect(remove).not.toHaveBeenCalled();
});
