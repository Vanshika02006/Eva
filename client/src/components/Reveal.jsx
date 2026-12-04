import { useEffect, useRef, useState } from 'react';

/** Fades/slides children in when they scroll into view. `delay` in ms for staggering. */
export default function Reveal({ as: Tag = 'div', delay = 0, y = 18, className = '', children, once = true, ...rest }) {
  const ref = useRef(null);
  const [shown, setShown] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) { setShown(true); return; }
    const io = new IntersectionObserver(([e]) => {
      if (e.isIntersecting) { setShown(true); if (once) io.disconnect(); }
      else if (!once) setShown(false);
    }, { rootMargin: '0px 0px -8% 0px', threshold: 0.12 });
    io.observe(el);
    return () => io.disconnect();
  }, [once]);
  return (
    <Tag ref={ref} className={`reveal ${shown ? 'is-shown' : ''} ${className}`} style={{ '--reveal-delay': `${delay}ms`, '--reveal-y': `${y}px` }} {...rest}>
      {children}
    </Tag>
  );
}
