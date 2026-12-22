import { RED_ACTIONS } from './config';
import { canReach } from './network';
import { INTERNET, type NetNode, type NoiseEvent, type RedAction } from './types';
import { addLog, clamp01, getNode, type World } from './world';

/** vulnerability x skill x (1 - hardening) */
export function attackChance(node: Pick<NetNode, 'vulnerability' | 'hardening'>, skill: number): number {
  return clamp01(node.vulnerability * skill * (1 - node.hardening));
}

/** Returns why Red may not do this action, or null when it may. Uses only what Red knows. */
export function redActionProblem(world: World, action: RedAction): string | null {
  const { red, nodes } = world;
  const holds = (id: string) => {
    const node = nodes.get(id);
    return node?.status === 'online' && node.access !== 'none';
  };
  switch (action.type) {
    case 'phishing':
      return null;
    case 'recon':
      return action.from === INTERNET || holds(action.from) ? null : 'no access to the source';
    case 'exploit':
      if (!red.links.get(INTERNET)?.has(action.target)) return 'target not discovered';
      return holds(action.target) ? 'already taken' : null;
    case 'lateral':
      if (!holds(action.from)) return 'no access to the source';
      if (!red.links.get(action.from)?.has(action.target)) return 'target not discovered';
      if (holds(action.target)) return 'already taken';
      if (getNode(world, action.target).zone === 'servers' && red.credentials.size === 0) return 'no stolen passwords';
      return null;
    case 'escalate':
      if (!holds(action.target)) return 'no access';
      return getNode(world, action.target).access === 'user' ? null : 'already admin';
    case 'steal-credentials':
      return holds(action.target) && getNode(world, action.target).access === 'admin' ? null : 'needs admin access';
    case 'exfiltrate': {
      const node = nodes.get(action.target);
      return holds(action.target) && node?.type === 'database' && node.access === 'admin' ? null : 'needs admin access to the database';
    }
  }
}

function take(world: World, node: NetNode, logId: number): void {
  node.access = 'user';
  world.red.discovered.add(node.id);
  world.trace.firstCompromiseTurn ??= world.turn;
  if (!world.trace.compromised.has(node.id)) world.trace.compromised.set(node.id, logId);
}

/** Runs one Red action. It only changes numbers in the game model. */
export function applyRedAction(world: World, action: RedAction): NoiseEvent[] {
  const problem = redActionProblem(world, action);
  if (problem) throw new Error(`Red cannot ${action.type}: ${problem}`);

  const { red, config, rng } = world;
  const spec = RED_ACTIONS[action.type];
  const write = (text: string, move: { nodeId?: string; from?: string; ok?: boolean } = {}) =>
    addLog(world, { side: 'red', text: `${spec.label}: ${text}`, ...move, visibleToBlue: false });
  const noiseAt = (nodeId: string, logId: number): NoiseEvent[] => [{ nodeId, signal: action.type, noise: spec.noise, logId }];

  if (action.type === 'recon') {
    const ok = rng.red.chance(spec.chance ?? 0);
    const found = ok ? [...world.nodes.keys()].filter((id) => canReach(action.from, id, world.nodes, config.segmentation)) : [];
    if (ok) {
      const known = red.links.get(action.from) ?? new Set<string>();
      for (const id of found) {
        known.add(id);
        red.discovered.add(id);
      }
      red.links.set(action.from, known);
    }
    const inside = action.from !== INTERNET;
    const place = inside ? `z węzła ${getNode(world, action.from).name}` : 'z internetu';
    const logId = write(ok ? `${place}, widoczne węzły: ${found.length}` : `${place}, nieudany`, { nodeId: inside ? action.from : undefined, ok });
    // From the internet the scan is seen at the edge, on the web server.
    return noiseAt(action.from === INTERNET ? 'www' : action.from, logId);
  }

  if (action.type === 'phishing') {
    const candidates = [...world.nodes.values()].filter((n) => n.zone === 'office' && n.status === 'online' && n.access === 'none');
    if (candidates.length === 0) {
      write('nikt nie otworzył wiadomości');
      return [];
    }
    const node = rng.red.pick(candidates);
    const ok = rng.red.chance(attackChance(node, config.red.skill));
    const logId = write(ok ? `dostęp użytkownika, ${node.name}` : `nieudany, ${node.name}`, { nodeId: node.id, from: INTERNET, ok });
    if (ok) take(world, node, logId);
    return noiseAt(node.id, logId);
  }

  const node = getNode(world, action.target);

  if (action.type === 'exploit' || action.type === 'lateral') {
    const from = action.type === 'lateral' ? action.from : INTERNET;
    if (!canReach(from, node.id, world.nodes, config.segmentation)) {
      red.unreachableUntil.set(node.id, world.turn + config.red.retryAfter);
      write(`${node.name} nie odpowiada`, { nodeId: node.id, from, ok: false });
      return [];
    }
    const ok = rng.red.chance(attackChance(node, config.red.skill));
    const logId = write(ok ? `dostęp użytkownika, ${node.name}` : `nieudany, ${node.name}`, { nodeId: node.id, from, ok });
    if (ok) take(world, node, logId);
    return noiseAt(node.id, logId);
  }

  const ok = rng.red.chance(spec.chance ?? attackChance(node, config.red.skill));
  let text = `nieudana próba, ${node.name}`;
  if (ok) {
    if (action.type === 'escalate') {
      node.access = 'admin';
      text = `dostęp administratora, ${node.name}`;
    } else if (action.type === 'steal-credentials') {
      red.credentials.add(node.zone);
      text = `zdobyto hasła, ${node.name}`;
    } else {
      red.exfiltrated = Math.min(config.red.dataGoal, red.exfiltrated + config.red.dataPerSuccess);
      text = `${red.exfiltrated} z ${config.red.dataGoal} GB`;
    }
  }
  const logId = write(text, { nodeId: node.id, ok });
  if (ok && action.type === 'exfiltrate') world.trace.exfiltration.push(logId);
  return noiseAt(node.id, logId);
}
