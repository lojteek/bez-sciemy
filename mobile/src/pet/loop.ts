// Wspólna pętla scen zwierzaka: fizyka liczy się w każdej klatce (płynne gesty), a rysowanie stanu do Reacta
// najwyżej `fps` razy na sekundę (mniej przerysowań). W tle aplikacji pętla stoi całkiem, a po powrocie
// rusza bez skoku czasu. Przy ograniczeniu ruchu rysujemy rzadziej.
import { AccessibilityInfo, AppState } from 'react-native';

let reduceMotion = false;
void AccessibilityInfo.isReduceMotionEnabled().then((r) => (reduceMotion = r));
AccessibilityInfo.addEventListener?.('reduceMotionChanged', (r: boolean) => (reduceMotion = r));

export const prefersReducedMotion = () => reduceMotion;

/** `fn(now, dt, draw)` — `draw` = czas przekazać migawkę do stanu. Zwraca funkcję zatrzymania. */
export function startLoop(fn: (now: number, dt: number, draw: boolean) => void, fps = 30): () => void {
  let raf = 0;
  let last = performance.now();
  let lastDraw = 0;
  let active = AppState.currentState !== 'background';
  const tick = (now: number) => {
    const dt = Math.min(0.05, Math.max(0, (now - last) / 1000));
    last = now;
    const every = 1000 / (reduceMotion ? Math.min(fps, 15) : fps);
    const draw = now - lastDraw >= every - 1;
    if (draw) lastDraw = now;
    fn(now, dt, draw);
    if (active) raf = requestAnimationFrame(tick);
  };
  const sub = AppState.addEventListener('change', (s) => {
    const was = active;
    active = s !== 'background';
    if (active && !was) {
      last = performance.now(); // bez skoku po powrocie
      raf = requestAnimationFrame(tick);
    }
  });
  raf = requestAnimationFrame(tick);
  return () => {
    active = false;
    cancelAnimationFrame(raf);
    sub.remove();
  };
}
