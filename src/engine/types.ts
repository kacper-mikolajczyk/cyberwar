export type Zone = 'dmz' | 'office' | 'servers';
export type NodeType = 'web' | 'mail' | 'workstation' | 'dc' | 'files' | 'database' | 'backup';
export type Access = 'none' | 'user' | 'admin';
export type Status = 'online' | 'isolated' | 'restoring';

/** Where Red stands when it acts: a node, or the internet. */
export type Source = string;
export const INTERNET: Source = 'internet';

export interface NetNode {
  readonly id: string;
  readonly name: string;
  readonly type: NodeType;
  readonly zone: Zone;
  readonly hardening: number;
  readonly monitoring: number;
  /** Business loss for every turn the node is offline. Also its priority for Blue AI. */
  readonly value: number;
  /** Goes down when Blue patches the node. */
  vulnerability: number;
  patches: number;
  access: Access;
  status: Status;
  /** Turns left until a running restore ends. */
  restoreLeft: number;
}

/** What the player sees on the map in the full view. */
export type NodeState = 'clean' | 'user' | 'admin' | 'isolated' | 'restoring';

export type RedActionType =
  | 'recon'
  | 'phishing'
  | 'exploit'
  | 'escalate'
  | 'steal-credentials'
  | 'lateral'
  | 'exfiltrate';

export type RedAction =
  | { type: 'phishing' }
  | { type: 'recon'; from: Source }
  | { type: 'exploit'; target: string }
  | { type: 'escalate'; target: string }
  | { type: 'steal-credentials'; target: string }
  | { type: 'lateral'; from: string; target: string }
  | { type: 'exfiltrate'; target: string };

export type BlueAction =
  | { type: 'investigate'; alertId: number }
  | { type: 'isolate'; nodeId: string }
  | { type: 'reconnect'; nodeId: string }
  | { type: 'patch'; nodeId: string }
  | { type: 'reset-passwords'; zone: Zone }
  | { type: 'restore'; nodeId: string };

export type BlueActionType = BlueAction['type'];

/** Something Red did, before monitoring decides if Blue hears about it. */
export interface NoiseEvent {
  nodeId: string;
  signal: RedActionType;
  noise: number;
  logId: number;
}

export type Finding = 'compromised' | 'clean' | 'inconclusive';

/** Full alert. `real` is the hidden truth and never goes to the Blue view. */
export interface Alert {
  id: number;
  turn: number;
  nodeId: string;
  signal: RedActionType;
  confidence: number;
  real: boolean;
  finding: Finding | null;
}
export type BlueAlert = Omit<Alert, 'real'>;

export interface LogEntry {
  id: number;
  turn: number;
  side: 'red' | 'blue' | 'monitoring' | 'system';
  text: string;
  nodeId?: string;
  /** Where a Red action started. The map draws a line from here to `nodeId`. */
  from?: Source;
  ok?: boolean;
  /** False for everything Blue must not know. */
  visibleToBlue: boolean;
}

export interface RedState {
  discovered: Set<string>;
  /** Links that recon has shown: source -> reachable nodes. */
  links: Map<Source, Set<string>>;
  /** Zones where working passwords were stolen. */
  credentials: Set<Zone>;
  /** Nodes that did not answer. Red leaves them alone until the given turn. */
  unreachableUntil: Map<string, number>;
  exfiltrated: number;
}

export interface BlueState {
  confirmed: Set<string>;
  /** Turn of the last "clean" finding for a node. */
  clearedAt: Map<string, number>;
  /** Turn of the last password reset for a zone. */
  resetAt: Map<Zone, number>;
  /** Set when a restore fails: the only way Blue learns the backup is bad. */
  backupSuspect: boolean;
  businessLoss: number;
}

export type EndReason = 'data-stolen' | 'business-loss' | 'red-evicted' | 'time-limit';
export interface Outcome {
  winner: 'red' | 'blue';
  reason: EndReason;
  turn: number;
}

/** Log ids behind each number, so the UI can show where it comes from. */
export interface Trace {
  compromised: Map<string, number>;
  detection: { turn: number; logId: number } | null;
  response: { turn: number; logId: number } | null;
  firstCompromiseTurn: number | null;
  exfiltration: number[];
  downtime: Map<string, number>;
}
