import type { WebGLRenderer } from "three";

/** Keep every interactive effect, but stop GPU work while the page is hidden. */
export function animateWhenVisible(renderer: WebGLRenderer, frame: () => void) {
  const resume = () => renderer.setAnimationLoop(document.hidden ? null : frame);
  document.addEventListener("visibilitychange", resume);
  resume();
  return () => {
    document.removeEventListener("visibilitychange", resume);
    renderer.setAnimationLoop(null);
  };
}
