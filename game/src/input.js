// input.js — keyboard + mouse state. WASD/arrows move, Shift dashes,
// Space fires the compass, C drops chalk, click sets a walk-to target.
export const keys = new Set();
export const pressed = new Set();
export let mouse = { x: 0, y: 0, clicked: false };

export function attachInput(canvas, toView) {
  window.addEventListener('keydown', (e) => {
    const k = e.key.toLowerCase();
    if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].includes(k)) e.preventDefault();
    if (!keys.has(k)) pressed.add(k);
    keys.add(k);
  });
  window.addEventListener('keyup', (e) => keys.delete(e.key.toLowerCase()));
  window.addEventListener('blur', () => keys.clear());
  canvas.addEventListener('pointermove', (e) => { mouse = { ...mouse, ...toView(e) }; });
  canvas.addEventListener('pointerdown', (e) => { mouse = { ...toView(e), clicked: true }; });
}

export function moveVector() {
  let x = 0; let y = 0;
  if (keys.has('a') || keys.has('arrowleft')) x -= 1;
  if (keys.has('d') || keys.has('arrowright')) x += 1;
  if (keys.has('w') || keys.has('arrowup')) y -= 1;
  if (keys.has('s') || keys.has('arrowdown')) y += 1;
  if (x && y) { x *= Math.SQRT1_2; y *= Math.SQRT1_2; }
  return { x, y };
}

export function endFrame() {
  pressed.clear();
  mouse.clicked = false;
}
