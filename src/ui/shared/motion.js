const active = new WeakMap();

export const reducedMotion = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

export function playMotion(element, frames, duration) {
  if (!element?.animate || reducedMotion()) return;
  active.get(element)?.cancel();
  const animation = element.animate(frames, { duration, easing: "cubic-bezier(.2,.75,.25,1)" });
  active.set(element, animation);
  animation.finished.catch(() => {}).finally(() => {
    if (active.get(element) === animation) active.delete(element);
  });
}

export function revealPanel(element) {
  playMotion(element, [
    { opacity: 0.7, transform: "translateY(7px)" },
    { opacity: 1, transform: "translateY(0)" }
  ], 240);
}
