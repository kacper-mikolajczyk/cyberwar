import {
  INTERNET,
  LINKS,
  blueView,
  nodeState,
  type LinkRule,
  type NodeState,
  type NodeType,
  type World,
  type Zone,
} from '../engine';

export type ViewMode = 'soc' | 'full';

/** `unknown` and `confirmed` exist only in the SOC view. */
export type ShownState = NodeState | 'unknown' | 'confirmed';

export interface MapNode {
  id: string;
  name: string;
  type: NodeType;
  zone: Zone;
  state: ShownState;
  /** Red marker on an offline node: taken (full view) or confirmed (SOC view). */
  compromised: boolean;
  /** Alerts nobody has settled yet. */
  openAlerts: number;
  restoreLeft: number;
}

export interface Move {
  from: string;
  to: string;
  ok: boolean;
}

/** Alerts older than this no longer mark a node on the map. */
const ALERT_AGE = 12;

export function mapNodes(world: World, mode: ViewMode): MapNode[] {
  const view = blueView(world, 0);
  return view.nodes.map((node) => {
    const real = world.nodes.get(node.id);
    const offline = node.status !== 'online';
    const taken = real !== undefined && real.access !== 'none';
    const socState: ShownState = node.status !== 'online' ? node.status : node.confirmed ? 'confirmed' : 'unknown';
    return {
      id: node.id,
      name: node.name,
      type: node.type,
      zone: node.zone,
      state: mode === 'full' && real ? nodeState(real) : socState,
      compromised: offline && (mode === 'full' ? taken : node.confirmed),
      openAlerts: view.alerts.filter(
        (a) =>
          a.nodeId === node.id &&
          (a.finding === null || a.finding === 'inconclusive') &&
          view.turn - a.turn <= ALERT_AGE &&
          (node.clearedAt === null || node.clearedAt < a.turn),
      ).length,
      restoreLeft: real?.restoreLeft ?? 0,
    };
  });
}

/** Red moves of the current turn. The SOC view never gets them. */
export function currentMoves(world: World, mode: ViewMode): Move[] {
  if (mode === 'soc') return [];
  const moves = new Map<string, Move>();
  for (const entry of world.log) {
    if (entry.turn !== world.turn || !entry.from || !entry.nodeId) continue;
    const key = `${entry.from}>${entry.nodeId}`;
    moves.set(key, { from: entry.from, to: entry.nodeId, ok: entry.ok === true || moves.get(key)?.ok === true });
  }
  return [...moves.values()];
}

export interface Corridor {
  a: string;
  b: string;
  bothWays: boolean;
}

/** Firewall rules as lines on the map. A pair of opposite rules becomes one line. */
export function corridors(segmentation: boolean): Corridor[] {
  const rules = LINKS[segmentation ? 'segmented' : 'flat'].filter((r) => r.from !== r.to);
  const has = (from: string, to: string) => rules.some((r) => r.from === from && r.to === to);
  const result: Corridor[] = [];
  for (const { from, to } of rules) {
    if (result.some((c) => c.a === to && c.b === from)) continue;
    result.push({ a: from, b: to, bothWays: has(to, from) });
  }
  return result;
}

export function openInside(zone: Zone, segmentation: boolean): boolean {
  return LINKS[segmentation ? 'segmented' : 'flat'].some((r: LinkRule) => r.from === zone && r.to === zone);
}

export interface Point {
  x: number;
  y: number;
}
export interface Box extends Point {
  w: number;
  h: number;
}

export const MAP = { width: 1000, height: 610 };
export const NODE_HALF = 27;

export const ZONES: Record<Zone, Box> = {
  dmz: { x: 180, y: 20, w: 300, h: 185 },
  office: { x: 180, y: 265, w: 390, h: 325 },
  servers: { x: 660, y: 20, w: 320, h: 570 },
};

export const INTERNET_AT: Point = { x: 72, y: 118 };

const FIXED: Record<string, Point> = {
  [INTERNET]: INTERNET_AT,
  www: { x: 265, y: 118 },
  mail: { x: 395, y: 118 },
  files: { x: 740, y: 225 },
  db: { x: 900, y: 135 },
  dc: { x: 740, y: 440 },
  backup: { x: 900, y: 490 },
};

/** Workstations go in rows of three. */
export function nodeAt(id: string): Point {
  const fixed = FIXED[id];
  if (fixed) return fixed;
  const index = Number(id.replace('ws', '')) - 1;
  return { x: 250 + (index % 3) * 125, y: 362 + Math.floor(index / 3) * 130 };
}

function boxOf(place: string): Box {
  if (place in ZONES) return ZONES[place as Zone];
  const at = nodeAt(place);
  const half = NODE_HALF + 5;
  // The box also covers the two lines of text under the node.
  return { x: at.x - half, y: at.y - half, w: half * 2, h: half * 2 + 36 };
}

/** Line between the edges of two boxes, so it does not cross what it joins. */
export function edgeLine(a: string, b: string): [Point, Point] {
  const boxA = boxOf(a);
  const boxB = boxOf(b);
  const aZone = a in ZONES;
  const bZone = b in ZONES;
  const near = (value: number, start: number, size: number) => Math.min(Math.max(value, start + 40), start + size - 40);
  let from = aZone ? middle(boxA) : nodeAt(a);
  let to = bZone ? middle(boxB) : nodeAt(b);
  // A zone is wide: leave it at the height of the other end when possible.
  if (aZone) from = { x: near(to.x, boxA.x, boxA.w), y: near(to.y, boxA.y, boxA.h) };
  if (bZone) to = { x: near(from.x, boxB.x, boxB.w), y: near(from.y, boxB.y, boxB.h) };
  return [clip(from, to, boxA), clip(to, from, boxB)];
}

const middle = (box: Box): Point => ({ x: box.x + box.w / 2, y: box.y + box.h / 2 });

function clip(inside: Point, outside: Point, box: Box): Point {
  const dx = outside.x - inside.x;
  const dy = outside.y - inside.y;
  const tx = dx === 0 ? Infinity : ((dx > 0 ? box.x + box.w : box.x) - inside.x) / dx;
  const ty = dy === 0 ? Infinity : ((dy > 0 ? box.y + box.h : box.y) - inside.y) / dy;
  const t = Math.min(tx, ty, 1);
  return { x: inside.x + dx * t, y: inside.y + dy * t };
}
