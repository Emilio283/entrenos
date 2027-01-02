import { renderToStaticMarkup } from "react-dom/server";
import { expect, it, vi } from "vitest";
import { LanguageProvider } from "@/components/language";
import { RemoveSheet } from "./remove-sheet";

it("explains deletion across groups and defaults to cancel in both languages", () => {
  const remove = vi.fn();
  for (const language of ["es", "en"] as const) {
    const html = renderToStaticMarkup(
      <LanguageProvider language={language} theme={null}>
        <RemoveSheet mine busy={false} failed={false} onClose={vi.fn()} onRemove={remove} />
      </LanguageProvider>
    );
    expect(html).toContain(language === "es" ? "Eliminar de todos los grupos" : "Delete from all groups");
    expect(html).toContain(language === "es"
      ? "Se borran las fotos y se descuenta el entreno de cada participante."
      : "The photos will be deleted and each participant’s workout count will go down by one.");
    expect(html).toMatch(/<button[^>]*autofocus[^>]*>Cancel(ar)?<\/button>/i);
  }
  expect(remove).not.toHaveBeenCalled();
});
