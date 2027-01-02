import { Children, isValidElement, useState, type ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, test } from "vitest";
import Image from "next/image";
import { WorkoutImage } from "./workout-image";

test.each([false, true, "gallery"] as const)("a deleted photo falls back to the type and a missing type leaves no broken frame (indicator=%s)", indicator => {
  const sources: ReactNode[] = [];
  function Frame() {
    const [photo, select] = useState("a");
    const view = WorkoutImage({ photo, indicator, fallback: "/gym.jpg", children: "No photo" });
    if (!isValidElement<{ children: ReactNode }>(view)) {
      sources.push(view);
      if (photo === "a") select("b");
      return view;
    }
    const image = Children.toArray(view.props.children).find(child => isValidElement(child) && child.type === Image);
    if (!isValidElement<{ src: string; onError: () => void }>(image)) throw new Error("Missing image");
    sources.push(image.props.src);
    if (photo === "a") image.props.onError();
    return null;
  }
  renderToStaticMarkup(<Frame />);
  expect(sources).toEqual(["/api/photos/a", "/gym.jpg", "No photo", "/api/photos/b"]);
});
