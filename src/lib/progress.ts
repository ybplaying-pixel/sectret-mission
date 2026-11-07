/** Levels get progressively further apart: reaching level n+1 needs 100 * n * (n + 1) / 2 XP. */
export function levelFor(xp: number) {
  let level = 1;
  while (xp >= (100 * level * (level + 1)) / 2) level++;
  const floor = (100 * level * (level - 1)) / 2;
  const next = (100 * level * (level + 1)) / 2;
  return { level, progress: (xp - floor) / (next - floor), toNext: next - xp };
}

export const LEVEL_TITLES = ["Rookie", "Field Agent", "Operative", "Infiltrator", "Spymaster", "Phantom", "Legend"];
