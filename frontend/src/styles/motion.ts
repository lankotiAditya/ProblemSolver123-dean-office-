import type { Transition } from "framer-motion";
export const timing = {
  quick: 150,
  ui: 250,
  settle: 400,
  scene: 650,
  opening: 1500,
  stagger: 45,
  slow: 2.5,
};
export const soft: Transition = {
  type: "spring",
  mass: 1,
  stiffness: 220,
  damping: 27,
};
export const bounce: Transition = {
  type: "spring",
  mass: 1,
  stiffness: 250,
  damping: 19,
};
export const cssSoft =
  "linear(0,.013,.046,.094,.151,.213,.278,.344,.408,.469,.527,.581,.63,.676,.717,.754,.787,.817,.843,.866,.886,.904,.919,.932,.943,.953,.961,.968,.974,.979,.983,.987,.989,.992,.994,.995,.997,.998,1)";
let motionScale = 1;
let reduce = false;
export const seconds = (ms: number) =>
  (reduce ? timing.quick : ms * motionScale) / 1000;
export function installMotion(scale = 1, reduced = false) {
  motionScale = scale;
  reduce = reduced;
  Object.assign(
    soft,
    reduced
      ? { type: "tween", duration: timing.quick / 1000 }
      : {
          type: "spring",
          mass: 1,
          stiffness: 220 / (scale * scale),
          damping: 27 / scale,
        },
  );
  Object.assign(
    bounce,
    reduced
      ? { type: "tween", duration: timing.quick / 1000 }
      : {
          type: "spring",
          mass: 1,
          stiffness: 250 / (scale * scale),
          damping: 19 / scale,
        },
  );
  const s = document.documentElement.style;
  for (const [key, ms] of Object.entries(timing))
    if (key !== "slow")
      s.setProperty(
        `--motion-${key}`,
        `${reduced ? timing.quick : ms * scale}ms`,
      );
  s.setProperty("--ease-soft", cssSoft);
  s.setProperty(
    "--ease-bounce",
    "linear(0,.108,.339,.59,.801,.951,1.039,1.077,1.082,1.069,1.048,1.028,1.012,1.001,.995,.993,.993,.995,.997,1)",
  );
  document.documentElement.dataset.motion = reduced ? "reduced" : "full";
}
export function transitionView(update: () => void) {
  const doc = document as Document & {
    startViewTransition?: (cb: () => void) => {
      finished: Promise<void>;
      ready?: Promise<void>;
      updateCallbackDone?: Promise<void>;
    };
  };
  if (
    doc.startViewTransition &&
    document.documentElement.dataset.motion !== "reduced"
  ) {
    const transition = doc.startViewTransition(update);
    void transition.ready?.catch(() => {});
    void transition.finished.catch(() => {});
    return transition;
  }
  update();
  return null;
}
