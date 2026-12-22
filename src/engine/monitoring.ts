import { RED_ACTIONS } from './config';
import type { NetNode, NoiseEvent, RedActionType } from './types';
import { addLog, clamp01, getNode, type World } from './world';

function raiseAlert(world: World, nodeId: string, signal: RedActionType, confidence: number, real: boolean): void {
  world.alerts.push({ id: world.alerts.length, turn: world.turn, nodeId, signal, confidence, real, finding: null });
  const text = `Alert: ${RED_ACTIONS[signal].label}, ${getNode(world, nodeId).name}, pewność ${Math.round(confidence * 100)}%`;
  addLog(world, { side: 'monitoring', text, nodeId, visibleToBlue: true });
}

export function detectionChance(noise: number, coverage: number): number {
  return clamp01(noise * coverage);
}

/** A false alarm must look possible for its node. Otherwise it would give itself away. */
export function plausibleSignals(node: Pick<NetNode, 'zone' | 'type'>): RedActionType[] {
  const signals: RedActionType[] = ['recon', 'escalate', 'steal-credentials', 'lateral'];
  if (node.zone === 'office') signals.push('phishing');
  if (node.zone === 'dmz') signals.push('exploit');
  if (node.type === 'database') signals.push('exfiltrate');
  return signals;
}

/** Turns some events into alerts and adds false alarms. */
export function runMonitoring(world: World, events: NoiseEvent[]): void {
  const rng = world.rng.monitoring;
  for (const event of events) {
    const node = getNode(world, event.nodeId);
    if (rng.chance(detectionChance(event.noise, node.monitoring))) {
      raiseAlert(world, node.id, event.signal, rng.between(0.4, 0.95), true);
    }
  }
  for (const node of world.nodes.values()) {
    if (node.status === 'online' && rng.chance(world.config.falseAlarmChance)) {
      raiseAlert(world, node.id, rng.pick(plausibleSignals(node)), rng.between(0.1, 0.7), false);
    }
  }
}
