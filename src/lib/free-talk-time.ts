export type VoiceTimeSnapshot = {
  remainingSeconds: number | null;
  unlimited: boolean;
  activeSessionId: string | null;
  activeDeadline: string | null;
  serverNow: string;
  enabled: boolean;
  limitSeconds: number | null;
  period: string;
  resetsAt: string | null;
};
export function voiceSecondsLeft(snapshot: VoiceTimeSnapshot, elapsedMs: number) {
  if (snapshot.unlimited) return null;
  if (!Number.isFinite(snapshot.remainingSeconds)) return 0;
  const activeSeconds =
    snapshot.activeSessionId && snapshot.activeDeadline
      ? Math.max(0, (Date.parse(snapshot.activeDeadline) - Date.parse(snapshot.serverNow)) / 1000)
      : 0;
  return Math.max(
    0,
    Math.floor(snapshot.remainingSeconds! - Math.min(activeSeconds, Math.max(0, elapsedMs) / 1000)),
  );
}
export function voiceTimeLabel(seconds: number | null) {
  if (seconds === null) return "∞";
  const value = Math.max(0, Math.floor(seconds));
  return [Math.floor(value / 3600), Math.floor(value / 60) % 60, value % 60]
    .map((n) => String(n).padStart(2, "0"))
    .join(":");
}

/** Reflect the active lease returned by the reservation, without a second database lookup. */
export function voiceSnapshotFromReservation(
  reservation: VoiceTimeSnapshot & {
    availableSeconds: number | null;
    reservedSeconds: number;
    deadline: string;
    sessionId: string;
  },
  now = Date.now(),
): VoiceTimeSnapshot & { availableSeconds: number | null } {
  const {
    sessionId,
    deadline,
    reservedSeconds,
    availableSeconds,
    unlimited,
    enabled,
    limitSeconds,
    period,
    resetsAt,
  } = reservation;
  const available = unlimited ? null : Math.max(0, (availableSeconds ?? 0) - reservedSeconds);
  const activeSeconds = Math.max(0, Math.floor((Date.parse(deadline) - now) / 1000));
  return {
    unlimited,
    enabled,
    limitSeconds,
    period,
    resetsAt,
    availableSeconds: available,
    remainingSeconds: available === null ? null : available + activeSeconds,
    activeSessionId: sessionId,
    activeDeadline: deadline,
    serverNow: new Date(now).toISOString(),
  };
}
