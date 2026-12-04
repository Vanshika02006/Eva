import { lazy, Suspense, useEffect, useRef, useState } from 'react';
import { MOOD_COLORS, orbTarget } from '../lib/orbMoods.js';

/** CSS fallback while three.js loads, or when WebGL is unavailable. */
function OrbFallback({ mood = 'calm', className = '' }) {
  const [a, b] = MOOD_COLORS[mood] || MOOD_COLORS.calm;
  return (
    <div className={`flex items-center justify-center ${className}`} aria-hidden>
      <div className="aspect-square w-[46%] rounded-full blur-[1px]" style={{ background: `radial-gradient(circle at 35% 30%, #fff8 0%, ${a} 30%, ${b} 75%)`, boxShadow: `0 0 80px ${a}66` }} />
    </div>
  );
}

const OrbCanvasLazy = lazy(() => import('./OrbCanvas.jsx'));

/**
 * Eva's 3D orb. `mood` = an emotion id, `state` = idle | thinking | listening | speaking.
 * `onReady(handle)` exposes the imperative engine handle (for scroll-driven scenes).
 */
export default function Orb({ mood = 'calm', state = 'idle', className = '', particles = false, interactive = true, onReady, label }) {
  const [failed, setFailed] = useState(false);
  if (failed) return <OrbFallback mood={mood} className={className} />;
  return (
    <div className={`${/\b(absolute|fixed)\b/.test(className) ? '' : 'relative '}${className}`} role={label ? 'img' : undefined} aria-label={label} aria-hidden={label ? undefined : true}>
      <Suspense fallback={<OrbFallback mood={mood} className="absolute inset-0" />}>
        <OrbCanvasLazy mood={mood} state={state} particles={particles} interactive={interactive} onReady={onReady} onFail={() => setFailed(true)} />
      </Suspense>
    </div>
  );
}

export { orbTarget };

// Small hook: keep a handle in sync with mood/state props.
export function useOrbSync(handle, mood, state) {
  const first = useRef(true);
  useEffect(() => {
    if (!handle) return;
    if (first.current) { handle.snap(orbTarget(mood, state)); first.current = false; }
    else handle.setTarget(orbTarget(mood, state));
  }, [handle, mood, state]);
}
