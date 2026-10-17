export function evaluateTime(args: {
  receivedAt: Date; capturedAt: Date; anchorAt: Date; anchorExpiresAt: Date;
  anchorBootId: string; bootId: string; anchorElapsedMs: number; elapsedMs: number; maxSyncHours: number;
}): { trusted: true; estimatedAt: Date } | { trusted: false; reason: string } {
  const delta = args.elapsedMs - args.anchorElapsedMs;
  const estimatedAt = new Date(args.anchorAt.getTime() + delta);
  if (args.anchorBootId !== args.bootId || !Number.isSafeInteger(delta) || delta < 0) return { trusted: false, reason: "CLOCK_RESTART_OR_ROLLBACK" };
  if (!Number.isFinite(estimatedAt.getTime()) || !Number.isFinite(args.capturedAt.getTime()) ||
    Math.abs(estimatedAt.getTime() - args.capturedAt.getTime()) > 30000) return { trusted: false, reason: "CLOCK_DIVERGENCE" };
  const age = args.receivedAt.getTime() - estimatedAt.getTime();
  if (estimatedAt > args.anchorExpiresAt || args.receivedAt > args.anchorExpiresAt || age < -5000 || age > args.maxSyncHours * 3600000) return { trusted: false, reason: "CLOCK_WINDOW_EXPIRED" };
  return { trusted: true, estimatedAt };
}
