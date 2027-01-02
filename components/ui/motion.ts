type Duration = "touch" | "adjust" | "surface" | "hinge";

export function reducedMotion() {
  return typeof matchMedia === "undefined" || matchMedia("(prefers-reduced-motion: reduce)").matches;
}

export function motion(name: Duration, curve: "press" | "arrive" = name === "touch" ? "press" : "arrive") {
  if (reducedMotion()) return { duration: 0, easing: "linear" };
  const styles = getComputedStyle(document.documentElement);
  const time = styles.getPropertyValue("--" + name).trim();
  return {
    // The build writes 280ms as .28s.
    duration: Math.round(parseFloat(time) * (time.endsWith("ms") ? 1 : 1000)) || 0,
    easing: styles.getPropertyValue("--" + curve).trim() || "linear",
  };
}
