export type LeaderboardEntry = {
  rank: number;
  name: string;
  popularity: number;
  score: number;
  isPlayer: boolean;
  isNpc: boolean;
};

const npcNamePool = [
  '林雾',
  '顾星遥',
  '沈千夏',
  '周柚',
  '季晚晴',
  '许栀',
  '韩初霁',
  '叶澄',
];

function hashString(input: string) {
  let hash = 2166136261;
  for (let i = 0; i < input.length; i++) {
    hash ^= input.charCodeAt(i);
    hash +=
      (hash << 1) + (hash << 4) + (hash << 7) + (hash << 8) + (hash << 24);
  }
  return Math.abs(hash >>> 0);
}

function seeded(seed: number) {
  const x = Math.sin(seed) * 10000;
  return x - Math.floor(x);
}

export function buildSeasonLeaderboard(input: {
  idolId: string;
  idolName: string;
  day: number;
  playerPopularity: number;
}) {
  const baseSeed = hashString(`${input.idolId}:${input.day}`);
  const safeDay = Math.max(1, input.day);

  const entries: LeaderboardEntry[] = [];
  for (let idx = 0; idx < 6; idx++) {
    const s1 = seeded(baseSeed + idx * 17 + 3);
    const s2 = seeded(baseSeed + idx * 31 + 11);
    const basePopularity = 5200 + Math.round(s1 * 3000) + idx * 300;
    const growthPerDay = 380 + Math.round(s2 * 120);
    const wave = Math.round(Math.sin((safeDay + idx) / 2.5) * 450);
    const popularity = Math.max(
      1800,
      basePopularity + growthPerDay * safeDay + wave,
    );
    entries.push({
      rank: idx + 1,
      name: npcNamePool[idx % npcNamePool.length],
      popularity,
      score: Math.round(popularity * 0.01 + growthPerDay * 0.15),
      isPlayer: false,
      isNpc: true,
    });
  }

  entries.push({
    rank: 0,
    name: input.idolName,
    popularity: Math.max(0, Math.round(input.playerPopularity)),
    score: Math.round(input.playerPopularity * 0.01 + safeDay * 80),
    isPlayer: true,
    isNpc: false,
  });

  return entries
    .sort((a, b) => {
      if (b.score !== a.score) return b.score - a.score;
      return b.popularity - a.popularity;
    })
    .map((item, index) => ({
      ...item,
      rank: index + 1,
    }));
}
