import { renderToStaticMarkup } from "react-dom/server";
import { expect, it } from "vitest";
import { useLine } from "./for-you";

it("keeps new typing through a previous save and accepts a later external change when clean", () => {
  let turn = 0;
  function Flow() {
    const line = useLine(["Old", "Old", "First", "Second"][turn] ?? "External");
    switch (turn++) {
      case 0: line.write("First"); break;
      case 1: line.write("Second"); break;
      case 2:
        expect(line.value).toBe("Second");
        line.write("Second");
        break;
      case 3: expect(line.value).toBe("Second"); break;
      default: expect(line.value).toBe("External");
    }
    return null;
  }
  renderToStaticMarkup(<Flow />);
  expect(turn).toBeGreaterThanOrEqual(5);
});
