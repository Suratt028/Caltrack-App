// Small helpers shared by the Trends line charts (react-native-svg).

// Axis text: 12 is the smallest size that keeps Thai tone marks readable in SVG.
export const AXIS_FONT_SIZE = 12;
export const VALUE_FONT_SIZE = 13;

/**
 * Monotone cubic (Fritsch–Carlson) path through points: smooth, but never
 * overshoots between two readings, so the curve can't invent a peak or dip.
 * @param {{x:number,y:number}[]} pts sorted by x
 */
export function smoothPath(pts) {
  if (pts.length === 0) return '';
  if (pts.length === 1) return `M ${pts[0].x} ${pts[0].y}`;
  if (pts.length === 2) return `M ${pts[0].x} ${pts[0].y} L ${pts[1].x} ${pts[1].y}`;

  const n = pts.length;
  const dx = [];
  const slope = [];
  for (let i = 0; i < n - 1; i += 1) {
    dx[i] = pts[i + 1].x - pts[i].x || 1e-6;
    slope[i] = (pts[i + 1].y - pts[i].y) / dx[i];
  }
  const tangent = [slope[0]];
  for (let i = 1; i < n - 1; i += 1) {
    tangent[i] = slope[i - 1] * slope[i] <= 0 ? 0 : (slope[i - 1] + slope[i]) / 2;
  }
  tangent[n - 1] = slope[n - 2];
  for (let i = 0; i < n - 1; i += 1) {
    if (slope[i] === 0) {
      tangent[i] = 0;
      tangent[i + 1] = 0;
      continue;
    }
    const a = tangent[i] / slope[i];
    const b = tangent[i + 1] / slope[i];
    const h = a * a + b * b;
    if (h > 9) {
      const t = 3 / Math.sqrt(h);
      tangent[i] = t * a * slope[i];
      tangent[i + 1] = t * b * slope[i];
    }
  }

  let d = `M ${pts[0].x} ${pts[0].y}`;
  for (let i = 0; i < n - 1; i += 1) {
    const third = dx[i] / 3;
    d += ` C ${pts[i].x + third} ${pts[i].y + tangent[i] * third}, ${pts[i + 1].x - third} ${pts[i + 1].y - tangent[i + 1] * third}, ${pts[i + 1].x} ${pts[i + 1].y}`;
  }
  return d;
}

/** Closes a line path down to `baseY` so it can be filled as an area. */
export function areaPath(linePath, pts, baseY) {
  if (!pts.length) return '';
  return `${linePath} L ${pts[pts.length - 1].x} ${baseY} L ${pts[0].x} ${baseY} Z`;
}

/**
 * Round axis bounds and ticks around [min, max], e.g. 57.6–59.1 kg -> 57–60 step 1.
 * A flat series still gets a visible band instead of collapsing to one line.
 */
export function niceScale(min, max, tickCount = 4) {
  let lo = Number(min);
  let hi = Number(max);
  if (!Number.isFinite(lo) || !Number.isFinite(hi)) return { min: 0, max: 1, ticks: [0, 1] };
  if (hi - lo < 1e-9) {
    lo -= 1;
    hi += 1;
  }
  const rawStep = (hi - lo) / Math.max(1, tickCount - 1);
  const magnitude = 10 ** Math.floor(Math.log10(rawStep));
  const step = [1, 2, 2.5, 5, 10].map((m) => m * magnitude).find((s) => s >= rawStep) || 10 * magnitude;
  const niceMin = Math.floor(lo / step) * step;
  const niceMax = Math.ceil(hi / step) * step;
  const ticks = [];
  for (let v = niceMin; v <= niceMax + step / 2; v += step) ticks.push(Number(v.toFixed(6)));
  return { min: niceMin, max: niceMax, ticks };
}

/**
 * Which bars get their number printed, when there isn't room for all: left to right,
 * skipping one that would touch a number already printed.
 * Bars marked `always` (today) win their place.
 * @param {{x:number, y:number, w:number, always?:boolean}[]} labels centre, baseline and width
 */
export function labelsThatFit(labels, lineHeight = 11) {
  const clash = (a, b) => Math.abs(a.x - b.x) < (a.w + b.w) / 2 + 2 && Math.abs(a.y - b.y) < lineHeight;
  const kept = labels.filter((label) => label.always);
  labels.forEach((label) => {
    if (!label.always && !kept.some((other) => clash(label, other))) kept.push(label);
  });
  return new Set(kept);
}

/** Axis for a day's kcal: the top as a whole number of round steps, 4 to 8 of them. */
export function kcalAxis(highest) {
  const top = Math.max(500, Number(highest) || 0);
  const step = top <= 1000 ? 125 : top <= 2000 ? 250 : top <= 4000 ? 500 : 1000 * Math.ceil(top / 8000);
  // Up to 4,000 the top stays a multiple of 500, as the lines are drawn.
  const unit = Math.max(500, step);
  return { step, max: Math.ceil(top / unit) * unit };
}
