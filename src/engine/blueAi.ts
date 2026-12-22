import { BLUE_ACTIONS } from './config';
import type { BlueNode, BlueView } from './blue';
import type { BlueAction } from './types';

/** Alerts older than this are left alone. */
const ALERT_MEMORY = 12;

/**
 * Picks one action, or null to end the turn. It gets only the Blue view, so it
 * cannot use hidden facts.
 */
export function chooseBlueAction(view: BlueView): BlueAction | null {
  const { budget } = view;
  const can = (type: BlueAction['type']) => BLUE_ACTIONS[type].cost <= budget;
  const nodes = new Map(view.nodes.map((n) => [n.id, n]));
  const lossLeft = view.lossLimit - view.businessLoss;
  const byValue = (a: BlueNode, b: BlueNode) => b.value - a.value;

  const backup = nodes.get('backup');
  const canRestore = backup?.status === 'online' && !backup.confirmed && !view.backupSuspect;
  const confirmed = view.nodes.filter((n) => n.confirmed).sort(byValue);

  // 1. A confirmed node is restored, or at least cut off.
  for (const node of confirmed) {
    if (node.status === 'restoring') continue;
    if (canRestore && node.type !== 'backup' && can('restore')) return { type: 'restore', nodeId: node.id };
    if (node.status === 'online' && can('isolate') && lossLeft > node.value * 5) return { type: 'isolate', nodeId: node.id };
  }

  // 2. Passwords from a confirmed zone may be stolen, so reset them now and then.
  for (const node of confirmed) {
    const last = view.resetAt.get(node.zone);
    if (can('reset-passwords') && (last === undefined || view.turn - last > 6)) return { type: 'reset-passwords', zone: node.zone };
  }

  // 3. The company is close to its loss limit: bring back the most expensive node.
  const isolated = view.nodes.filter((n) => n.status === 'isolated').sort(byValue)[0];
  if (isolated && can('reconnect') && lossLeft <= isolated.value * 3) return { type: 'reconnect', nodeId: isolated.id };

  // 4. The most important open alert: node value x confidence.
  const open = view.alerts
    .filter((alert) => {
      const node = nodes.get(alert.nodeId);
      if (!node || node.confirmed || node.status !== 'online') return false;
      if (alert.finding === 'clean' || alert.finding === 'compromised') return false;
      if (node.clearedAt !== null && node.clearedAt >= alert.turn) return false;
      return view.turn - alert.turn <= ALERT_MEMORY;
    })
    .sort((a, b) => (nodes.get(b.nodeId)?.value ?? 0) * b.confidence - (nodes.get(a.nodeId)?.value ?? 0) * a.confidence);
  if (open[0] && can('investigate')) return { type: 'investigate', alertId: open[0].id };

  // 5. Nothing urgent: patch the most valuable node with the fewest patches.
  const toPatch = view.nodes.filter((n) => n.patches < view.maxPatches && n.status === 'online').sort((a, b) => a.patches - b.patches || byValue(a, b))[0];
  if (toPatch && can('patch')) return { type: 'patch', nodeId: toPatch.id };
  return null;
}
