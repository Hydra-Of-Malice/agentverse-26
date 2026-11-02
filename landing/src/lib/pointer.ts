/** One pointer listener for the whole page. `nx`/`ny` run from -1 to 1 with +y up, like WebGL. */
export const pointer = { x: window.innerWidth / 2, y: window.innerHeight / 2, nx: 0, ny: 0, active: false };

window.addEventListener(
  "pointermove",
  (e) => {
    pointer.x = e.clientX;
    pointer.y = e.clientY;
    pointer.nx = (e.clientX / window.innerWidth) * 2 - 1;
    pointer.ny = -((e.clientY / window.innerHeight) * 2 - 1);
    pointer.active = true;
  },
  { passive: true },
);
document.addEventListener("pointerleave", () => (pointer.active = false));
