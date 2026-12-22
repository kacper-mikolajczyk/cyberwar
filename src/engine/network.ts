import { LINKS, SERVER_SPECS, WORKSTATION_SPEC, type GameConfig, type NodeSpec } from './config';
import { INTERNET, type NetNode, type NodeState, type Source } from './types';

export function buildNodes(config: GameConfig): Map<string, NetNode> {
  const workstations: NodeSpec[] = Array.from({ length: config.workstations }, (_, i) => ({
    id: `ws${i + 1}`,
    name: `Stacja ${i + 1}`,
    type: 'workstation',
    zone: 'office',
    ...WORKSTATION_SPEC,
  }));
  return new Map(
    [...SERVER_SPECS, ...workstations].map((spec) => [
      spec.id,
      {
        ...spec,
        monitoring: config.monitoring[spec.zone],
        patches: 0,
        access: 'none',
        status: 'online',
        restoreLeft: 0,
      },
    ]),
  );
}

/** Firewall rule only: ignores whether the nodes are online. */
export function isLinkAllowed(from: Source, target: NetNode, nodes: Map<string, NetNode>, segmentation: boolean): boolean {
  if (from === target.id) return false;
  const fromZone = from === INTERNET ? INTERNET : nodes.get(from)?.zone;
  return LINKS[segmentation ? 'segmented' : 'flat'].some(
    (rule) => (rule.from === from || rule.from === fromZone) && (rule.to === target.id || rule.to === target.zone),
  );
}

/** True when traffic can really go from one place to the other right now. */
export function canReach(from: Source, targetId: string, nodes: Map<string, NetNode>, segmentation: boolean): boolean {
  const target = nodes.get(targetId);
  if (!target || target.status !== 'online') return false;
  if (from !== INTERNET && nodes.get(from)?.status !== 'online') return false;
  return isLinkAllowed(from, target, nodes, segmentation);
}

/** One label for the map. An offline node shows that first. */
export function nodeState(node: NetNode): NodeState {
  if (node.status !== 'online') return node.status;
  return node.access === 'none' ? 'clean' : node.access;
}
