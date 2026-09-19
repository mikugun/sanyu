"use client";

import { useEffect, useState, type CSSProperties } from 'react';
import { getSkyMoment, type SkyMoment } from '../lib/sky-clock';

export function useSkyMoment() {
  const [moment, setMoment] = useState<SkyMoment | null>(null);

  useEffect(() => {
    let timer: ReturnType<typeof setInterval> | undefined;
    const sync = () => setMoment(getSkyMoment(new Date()));
    const resume = () => {
      clearInterval(timer);
      if (document.visibilityState !== 'hidden') {
        sync();
        timer = setInterval(sync, 1000);
      }
    };
    resume();
    document.addEventListener('visibilitychange', resume);
    window.addEventListener('focus', resume);
    return () => {
      clearInterval(timer);
      document.removeEventListener('visibilitychange', resume);
      window.removeEventListener('focus', resume);
    };
  }, []);

  return moment;
}

export function AmbientSky({ compact = false }: { compact?: boolean }) {
  const moment = useSkyMoment();

  if (!moment) return null;
  const { body, phase, x, y, warmth, visibility, tint, haze, light, glow } = moment;
  const style = {
    '--sky-x': `${x}%`, '--sky-y': `${y}%`,
    '--sky-warmth': warmth, '--sky-visibility': visibility,
    '--sky-tint': tint, '--sky-haze': haze,
    '--sky-light': light, '--sky-glow': glow,
  } as CSSProperties;

  return <div className={`ambient-sky ${compact ? 'ambient-sky-compact' : ''}`}
    style={style} aria-hidden="true" data-phase={phase} data-body={body}>
    <div className="sky-wash" />
    <div className="sky-orbit">
      <div key={body} className={`sky-body sky-${body}`}>
        <div className="sky-halo" />
        <div className="sky-disc"><span className="sky-disc-warm" /></div>
      </div>
    </div>
  </div>;
}
