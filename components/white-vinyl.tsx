"use client";

import type { CSSProperties, ReactNode } from 'react';
import { useSkyMoment } from './ambient-sky';

/** Keep the reflected light still while only the record turns during playback. */
export function WhiteVinyl({ playing, children }: { playing: boolean; children: ReactNode }) {
  const sky = useSkyMoment();
  return <div className="vinyl-player" style={{
    '--record-light': sky?.light ?? '250 222 164',
    '--record-glow': sky ? sky.glow * sky.visibility : 0,
    '--record-light-x': `${sky?.x ?? 50}%`,
  } as CSSProperties}>
    <div className={`white-vinyl ${playing ? 'is-playing' : ''}`}>
      <div className="vinyl-rotation">
        <div className="vinyl-grooves" aria-hidden="true" />
        <div className="vinyl-label">{children}</div>
      </div>
      <div className="vinyl-reflection" aria-hidden="true" />
      <span className="vinyl-spindle" aria-hidden="true" />
    </div>
  </div>;
}
