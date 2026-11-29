/** Part du niveau acquise, comme `EngagementViewModel` (app Android). */
export function levelProgress(totalPoints = 0, pointsToNext = 0): number {
  const toNext = Math.max(0, pointsToNext);
  if (toNext <= 0) return 1;
  const ratio = totalPoints / (totalPoints + toNext);
  return Math.min(1, Math.max(0.05, ratio));
}
