import type { GameConfig } from './config';
import { buildNodes } from './network';
import { Rng } from './rng';
import type { Alert, BlueState, LogEntry, NetNode, Outcome, RedState, Trace } from './types';

export interface World {
  readonly config: GameConfig;
  readonly seed: number | string;
  turn: number;
  nodes: Map<string, NetNode>;
  red: RedState;
  blue: BlueState;
  alerts: Alert[];
  log: LogEntry[];
  trace: Trace;
  cleanTurns: number;
  outcome: Outcome | null;
  /** One stream per subject, so an extra roll in one does not shift the others. */
  rng: { red: Rng; redAi: Rng; monitoring: Rng; blue: Rng };
}

export function createWorld(config: GameConfig, seed: number | string): World {
  return {
    config,
    seed,
    turn: 0,
    nodes: buildNodes(config),
    red: { discovered: new Set(), links: new Map(), credentials: new Set(), unreachableUntil: new Map(), exfiltrated: 0 },
    blue: { confirmed: new Set(), clearedAt: new Map(), resetAt: new Map(), backupSuspect: false, businessLoss: 0 },
    alerts: [],
    log: [],
    trace: { compromised: new Map(), detection: null, response: null, firstCompromiseTurn: null, exfiltration: [], downtime: new Map() },
    cleanTurns: 0,
    outcome: null,
    rng: { red: new Rng(`${seed}/red`), redAi: new Rng(`${seed}/red-ai`), monitoring: new Rng(`${seed}/monitoring`), blue: new Rng(`${seed}/blue`) },
  };
}

export function getNode(world: World, id: string): NetNode {
  const node = world.nodes.get(id);
  if (!node) throw new Error(`Unknown node: ${id}`);
  return node;
}

export function addLog(world: World, entry: Omit<LogEntry, 'id' | 'turn'>): number {
  const id = world.log.length;
  world.log.push({ id, turn: world.turn, ...entry });
  return id;
}

export const clamp01 = (x: number) => Math.min(1, Math.max(0, x));
