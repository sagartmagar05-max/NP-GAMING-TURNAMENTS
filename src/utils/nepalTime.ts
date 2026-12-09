export interface NepalNow {
  year: number;
  month: number;
  day: number;
  hour24: number;
  minute: number;
  second: number;
  minutesSinceMidnight: number;
  secondsSinceMidnight: number;
  formattedTime: string;
  formattedDate: string;
}

export interface MatchJoinWindowStatus {
  status: 'early' | 'open' | 'closed';
  canJoin: boolean;
  matchTimeNpt: string;
  openTimeLabel: string;
  secondsUntilOpen: number;
  secondsRemaining: number;
  shortBadge: string;
  detailMessage: string;
}

const NEPAL_OFFSET_MS = (5 * 60 + 45) * 60 * 1000;

export function getNepalNow(now = new Date()): NepalNow {
  const nptDate = new Date(now.getTime() + NEPAL_OFFSET_MS);
  const year = nptDate.getUTCFullYear();
  const month = nptDate.getUTCMonth() + 1;
  const day = nptDate.getUTCDate();
  const hour24 = nptDate.getUTCHours();
  const minute = nptDate.getUTCMinutes();
  const second = nptDate.getUTCSeconds();

  const period = hour24 >= 12 ? 'PM' : 'AM';
  const hour12 = hour24 % 12 === 0 ? 12 : hour24 % 12;

  const formattedTime = `${String(hour12).padStart(2, '0')}:${String(minute).padStart(
    2,
    '0'
  )}:${String(second).padStart(2, '0')} ${period}`;
  const formattedDate = `${String(day).padStart(2, '0')}/${String(month).padStart(
    2,
    '0'
  )}/${year}`;

  return {
    year,
    month,
    day,
    hour24,
    minute,
    second,
    minutesSinceMidnight: hour24 * 60 + minute,
    secondsSinceMidnight: hour24 * 3600 + minute * 60 + second,
    formattedTime,
    formattedDate,
  };
}

export function parseMatchTimeMinutes(timeStr: string): number | null {
  const clean = String(timeStr || '').trim().toLowerCase();
  const match = clean.match(/^(\d{1,2}):(\d{2})\s*(am|pm)$/);
  if (!match) return null;
  let hour = parseInt(match[1], 10);
  const minute = parseInt(match[2], 10);
  const period = match[3];
  if (Number.isNaN(hour) || Number.isNaN(minute) || hour < 1 || hour > 12 || minute > 59) {
    return null;
  }
  if (period === 'am') {
    if (hour === 12) hour = 0;
  } else {
    if (hour !== 12) hour += 12;
  }
  return hour * 60 + minute;
}

export function formatMinutesTo12Hour(totalMinutes: number): string {
  const normalized = ((totalMinutes % 1440) + 1440) % 1440;
  const hour24 = Math.floor(normalized / 60);
  const minute = normalized % 60;
  const period = hour24 >= 12 ? 'PM' : 'AM';
  const hour12 = hour24 % 12 === 0 ? 12 : hour24 % 12;
  return `${String(hour12).padStart(2, '0')}:${String(minute).padStart(2, '0')} ${period}`;
}

export function formatCountdown(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const hrs = Math.floor(safe / 3600);
  const mins = Math.floor((safe % 3600) / 60);
  const secs = safe % 60;
  if (hrs > 0) {
    return `${hrs}h ${String(mins).padStart(2, '0')}m`;
  }
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function getMatchJoinWindowStatus(
  timeStr: string,
  now = new Date()
): MatchJoinWindowStatus {
  const nepalNow = getNepalNow(now);
  const matchStartMins = parseMatchTimeMinutes(timeStr);
  if (matchStartMins === null) {
    return {
      status: 'open',
      canJoin: true,
      matchTimeNpt: timeStr.toUpperCase(),
      openTimeLabel: timeStr.toUpperCase(),
      secondsUntilOpen: 0,
      secondsRemaining: 1200,
      shortBadge: 'Open',
      detailMessage: 'Join open',
    };
  }

  const openMins = matchStartMins - 15;
  const openSec = openMins * 60;
  const closeSec = matchStartMins * 60;
  const nowSec = nepalNow.secondsSinceMidnight;
  const openTimeLabel = formatMinutesTo12Hour(openMins);
  const matchTimeNpt = formatMinutesTo12Hour(matchStartMins);

  if (nowSec < openSec) {
    const waitSec = openSec - nowSec;
    return {
      status: 'early',
      canJoin: false,
      matchTimeNpt,
      openTimeLabel,
      secondsUntilOpen: waitSec,
      secondsRemaining: 0,
      shortBadge: `Opens ${openTimeLabel} NPT`,
      detailMessage: `Opens 15m before match at ${openTimeLabel} NPT (in ${formatCountdown(waitSec)})`,
    };
  }

  if (nowSec >= openSec && nowSec < closeSec) {
    const leftSec = closeSec - nowSec;
    return {
      status: 'open',
      canJoin: true,
      matchTimeNpt,
      openTimeLabel,
      secondsUntilOpen: 0,
      secondsRemaining: leftSec,
      shortBadge: `Open · ${formatCountdown(leftSec)} left`,
      detailMessage: `15m Join Window Open! Join until ${matchTimeNpt} NPT`,
    };
  }

  return {
    status: 'closed',
    canJoin: false,
    matchTimeNpt,
    openTimeLabel,
    secondsUntilOpen: 0,
    secondsRemaining: 0,
    shortBadge: `Closed (${matchTimeNpt} NPT)`,
    detailMessage: `Match started at ${matchTimeNpt} NPT — joining closed.`,
  };
}

export interface MatchRoomWindowStatus {
  status: 'locked' | 'unlocked' | 'expired';
  isUnlocked: boolean;
  matchTimeNpt: string;
  unlockTimeNpt: string;
  secondsUntilUnlock: number;
  shortBadge: string;
  detailMessage: string;
}

export function getMatchRoomWindowStatus(
  timeStr: string,
  now = new Date()
): MatchRoomWindowStatus {
  const nepalNow = getNepalNow(now);
  const matchStartMins = parseMatchTimeMinutes(timeStr);
  if (matchStartMins === null) {
    return {
      status: 'unlocked',
      isUnlocked: true,
      matchTimeNpt: timeStr.toUpperCase(),
      unlockTimeNpt: timeStr.toUpperCase(),
      secondsUntilUnlock: 0,
      shortBadge: 'Room Unlocked',
      detailMessage: 'Room ID & Password available for joined players.',
    };
  }

  const unlockMins = matchStartMins - 15;
  const openSec = unlockMins * 60;
  const startSec = matchStartMins * 60;
  const endSec = startSec + 90 * 60;
  const matchTimeNpt = formatMinutesTo12Hour(matchStartMins);
  const unlockTimeNpt = formatMinutesTo12Hour(unlockMins);

  let effectiveNowSec = nepalNow.secondsSinceMidnight;
  if (endSec > 86400 && effectiveNowSec <= endSec - 86400) {
    effectiveNowSec += 86400;
  }

  if (effectiveNowSec < openSec) {
    const waitSec = openSec - effectiveNowSec;
    return {
      status: 'locked',
      isUnlocked: false,
      matchTimeNpt,
      unlockTimeNpt,
      secondsUntilUnlock: waitSec,
      shortBadge: `Unlocks ${unlockTimeNpt} NPT`,
      detailMessage: `Room ID & Password unlocks 15m before match at ${unlockTimeNpt} NPT (in ${formatCountdown(waitSec)}).`,
    };
  }

  if (effectiveNowSec > endSec) {
    return {
      status: 'expired',
      isUnlocked: true,
      matchTimeNpt,
      unlockTimeNpt,
      secondsUntilUnlock: 0,
      shortBadge: `Ended (${matchTimeNpt} NPT)`,
      detailMessage: `Match started at ${matchTimeNpt} NPT.`,
    };
  }

  return {
    status: 'unlocked',
    isUnlocked: true,
    matchTimeNpt,
    unlockTimeNpt,
    secondsUntilUnlock: 0,
    shortBadge: `Unlocked · ${unlockTimeNpt}–${matchTimeNpt} NPT`,
    detailMessage: `Room ID & Password unlocked 15m before ${matchTimeNpt} NPT!`,
  };
}

export interface MatchResultWindowStatus {
  status: 'pre_match' | 'active_90m' | 'expired';
  canSubmitResult: boolean;
  matchTimeNpt: string;
  resultDeadlineNpt: string;
  secondsRemaining: number;
  shortBadge: string;
  detailMessage: string;
}

export function getMatchResultWindowStatus(
  timeStr: string,
  now = new Date()
): MatchResultWindowStatus {
  const nepalNow = getNepalNow(now);
  const matchStartMins = parseMatchTimeMinutes(timeStr);
  if (matchStartMins === null) {
    return {
      status: 'active_90m',
      canSubmitResult: true,
      matchTimeNpt: timeStr.toUpperCase(),
      resultDeadlineNpt: '90m Window',
      secondsRemaining: 5400,
      shortBadge: '90m Proof Window Open',
      detailMessage: 'Submit Win Success screenshot or Loss within 90 minutes.',
    };
  }

  const startSec = matchStartMins * 60;
  const endSec = startSec + 90 * 60;
  const matchTimeNpt = formatMinutesTo12Hour(matchStartMins);
  const resultDeadlineNpt = formatMinutesTo12Hour(matchStartMins + 90);

  let effectiveNowSec = nepalNow.secondsSinceMidnight;
  if (endSec > 86400 && effectiveNowSec <= endSec - 86400) {
    effectiveNowSec += 86400;
  }

  if (effectiveNowSec > endSec) {
    return {
      status: 'expired',
      canSubmitResult: false,
      matchTimeNpt,
      resultDeadlineNpt,
      secondsRemaining: 0,
      shortBadge: `90m Window Ended (${resultDeadlineNpt} NPT)`,
      detailMessage: `90-minute Play & Proof/Loss window ended at ${resultDeadlineNpt} NPT.`,
    };
  }

  if (effectiveNowSec >= startSec) {
    const leftSec = Math.max(0, endSec - effectiveNowSec);
    return {
      status: 'active_90m',
      canSubmitResult: true,
      matchTimeNpt,
      resultDeadlineNpt,
      secondsRemaining: leftSec,
      shortBadge: `90m Window · ${formatCountdown(leftSec)} left`,
      detailMessage: `Play & submit Win Success or Loss within 90 mins (until ${resultDeadlineNpt} NPT).`,
    };
  }

  const totalLeft = endSec - effectiveNowSec;
  return {
    status: 'pre_match',
    canSubmitResult: true,
    matchTimeNpt,
    resultDeadlineNpt,
    secondsRemaining: totalLeft,
    shortBadge: `Starts ${matchTimeNpt} · 90m Window`,
    detailMessage: `Match at ${matchTimeNpt} NPT · 90-minute Win/Loss & Proof window open until ${resultDeadlineNpt} NPT.`,
  };
}

