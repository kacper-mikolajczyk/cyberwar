import { INTRUDER_IDS, type IntruderId } from '../game/intruders';
import { LEVEL_IDS, type Level } from '../game/levels';

const KEY = 'cyberwar-wins';

/** Level 1 keeps the plain id, so wins saved before the levels existed still count. */
export const winKey = (id: IntruderId, level: Level): string => (level === 1 ? id : `${id}-${level}`);
export const ALL_WINS = INTRUDER_IDS.flatMap((id) => LEVEL_IDS.map((level) => winKey(id, level)));

/** Wins are kept only in this browser. The game works without storage too. */
export function loadWins(): string[] {
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(KEY) ?? '[]');
    return Array.isArray(saved) ? ALL_WINS.filter((key) => saved.includes(key)) : [];
  } catch {
    return [];
  }
}

export function saveWin(id: IntruderId, level: Level): void {
  try {
    localStorage.setItem(KEY, JSON.stringify([...new Set([...loadWins(), winKey(id, level)])]));
  } catch {
    // Storage is blocked: the win simply is not remembered.
  }
}
