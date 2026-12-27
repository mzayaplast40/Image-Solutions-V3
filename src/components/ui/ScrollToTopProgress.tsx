import { useEffect, useState } from 'react';
import { ArrowUp } from 'lucide-react';
import { useApp } from '../../context/AppContext.tsx';
import { POLISH_STRINGS } from '../../i18n/polishStrings.ts';

const SIZE = 46;
const STROKE = 3;
const RADIUS = (SIZE - STROKE) / 2;
const CIRCUMFERENCE = 2 * Math.PI * RADIUS;

export function ScrollToTopProgress() {
  const { lang } = useApp();
  const copy = POLISH_STRINGS[lang];
  const [visible, setVisible] = useState(false);
  const [progress, setProgress] = useState(0);

  useEffect(() => {
    let ticking = false;
    const update = () => {
      const scrollTop = window.scrollY || document.documentElement.scrollTop;
      const docHeight = document.documentElement.scrollHeight - window.innerHeight;
      const pct = docHeight > 0 ? Math.min(1, Math.max(0, scrollTop / docHeight)) : 0;
      setVisible(scrollTop > 320);
      setProgress(pct);
      ticking = false;
    };

    const onScroll = () => {
      if (!ticking) {
        ticking = true;
        window.requestAnimationFrame(update);
      }
    };

    update();
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll, { passive: true });
    return () => {
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', onScroll);
    };
  }, []);

  if (!visible) return null;

  const dashOffset = CIRCUMFERENCE * (1 - progress);

  return (
    <button
      type="button"
      onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
      aria-label={copy.scrollTopAria}
      title={copy.scrollTopAria}
      className="scroll-top-ring group fixed bottom-5 start-5 z-40 inline-flex h-[46px] w-[46px] cursor-pointer items-center justify-center rounded-full bg-[var(--bg-surface)]/95 text-[var(--text-primary)] shadow-lg backdrop-blur-md transition-all hover:scale-105 hover:text-[var(--nav-hover-gold)] print:hidden"
    >
      <svg
        width={SIZE}
        height={SIZE}
        viewBox={`0 0 ${SIZE} ${SIZE}`}
        className="pointer-events-none absolute inset-0 -rotate-90"
        aria-hidden="true"
      >
        <defs>
          <linearGradient id="scroll-ring-grad" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="var(--nav-active-color)" />
            <stop offset="100%" stopColor="var(--nav-hover-gold)" />
          </linearGradient>
        </defs>
        <circle
          cx={SIZE / 2}
          cy={SIZE / 2}
          r={RADIUS}
          fill="none"
          stroke="var(--border-subtle)"
          strokeWidth={STROKE}
        />
        <circle
          cx={SIZE / 2}
          cy={SIZE / 2}
          r={RADIUS}
          fill="none"
          stroke="url(#scroll-ring-grad)"
          strokeWidth={STROKE}
          strokeLinecap="round"
          strokeDasharray={CIRCUMFERENCE}
          strokeDashoffset={dashOffset}
        />
      </svg>
      <ArrowUp className="relative z-10 h-4 w-4 transition-transform group-hover:-translate-y-0.5" aria-hidden="true" />
    </button>
  );
}
