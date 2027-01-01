type Duration = "touch" | "adjust" | "surface" | "hinge";

export function reducedMotion() {
  return typeof matchMedia === "undefined" || matchMedia("(prefers-reduced-motion: reduce)").matches;
}

export function motion(name: Duration, curve: "press" | "arrive" = name === "touch" ? "press" : "arrive") {
  if (reducedMotion()) return { duration: 0, easing: "linear" };
  const styles = getComputedStyle(document.documentElement);
  return {
    duration: parseFloat(styles.getPropertyValue("--" + name)) || 0,
    easing: styles.getPropertyValue("--" + curve).trim() || "linear",
  };
}
