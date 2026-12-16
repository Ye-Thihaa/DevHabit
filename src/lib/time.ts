/** Display recorded time without rounding short sessions down to zero hours. */
export function formatCodingDuration(hours: number): string {
  if (!Number.isFinite(hours) || hours < 0) return "—";

  const totalSeconds = Math.round(hours * 3600);
  const wholeHours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;
  const parts: string[] = [];

  if (wholeHours > 0) parts.push(`${wholeHours}h`);
  if (minutes > 0) parts.push(`${minutes}m`);
  if (seconds > 0 || parts.length === 0) parts.push(`${seconds}s`);

  return parts.join(" ");
}
