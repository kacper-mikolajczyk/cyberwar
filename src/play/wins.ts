import { INTRUDER_IDS, type IntruderId } from '../game/intruders';
import { DEFENDER_IDS, type DefenderId } from '../game/red';
import { LEVEL_IDS, type Level } from '../game/levels';

const KEY = 'cyberwar-wins';

/** Level 1 keeps the plain id, so wins saved before the levels existed still count. */
export const winKey = (id: IntruderId, level: Level): string => (level === 1 ? id : `${id}-${level}`);
export const ALL_WINS = INTRUDER_IDS.flatMap((id) => LEVEL_IDS.map((level) => winKey(id, level)));
export const redWinKey = (id: DefenderId): string => `red-${id}`;
const KNOWN = [...ALL_WINS, ...DEFENDER_IDS.map(redWinKey)];

/** Wins are kept only in this browser. The game works without storage too. */
export function loadWins(): string[] {
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(KEY) ?? '[]');
    return Array.isArray(saved) ? KNOWN.filter((key) => saved.includes(key)) : [];
  } catch {
    return [];
  }
}

export function saveWin(key: string): void {
  try {
    localStorage.setItem(KEY, JSON.stringify([...new Set([...loadWins(), key])]));
  } catch {
    // Storage is blocked: the win simply is not remembered.
  }
}
