import type {
  ChallengeCategory,
  DiamondPackage,
  MatchItem,
  TournamentCategory,
} from '../types.ts';

export const APP_ASSETS = {
  logo: '/assets/aistudio/1795487011119_31fa7a0d.jpg',
  whatsappLogo: '/assets/aistudio/1795582574905_03ec2d52.jpg',
  welcomeBanner: '/src/assets/images/banner_welcome_duel_1795237113625.jpg',
  survivalAimOff: '/assets/tournaments/survival_aim_off.jpg',
  perKill: '/assets/tournaments/per_kill.jpg',
  survival: '/assets/tournaments/survival.jpg',
  freeMatch: '/assets/tournaments/free_match.jpg',
  duo: '/assets/tournaments/duo.jpg',
  squad: '/assets/tournaments/squad.jpg',
  perKill2: '/assets/tournaments/per_kill_2.jpg',
  freeFireTopUpIcon: '/assets/aistudio/Screenshot_20261113-191437_ebffda0b.jpg',
  userQrCode: '/assets/aistudio/Screenshot_20261101-181754_e5dd9a29.jpg',
  luckyDrawLogo: '/assets/aistudio/Screenshot_20261128-113929_b523b014.jpg',
};

export const LUCKY_DRAW_TIERS = [
  {
    tierIndex: 1 as const,
    title: 'Lucky Draw #1 · Mega 900',
    entryCoins: 20,
    prizeCoins: 900,
    maxPlayers: 48,
  },
  {
    tierIndex: 2 as const,
    title: 'Lucky Draw #2 · Super 400',
    entryCoins: 10,
    prizeCoins: 400,
    maxPlayers: 48,
  },
  {
    tierIndex: 3 as const,
    title: 'Lucky Draw #3 · Bonus 200',
    entryCoins: 5,
    prizeCoins: 200,
    maxPlayers: 48,
  },
];

export const DEFAULT_WHATSAPP_SUPPORT_URL =
  'https://chat.whatsapp.com/JPCvowL9aiHG8kmnKHp4fk?s=cl&p=a&iam=2';

export function normalizeWhatsAppSupportInput(raw: string): { url: string; display: string } {
  const trimmed = String(raw || '').trim();
  if (!trimmed) return { url: '', display: '' };

  if (/^https?:\/\//i.test(trimmed)) {
    try {
      const parsed = new URL(trimmed);
      const host = parsed.hostname.toLowerCase();
      if (
        parsed.protocol === 'https:' &&
        (host === 'wa.me' ||
          host === 'api.whatsapp.com' ||
          host === 'chat.whatsapp.com' ||
          host === 'whatsapp.com' ||
          host === 'www.whatsapp.com')
      ) {
        return { url: parsed.toString(), display: parsed.toString() };
      }
    } catch {
      return { url: '', display: '' };
    }
    return { url: '', display: '' };
  }

  const digits = trimmed.replace(/\D/g, '');
  if (digits.length === 10) {
    return {
      url: `https://wa.me/977${digits}`,
      display: `+977 ${digits}`,
    };
  }
  if (digits.length >= 11 && digits.length <= 15) {
    return {
      url: `https://wa.me/${digits}`,
      display: `+${digits}`,
    };
  }
  return { url: '', display: '' };
}

export const TOURNAMENT_CATEGORIES: TournamentCategory[] = [
  {
    id: 'survival-aim-off',
    title: 'Survival (Aim:Off)',
    subtitle: 'Pure skill · No auto-aim',
    image: APP_ASSETS.survivalAimOff,
  },
  {
    id: 'per-kill',
    title: 'PER KILL',
    subtitle: '₹24.48 / kill · Solo',
    image: APP_ASSETS.perKill,
  },
  {
    id: 'survival',
    title: 'SURVIVAL',
    subtitle: '₹1440 Pool · Solo',
    image: APP_ASSETS.survival,
  },
  {
    id: 'free-match',
    title: 'FREE MATCH',
    subtitle: 'Watch & Earn · 2 Join',
    image: APP_ASSETS.freeMatch,
  },
  {
    id: 'duo',
    title: 'DUO',
    subtitle: '₹1128.92 – ₹2400 Pool',
    image: APP_ASSETS.duo,
  },
  {
    id: 'squad',
    title: 'SQUAD !!',
    subtitle: '4v4 Full Map Squad',
    image: APP_ASSETS.squad,
  },
  {
    id: 'per-kill-2',
    title: 'PER KILL 2',
    subtitle: 'Fast Arena · Solo',
    image: APP_ASSETS.perKill2,
  },
];

export const CHALLENGE_CATEGORIES: ChallengeCategory[] = [
  {
    id: 'lonewolf',
    title: 'LONEWOLF',
    subtitle: '1v1 Custom Duel',
    image: APP_ASSETS.survivalAimOff,
    comingSoon: true,
  },
  {
    id: 'clash-squad',
    title: 'CLASH SQUAD',
    subtitle: '4v4 Tactical CS',
    image: APP_ASSETS.squad,
    comingSoon: true,
  },
  {
    id: 'arena-clash',
    title: 'ARENA CLASH',
    subtitle: '5v5 Ranked Room',
    image: APP_ASSETS.perKill,
    comingSoon: true,
  },
  {
    id: 'ludo',
    title: 'LUDO',
    subtitle: 'Board Arena',
    image: APP_ASSETS.welcomeBanner,
    comingSoon: true,
  },
  {
    id: 'carrom',
    title: 'CARROM',
    subtitle: 'Strike & Win',
    image: APP_ASSETS.duo,
    comingSoon: true,
  },
  {
    id: 'lw-lost',
    title: 'LW LOST !!',
    subtitle: 'LW LOST TO WIN',
    image: APP_ASSETS.perKill2,
    bannerTag: 'LW LOST TO WIN',
    comingSoon: true,
  },
];

const STANDARD_SOLO_RULES = [
  'GUN ATTRIBUTES OFF! MINIMUM LEVEL - 40 LVL!',
  'RECORD ROOM ENTRY AND GAMEPLAY!',
  'PENALTY OR BAN - UNREGISTER INVITE! TEAMING, GLITCH, INAPPROPRIATE GAMEPLAY LEAD TO BAN OR PENALTY!',
];

const PER_KILL_TIMES = [
  { id: '9486', time: '10:30 am' },
  { id: '9487', time: '11:00 am' },
  { id: '9488', time: '11:30 am' },
  { id: '9489', time: '12:00 pm' },
  { id: '9490', time: '12:30 pm' },
  { id: '9491', time: '01:00 pm' },
  { id: '9492', time: '01:30 pm' },
  { id: '9493', time: '02:00 pm' },
  { id: '9494', time: '02:30 pm' },
  { id: '9495', time: '03:00 pm' },
  { id: '9496', time: '03:30 pm' },
  { id: '9497', time: '04:00 pm' },
  { id: '9498', time: '04:30 pm' },
  { id: '9499', time: '05:00 pm' },
  { id: '9500', time: '05:30 pm' },
  { id: '9501', time: '06:00 pm' },
  { id: '9502', time: '06:30 pm' },
  { id: '9503', time: '07:00 pm' },
  { id: '9504', time: '07:30 pm' },
  { id: '9505', time: '08:00 pm' },
  { id: '9506', time: '08:30 pm' },
  { id: '9507', time: '09:00 pm' },
  { id: '9508', time: '09:30 pm' },
  { id: '9509', time: '10:00 pm' },
  { id: '9510', time: '10:30 pm' },
  { id: '9511', time: '11:00 pm' },
];

export const INITIAL_MATCHES: MatchItem[] = [
  ...PER_KILL_TIMES.map((slot, index) => ({
    id: slot.id,
    categoryId: 'per-kill' as const,
    title: `FreeFire Per Kill - Match #${slot.id}`,
    mode: 'Solo' as const,
    map: 'Bermuda',
    date: '21/11/2026',
    time: slot.time,
    prizePool: 1343.52,
    perKill: 24.48,
    entryCoins: 30,
    totalPlayers: 48,
    joinedPlayers: 16 + (index % 24),
    status: (index === 2 ? 'ongoing' : 'upcoming') as 'upcoming' | 'ongoing',
    bannerTitle: 'SOLO FULL MAP TOURNAMENT',
    rules: STANDARD_SOLO_RULES,
    image: APP_ASSETS.perKill,
  })),
  {
    id: '9512',
    categoryId: 'survival',
    title: 'FreeFire - Survival - Match #9512',
    mode: 'Solo',
    map: 'Bermuda',
    date: '21/11/2026',
    time: '11:00 am',
    prizePool: 1440,
    perKill: 0,
    entryCoins: 30,
    totalPlayers: 48,
    joinedPlayers: 36,
    status: 'upcoming',
    bannerTitle: 'SOLO FULL MAP TOURNAMENT',
    rules: STANDARD_SOLO_RULES,
    image: APP_ASSETS.survival,
  },
  {
    id: '9513',
    categoryId: 'survival',
    title: 'FreeFire - Survival - Match #9513',
    mode: 'Solo',
    map: 'Bermuda',
    date: '21/11/2026',
    time: '11:30 am',
    prizePool: 1440,
    perKill: 0,
    entryCoins: 30,
    totalPlayers: 48,
    joinedPlayers: 24,
    status: 'upcoming',
    bannerTitle: 'SOLO FULL MAP TOURNAMENT',
    rules: STANDARD_SOLO_RULES,
    image: APP_ASSETS.survival,
  },
  {
    id: '9537',
    categoryId: 'free-match',
    title: 'Watch and Earn - Match #9537',
    mode: 'Solo',
    map: 'Bermuda',
    date: '21/11/2026',
    time: '09:00 pm',
    prizePool: 44,
    perKill: 2,
    entryCoins: 2,
    totalPlayers: 48,
    joinedPlayers: 27,
    status: 'upcoming',
    bannerTitle: 'Entry: 3 Coins · Earn: 2 Coins Per Kill',
    rules: [
      'Watch 6 Ads -> Get 3 Coins -> Join Match.',
      'Earn 2 Coins for every elimination in Bermuda Solo.',
      'Upload victory screenshot proof after match completion.',
    ],
    image: APP_ASSETS.freeMatch,
    isWatchAndEarn: true,
    prizeNote: 'Watch 6 Ads -> Get 3 Coins -> Join Match',
  },
  {
    id: '9548',
    categoryId: 'duo',
    title: 'Per Kill (Duo) - Match #9548',
    mode: 'Duo',
    map: 'Bermuda',
    date: '21/11/2026',
    time: '11:00 am',
    prizePool: 1128.92,
    perKill: 10.08,
    entryCoins: 25,
    totalPlayers: 48,
    joinedPlayers: 30,
    status: 'upcoming',
    bannerTitle: 'DUO FULL MAP TOURNAMENT · PER KILL: 10 COINS · BOOYAH: 20 COINS',
    rules: [
      'Per Kill: 10 Coins · Booyah Bonus: 20 Coins.',
      'Both Duo partners must have matching squad slots.',
    ],
    image: APP_ASSETS.duo,
  },
  {
    id: '9550',
    categoryId: 'duo',
    title: 'Per Kill (Duo) - Match #9550',
    mode: 'Duo',
    map: 'Bermuda',
    date: '21/11/2026',
    time: '12:00 pm',
    prizePool: 2259.84,
    perKill: 20.16,
    entryCoins: 50,
    totalPlayers: 48,
    joinedPlayers: 22,
    status: 'upcoming',
    bannerTitle: 'DUO FULL MAP TOURNAMENT · HIGH STAKES',
    rules: [
      'High-stakes Duo room: ₹20.16 Per Kill.',
      'Screen recording mandatory for top 3 finishers.',
    ],
    image: APP_ASSETS.duo,
  },
  {
    id: '9544',
    categoryId: 'duo',
    title: 'Duo - Survival - Match #9544',
    mode: 'Duo',
    map: 'Bermuda',
    date: '21/11/2026',
    time: '09:00 pm',
    prizePool: 2400,
    perKill: 0,
    entryCoins: 30,
    totalPlayers: 48,
    joinedPlayers: 40,
    status: 'upcoming',
    bannerTitle: '1ST PRIZE: 150 COINS · TOP 2-10: 100 COINS',
    rules: [
      '1st Prize: 150 Coins · Top 2-10: 100 Coins.',
      'Survival placement determines payouts.',
    ],
    image: APP_ASSETS.duo,
    prizeNote: '1st Prize: 150 Coins · Top 2-10: 100 Coins',
  },
  {
    id: '9601',
    categoryId: 'survival-aim-off',
    title: 'Survival (Aim Off) - Match #9601',
    mode: 'Solo',
    map: 'Bermuda',
    date: '21/11/2026',
    time: '07:30 pm',
    prizePool: 1200,
    perKill: 0,
    entryCoins: 25,
    totalPlayers: 48,
    joinedPlayers: 19,
    status: 'upcoming',
    bannerTitle: 'NO AUTO-AIM · PRECISION SURVIVAL',
    rules: STANDARD_SOLO_RULES,
    image: APP_ASSETS.survivalAimOff,
  },
  {
    id: '9615',
    categoryId: 'squad',
    title: 'FreeFire Squad Clash - Match #9615',
    mode: 'Squad',
    map: 'Bermuda',
    date: '21/11/2026',
    time: '08:00 pm',
    prizePool: 2800,
    perKill: 15,
    entryCoins: 40,
    totalPlayers: 8,
    joinedPlayers: 0,
    status: 'upcoming',
    bannerTitle: '4V4 SQUAD FULL MAP CHAMPIONSHIP',
    rules: ['4 Players per team required.', 'Submit Booyah screenshot proof for instant payout.'],
    image: APP_ASSETS.squad,
  },
  {
    id: '9642',
    categoryId: 'per-kill-2',
    title: 'FreeFire Per Kill 2 - Match #9642',
    mode: 'Solo',
    map: 'Purgatory',
    date: '21/11/2026',
    time: '09:30 pm',
    prizePool: 1500,
    perKill: 25,
    entryCoins: 30,
    totalPlayers: 48,
    joinedPlayers: 26,
    status: 'upcoming',
    bannerTitle: 'PURGATORY PER KILL BLITZ',
    rules: STANDARD_SOLO_RULES,
    image: APP_ASSETS.perKill2,
  },
];

export const DIAMOND_PACKAGES: DiamondPackage[] = [
  { id: 'pkg-monthly', title: 'Monthly (2500 Diamonds)', diamondsLabel: '2500 Diamonds', coins: 1050 },
  { id: 'pkg-weekly', title: 'Weekly (450 Diamonds)', diamondsLabel: '450 Diamonds', coins: 240 },
  { id: 'pkg-5060', title: 'Ff 5060 Diamonds', diamondsLabel: '5060 Diamonds', coins: 4040 },
  { id: 'pkg-2530', title: 'Ff 2530 Diamonds', diamondsLabel: '2530 Diamonds', coins: 2050 },
  { id: 'pkg-1965', title: 'Ff 1965 Diamonds', diamondsLabel: '1965 Diamonds', coins: 1625 },
  { id: 'pkg-1480', title: 'Ff 1480 Diamonds', diamondsLabel: '1480 Diamonds', coins: 1240 },
  { id: 'pkg-1240', title: 'Ff 1240 Diamonds', diamondsLabel: '1240 Diamonds', coins: 1040 },
  { id: 'pkg-1090', title: 'Ff 1090 Diamonds', diamondsLabel: '1090 Diamonds', coins: 940 },
  { id: 'pkg-965', title: 'Ff 965 Diamonds', diamondsLabel: '965 Diamonds', coins: 840, isTop: true },
  { id: 'pkg-850', title: 'Ff 850 Diamonds', diamondsLabel: '850 Diamonds', coins: 730 },
  { id: 'pkg-725', title: 'Ff 725 Diamonds', diamondsLabel: '725 Diamonds', coins: 630 },
  { id: 'pkg-610', title: 'Ff 610 Diamonds', diamondsLabel: '610 Diamonds', coins: 530 },
  { id: 'pkg-480', title: 'Ff 480 diamonds', diamondsLabel: '480 diamonds', coins: 430 },
  { id: 'pkg-355', title: 'Ff 355 Diamonds', diamondsLabel: '355 Diamonds', coins: 320 },
  { id: 'pkg-240', title: 'Ff 240 diamonds', diamondsLabel: '240 diamonds', coins: 220 },
  { id: 'pkg-115', title: 'Ff 115 diamond', diamondsLabel: '115 diamond', coins: 110 },
];
