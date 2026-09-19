/** A quiet, illustrative day on the device's local clock, not a location-based ephemeris.
 * Sunrise is fixed at 08:00; sunset starts at 18:00 and finishes at 19:00.
 * The illustrated moon follows a complementary 19:00–08:00 night arc.
 */
export interface SkyMoment {
  hour: number;
  phase: 'dawn' | 'day' | 'dusk' | 'night';
  body: 'sun' | 'moon';
  x: number;
  y: number;
  warmth: number;
  visibility: number;
  tint: string;
  haze: number;
  light: string;
  glow: number;
}

const clamp = (n: number) => Math.max(0, Math.min(1, n));
const smooth = (n: number) => { const t = clamp(n); return t * t * (3 - 2 * t); };
const palette: [number, number[], number][] = [
  [0, [142, 157, 184], .075], [6, [145, 159, 183], .075],
  [7, [173, 176, 175], .09], [8, [226, 188, 143], .13],
  [9, [232, 216, 181], .07], [12, [217, 229, 222], .045],
  [16, [224, 214, 189], .06], [18, [229, 175, 139], .13],
  [19, [190, 158, 165], .10], [20, [146, 160, 184], .075],
  [24, [142, 157, 184], .075],
];
// The source light changes gently; its strength is separate from the page wash.
const lightPalette: [number, number[], number][] = [
  [0, [184, 208, 238], .32], [2, [190, 213, 239], .34],
  [6, [190, 203, 224], .23], [8, [241, 186, 115], .46],
  [10, [250, 222, 164], .62], [13.5, [255, 240, 198], .72],
  [17, [246, 195, 134], .58], [18, [239, 157, 104], .5],
  [19, [218, 190, 194], .23], [21, [182, 207, 238], .3],
  [24, [184, 208, 238], .32],
];

export function getSkyMoment(date: Date): SkyMoment {
  const hour = date.getHours() + date.getMinutes() / 60 + date.getSeconds() / 3600;
  const sun = hour >= 8 && hour < 19;
  const progress = sun ? (hour - 8) / 11 : ((hour < 8 ? hour + 24 : hour) - 19) / 13;
  const sunset = clamp(hour - 18);
  const y = sun && hour >= 18
    ? (100 - 78 * Math.sin(Math.PI * 10 / 11)) + 34 * sunset
    : 100 - 78 * Math.sin(Math.PI * progress);
  const visibility = sun
    ? (.65 + .35 * smooth((hour - 8) * 2)) * (1 - smooth(sunset))
    : (.45 + .55 * smooth(progress * 16)) * (1 - smooth((progress - .94) / .06));
  const index = palette.findIndex(([h]) => h > hour);
  const a = palette[index - 1], b = palette[index];
  const mix = smooth((hour - a[0]) / (b[0] - a[0]));
  const rgb = a[1].map((c, i) => Math.round(c + (b[1][i] - c) * mix));
  const lightIndex = lightPalette.findIndex(([h]) => h > hour);
  const from = lightPalette[lightIndex - 1], to = lightPalette[lightIndex];
  const blend = smooth((hour - from[0]) / (to[0] - from[0]));
  const light = from[1].map((c, i) => Math.round(c + (to[1][i] - c) * blend)).join(' ');
  return {
    hour, phase: hour >= 7 && hour < 9 ? 'dawn' : hour >= 9 && hour < 17 ? 'day' : hour >= 17 && hour < 20 ? 'dusk' : 'night',
    body: sun ? 'sun' : 'moon', x: 12 + 76 * progress, y,
    warmth: sun ? smooth((y - 35) / 65) : 0,
    visibility, tint: rgb.join(' '), haze: a[2] + (b[2] - a[2]) * mix,
    light, glow: from[2] + (to[2] - from[2]) * blend,
  };
}
