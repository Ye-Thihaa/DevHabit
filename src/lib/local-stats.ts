// Pure TypeScript port of convex/lib/stats.js for client/local execution and unit testing.

export const MIN_PAIRS_FOR_CORRELATION = 8;
export const MIN_SAMPLE_FOR_REGRESSION = 10;
export const ALPHA = 0.05;
export const MIN_DAYS_FOR_BURNOUT = 5;

function logGamma(x: number): number {
  const cof = [
    76.18009172947146, -86.50532032941678, 24.01409824083091, -1.231739572450155,
    0.001208650973866179, -0.000005395239384953,
  ];
  let y = x;
  let tmp = x + 5.5;
  tmp -= (x + 0.5) * Math.log(tmp);
  let ser = 1.000000000190015;
  for (let j = 0; j < 6; j++) {
    ser += (cof[j] ?? 0) / ++y;
  }
  return -tmp + Math.log((2.5066282746310007 * ser) / x);
}

function betacf(a: number, b: number, x: number): number {
  const MAX_ITER = 300;
  const EPS = 3e-14;
  const FPMIN = 1e-300;

  const qab = a + b;
  const qap = a + 1;
  const qam = a - 1;
  let c = 1;
  let d = 1 - (qab * x) / qap;
  if (Math.abs(d) < FPMIN) d = FPMIN;
  d = 1 / d;
  let h = d;

  for (let m = 1; m <= MAX_ITER; m++) {
    const m2 = 2 * m;
    let aa = (m * (b - m) * x) / ((qam + m2) * (a + m2));
    d = 1 + aa * d;
    if (Math.abs(d) < FPMIN) d = FPMIN;
    c = 1 + aa / c;
    if (Math.abs(c) < FPMIN) c = FPMIN;
    d = 1 / d;
    h *= d * c;

    aa = (-(a + m) * (qab + m) * x) / ((a + m2) * (qap + m2));
    d = 1 + aa * d;
    if (Math.abs(d) < FPMIN) d = FPMIN;
    c = 1 + aa / c;
    if (Math.abs(c) < FPMIN) c = FPMIN;
    d = 1 / d;
    const del = d * c;
    h *= del;
    if (Math.abs(del - 1) < EPS) break;
  }
  return h;
}

function incompleteBeta(a: number, b: number, x: number): number {
  if (x <= 0) return 0;
  if (x >= 1) return 1;
  const bt = Math.exp(
    logGamma(a + b) - logGamma(a) - logGamma(b) + a * Math.log(x) + b * Math.log(1 - x),
  );
  if (x < (a + 1) / (a + b + 2)) {
    return (bt * betacf(a, b, x)) / a;
  }
  return 1 - (bt * betacf(b, a, 1 - x)) / b;
}

export function tDistTwoTailedP(t: number, df: number): number | null {
  if (!Number.isFinite(t) || df <= 0) return null;
  return incompleteBeta(df / 2, 0.5, df / (df + t * t));
}

export function tCritical(alpha: number, df: number): number | null {
  if (df <= 0) return null;
  let lo = 0;
  let hi = 1000;
  for (let i = 0; i < 200; i++) {
    const mid = (lo + hi) / 2;
    const p = tDistTwoTailedP(mid, df);
    if (p !== null && p > alpha) lo = mid;
    else hi = mid;
  }
  return (lo + hi) / 2;
}

export function mean(values: number[]): number | null {
  if (values.length === 0) return null;
  return values.reduce((a, b) => a + b, 0) / values.length;
}

export function stdDev(values: number[]): number | null {
  const n = values.length;
  if (n < 2) return null;
  const m = mean(values) ?? 0;
  const variance = values.reduce((sum, v) => sum + (v - m) ** 2, 0) / (n - 1);
  return Math.sqrt(variance);
}

export function quantile(sorted: number[], q: number): number | null {
  if (sorted.length === 0) return null;
  if (sorted.length === 1) return sorted[0] ?? null;
  const pos = (sorted.length - 1) * q;
  const lo = Math.floor(pos);
  const hi = Math.ceil(pos);
  const loVal = sorted[lo] ?? 0;
  const hiVal = sorted[hi] ?? loVal;
  if (lo === hi) return loVal;
  return loVal + (hiVal - loVal) * (pos - lo);
}

export function describe(values: number[]) {
  const clean = values.filter((v) => Number.isFinite(v));
  if (clean.length === 0) {
    return { n: 0, mean: null, sd: null, min: null, q1: null, median: null, q3: null, max: null };
  }
  const sorted = [...clean].sort((a, b) => a - b);
  return {
    n: clean.length,
    mean: mean(clean),
    sd: stdDev(clean),
    min: sorted[0] ?? null,
    q1: quantile(sorted, 0.25),
    median: quantile(sorted, 0.5),
    q3: quantile(sorted, 0.75),
    max: sorted[sorted.length - 1] ?? null,
  };
}

export function pearson(
  xs: number[],
  ys: number[],
): { r: number | null; n: number; p: number | null } {
  const pairs: [number, number][] = [];
  for (let i = 0; i < xs.length; i++) {
    const x = xs[i];
    const y = ys[i];
    if (x !== undefined && y !== undefined && Number.isFinite(x) && Number.isFinite(y)) {
      pairs.push([x, y]);
    }
  }
  const n = pairs.length;
  if (n < 3) return { r: null, n, p: null };

  const xv = pairs.map((pair) => pair[0]);
  const yv = pairs.map((pair) => pair[1]);
  const mx = mean(xv) ?? 0;
  const my = mean(yv) ?? 0;

  let sxy = 0;
  let sxx = 0;
  let syy = 0;
  for (let i = 0; i < n; i++) {
    const dx = (xv[i] ?? 0) - mx;
    const dy = (yv[i] ?? 0) - my;
    sxy += dx * dy;
    sxx += dx * dx;
    syy += dy * dy;
  }

  if (sxx === 0 || syy === 0) return { r: null, n, p: null };

  const r = sxy / Math.sqrt(sxx * syy);
  const df = n - 2;
  const denom = Math.max(1 - r * r, 1e-15);
  const t = r * Math.sqrt(df / denom);
  return { r, n, p: tDistTwoTailedP(t, df) };
}

export type LinearRegressionFit = {
  n: number;
  slope: number;
  intercept: number;
  rSquared: number | null;
  residualSe: number | null;
  slopeSe: number | null;
  slopeP: number | null;
  meanX: number;
  sxx: number;
  df: number;
};

export function linearRegression(xs: number[], ys: number[]): LinearRegressionFit | null {
  const pairs: [number, number][] = [];
  for (let i = 0; i < xs.length; i++) {
    const x = xs[i];
    const y = ys[i];
    if (x !== undefined && y !== undefined && Number.isFinite(x) && Number.isFinite(y)) {
      pairs.push([x, y]);
    }
  }
  const n = pairs.length;
  if (n < 3) return null;

  const xv = pairs.map((pair) => pair[0]);
  const yv = pairs.map((pair) => pair[1]);
  const mx = mean(xv) ?? 0;
  const my = mean(yv) ?? 0;

  let sxy = 0;
  let sxx = 0;
  let syy = 0;
  for (let i = 0; i < n; i++) {
    const dx = (xv[i] ?? 0) - mx;
    const dy = (yv[i] ?? 0) - my;
    sxy += dx * dy;
    sxx += dx * dx;
    syy += dy * dy;
  }
  if (sxx === 0) return null;

  const slope = sxy / sxx;
  const intercept = my - slope * mx;
  const sse = Math.max(syy - slope * sxy, 0);
  const df = n - 2;
  const residualSe = df > 0 ? Math.sqrt(sse / df) : null;
  const slopeSe = residualSe === null ? null : residualSe / Math.sqrt(sxx);
  const t = slopeSe && slopeSe > 0 ? slope / slopeSe : null;

  return {
    n,
    slope,
    intercept,
    rSquared: syy === 0 ? null : 1 - sse / syy,
    residualSe,
    slopeSe,
    slopeP: t === null ? null : tDistTwoTailedP(t, df),
    meanX: mx,
    sxx,
    df,
  };
}

export function predictionMargin(fit: LinearRegressionFit | null, x0: number): number | null {
  if (!fit || fit.residualSe === null || fit.df <= 0) return null;
  const tc = tCritical(0.05, fit.df);
  if (tc === null) return null;
  return tc * fit.residualSe * Math.sqrt(1 + 1 / fit.n + (x0 - fit.meanX) ** 2 / fit.sxx);
}

export function shiftDateString(dateStr: string, days: number): string {
  const d = new Date(`${dateStr}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

export function daysBetween(startDate: string, endDate: string): number {
  const a = new Date(`${startDate}T00:00:00Z`).getTime();
  const b = new Date(`${endDate}T00:00:00Z`).getTime();
  return Math.round((b - a) / 86_400_000);
}

export function dateRange(startDate: string, endDate: string): string[] {
  const out: string[] = [];
  const total = daysBetween(startDate, endDate);
  for (let i = 0; i <= total; i++) {
    out.push(shiftDateString(startDate, i));
  }
  return out;
}

export function streaksFrom(
  loggedDates: string[],
  today: string,
): { current: number; longest: number } {
  const logged = new Set(loggedDates);
  const anchor = logged.has(today) ? today : shiftDateString(today, -1);

  let current = 0;
  let cursor = anchor;
  while (logged.has(cursor)) {
    current += 1;
    cursor = shiftDateString(cursor, -1);
  }

  let longest = 0;
  for (const date of logged) {
    if (logged.has(shiftDateString(date, -1))) continue;
    let length = 0;
    let walk = date;
    while (logged.has(walk)) {
      length += 1;
      walk = shiftDateString(walk, 1);
    }
    if (length > longest) longest = length;
  }

  return { current, longest };
}
