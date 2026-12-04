import { useEffect, useRef, useState } from 'react';
import { createOrb } from '../three/orbEngine.js';
import { useOrbSync } from './Orb.jsx';

export default function OrbCanvas({ mood, state, particles, interactive, onReady, onFail }) {
  const ref = useRef(null);
  const [handle, setHandle] = useState(null);

  useEffect(() => {
    const h = createOrb(ref.current, { particles, interactive });
    if (!h) { onFail?.(); return; }
    setHandle(h);
    onReady?.(h);
    return () => h.dispose();
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  useOrbSync(onReady ? null : handle, mood, state); // scroll-driven scenes control the orb themselves
  return <canvas ref={ref} className="absolute inset-0 h-full w-full" />;
}
