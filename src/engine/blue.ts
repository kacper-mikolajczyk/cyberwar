import { BLUE_ACTIONS, ZONE_NAMES } from './config';
import type { BlueAction, BlueAlert, Finding, LogEntry, NetNode, Status, Zone } from './types';
import { addLog, getNode, type World } from './world';

export interface BlueNode {
  id: string;
  name: string;
  zone: Zone;
  type: NetNode['type'];
  value: number;
  status: Status;
  patches: number;
  confirmed: boolean;
  clearedAt: number | null;
}

/** Everything Blue may see, for a player or for AI. No access levels and no hidden truth. */
export interface BlueView {
  turn: number;
  budget: number;
  businessLoss: number;
  lossLimit: number;
  maxPatches: number;
  backupSuspect: boolean;
  resetAt: ReadonlyMap<Zone, number>;
  nodes: BlueNode[];
  alerts: BlueAlert[];
  log: LogEntry[];
}

export function blueView(world: World, budget: number): BlueView {
  const { blue, config } = world;
  return {
    turn: world.turn,
    budget,
    businessLoss: blue.businessLoss,
    lossLimit: config.blue.lossLimit,
    maxPatches: config.blue.maxPatches,
    backupSuspect: blue.backupSuspect,
    resetAt: new Map(blue.resetAt),
    nodes: [...world.nodes.values()].map((n) => ({
      id: n.id,
      name: n.name,
      zone: n.zone,
      type: n.type,
      value: n.value,
      status: n.status,
      patches: n.patches,
      confirmed: blue.confirmed.has(n.id),
      clearedAt: blue.clearedAt.get(n.id) ?? null,
    })),
    alerts: world.alerts.map(({ real: _hidden, ...alert }) => alert),
    log: world.log.filter((entry) => entry.visibleToBlue),
  };
}

/** Returns why Blue may not do this, or null. The reason never gives away hidden facts. */
export function blueActionProblem(world: World, action: BlueAction, budget: number): string | null {
  if (BLUE_ACTIONS[action.type].cost > budget) return 'Za mały budżet w tej turze';
  if (action.type === 'investigate') {
    const alert = world.alerts[action.alertId];
    if (!alert) return 'Nie ma takiego alertu';
    if (alert.finding === 'compromised' || alert.finding === 'clean') return 'Alert jest już zbadany';
    return null;
  }
  if (action.type === 'reset-passwords') return null;
  const node = world.nodes.get(action.nodeId);
  if (!node) return 'Nie ma takiego węzła';
  switch (action.type) {
    case 'isolate':
      return node.status === 'online' ? null : 'Węzeł jest już odcięty';
    case 'reconnect':
      return node.status === 'isolated' ? null : 'Węzeł nie jest izolowany';
    case 'patch':
      return node.patches < world.config.blue.maxPatches ? null : 'Nie ma więcej poprawek';
    case 'restore':
      if (node.type === 'backup') return 'Serwera kopii nie da się przywrócić z niego samego';
      if (node.status === 'restoring') return 'Przywracanie już trwa';
      return getNode(world, 'backup').status === 'online' ? null : 'Serwer kopii jest odcięty';
  }
}

export function applyBlueAction(world: World, action: BlueAction, budget: number): number {
  const problem = blueActionProblem(world, action, budget);
  if (problem) throw new Error(`Blue cannot ${action.type}: ${problem}`);
  const { blue, config, trace } = world;
  const spec = BLUE_ACTIONS[action.type];
  const write = (text: string, nodeId?: string) => addLog(world, { side: 'blue', text: `${spec.label}: ${text}`, nodeId, visibleToBlue: true });
  const respond = (nodeId: string, logId: number) => {
    if (blue.confirmed.has(nodeId)) trace.response ??= { turn: world.turn, logId };
  };

  switch (action.type) {
    case 'investigate': {
      const alert = world.alerts[action.alertId];
      if (!alert) break;
      const node = getNode(world, alert.nodeId);
      const truth: Finding = node.access === 'none' ? 'clean' : 'compromised';
      alert.finding = world.rng.blue.chance(config.blue.investigateChance) ? truth : 'inconclusive';
      const words: Record<Finding, string> = { compromised: 'węzeł jest przejęty', clean: 'węzeł jest czysty', inconclusive: 'brak pewności' };
      const logId = write(`${node.name}, ${words[alert.finding]}`, node.id);
      if (alert.finding === 'compromised') {
        blue.confirmed.add(node.id);
        trace.detection ??= { turn: world.turn, logId };
      } else if (alert.finding === 'clean') {
        blue.confirmed.delete(node.id);
        blue.clearedAt.set(node.id, world.turn);
      }
      break;
    }
    case 'isolate': {
      const node = getNode(world, action.nodeId);
      node.status = 'isolated';
      respond(node.id, write(node.name, node.id));
      break;
    }
    case 'reconnect': {
      const node = getNode(world, action.nodeId);
      node.status = 'online';
      write(node.name, node.id);
      break;
    }
    case 'patch': {
      const node = getNode(world, action.nodeId);
      node.vulnerability *= config.blue.patchFactor;
      node.patches += 1;
      write(node.name, node.id);
      break;
    }
    case 'reset-passwords':
      world.red.credentials.delete(action.zone);
      blue.resetAt.set(action.zone, world.turn);
      write(`strefa ${ZONE_NAMES[action.zone]}`);
      break;
    case 'restore': {
      const node = getNode(world, action.nodeId);
      node.status = 'restoring';
      node.restoreLeft = config.blue.restoreTurns;
      respond(node.id, write(`${node.name}, potrwa ${config.blue.restoreTurns} tury`, node.id));
      break;
    }
  }
  return budget - spec.cost;
}

/** Moves running restores forward. A bad backup shows only here, at the end. */
export function advanceRestores(world: World): void {
  for (const node of world.nodes.values()) {
    if (node.status !== 'restoring') continue;
    node.restoreLeft -= 1;
    if (node.restoreLeft > 0) continue;
    const backup = getNode(world, 'backup');
    if (backup.access === 'none' && backup.status === 'online') {
      node.access = 'none';
      node.status = 'online';
      world.blue.confirmed.delete(node.id);
      world.blue.clearedAt.set(node.id, world.turn);
      addLog(world, { side: 'system', text: `${node.name} działa po przywróceniu z kopii`, nodeId: node.id, visibleToBlue: true });
    } else {
      node.status = 'isolated';
      world.blue.backupSuspect = true;
      addLog(world, { side: 'system', text: `Przywracanie nie powiodło się: ${node.name}. Sprawdź serwer kopii`, nodeId: node.id, visibleToBlue: true });
    }
  }
}
