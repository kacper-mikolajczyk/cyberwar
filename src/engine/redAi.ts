import { RED_ACTIONS, RED_GUESSED_CHANCE, RED_WEIGHTS, type RedProfile } from './config';
import { redActionProblem } from './red';
import { INTERNET, type Access, type NodeType, type RedAction, type Zone } from './types';
import type { World } from './world';

interface KnownNode {
  id: string;
  type: NodeType;
  zone: Zone;
  access: Access;
}

/** Everything Red AI may use. Undiscovered nodes are simply not here. */
export interface RedView {
  turn: number;
  profile: RedProfile;
  known: Map<string, KnownNode>;
  links: Map<string, ReadonlySet<string>>;
  hasCredentials: boolean;
  unreachable: Set<string>;
}

export function redView(world: World): RedView {
  const known = new Map<string, KnownNode>();
  for (const id of world.red.discovered) {
    const node = world.nodes.get(id);
    if (!node) continue;
    // Red loses contact with a node that went offline, so it sees no access there.
    known.set(id, { id, type: node.type, zone: node.zone, access: node.status === 'online' ? node.access : 'none' });
  }
  const unreachable = [...world.red.unreachableUntil].filter(([, until]) => until > world.turn).map(([id]) => id);
  return {
    turn: world.turn,
    profile: world.config.red.profile,
    known,
    links: new Map(world.red.links),
    hasCredentials: world.red.credentials.size > 0,
    unreachable: new Set(unreachable),
  };
}

const TARGET_VALUE: Record<NodeType, number> = { database: 20, files: 12, dc: 7, backup: 5, web: 3, mail: 3, workstation: 2 };

/** How much success would help Red reach the database. */
function gain(view: RedView, action: RedAction): number {
  const held = [...view.known.values()].filter((n) => n.access !== 'none');
  switch (action.type) {
    case 'exfiltrate':
      return 30;
    case 'phishing':
      return held.some((n) => n.zone === 'office') ? 1 : 8;
    case 'exploit':
      return held.length === 0 ? 7 : 1.5;
    case 'recon':
      return view.links.has(action.from) ? 0 : 6;
    case 'steal-credentials':
      return view.hasCredentials ? 0 : 12;
    case 'escalate': {
      if (view.known.get(action.target)?.type === 'database') return 25;
      const hasAdmin = held.some((n) => n.access === 'admin');
      return view.hasCredentials || hasAdmin ? 0.5 : 10;
    }
    case 'lateral': {
      const type = view.known.get(action.target)?.type;
      return type ? TARGET_VALUE[type] : 0;
    }
  }
}

export function possibleRedActions(world: World, view: RedView): RedAction[] {
  const actions: RedAction[] = [{ type: 'phishing' }, { type: 'recon', from: INTERNET }];
  for (const node of view.known.values()) {
    actions.push({ type: 'exploit', target: node.id });
    if (node.access === 'none') continue;
    actions.push(
      { type: 'recon', from: node.id },
      { type: 'escalate', target: node.id },
      { type: 'steal-credentials', target: node.id },
      { type: 'exfiltrate', target: node.id },
    );
    for (const target of view.links.get(node.id) ?? []) actions.push({ type: 'lateral', from: node.id, target });
  }
  return actions.filter((action) => {
    if ('target' in action && view.unreachable.has(action.target)) return false;
    return redActionProblem(world, action) === null;
  });
}

/** Picks the most useful action Red can pay for, or null when waiting is better. */
export function chooseRedAction(world: World, points: number): RedAction | null {
  const view = redView(world);
  const weights = RED_WEIGHTS[view.profile];
  let best: RedAction | null = null;
  let bestUtility = 0;
  for (const action of possibleRedActions(world, view)) {
    const spec = RED_ACTIONS[action.type];
    if (spec.cost > points) continue;
    const expected = gain(view, action) * (spec.chance ?? RED_GUESSED_CHANCE);
    // A small random part keeps Red from always playing the same way.
    const utility = expected * world.rng.redAi.between(0.8, 1.2) - weights.cost * spec.cost - weights.risk * spec.noise;
    if (utility > bestUtility) {
      best = action;
      bestUtility = utility;
    }
  }
  return best;
}
