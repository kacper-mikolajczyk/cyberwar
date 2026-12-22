import type { BlueActionType, NodeType, RedActionType, Zone } from './types';

/**
 * Every number of the model lives in this file. docs/MODEL.md explains them.
 * The values are game assumptions, not measurements of real networks.
 */
export interface NodeSpec {
  id: string;
  name: string;
  type: NodeType;
  zone: Zone;
  vulnerability: number;
  hardening: number;
  value: number;
}

/** `from` and `to` are a node id, a zone, or 'internet'. */
export interface LinkRule {
  from: string;
  to: string;
}

export type RedProfile = 'cautious' | 'aggressive';

export interface GameConfig {
  turnLimit: number;
  workstations: number;
  segmentation: boolean;
  monitoring: Record<Zone, number>;
  red: {
    profile: RedProfile;
    skill: number;
    actionPoints: number;
    dataGoal: number;
    dataPerSuccess: number;
    /** Red leaves a silent node alone for this many turns. */
    retryAfter: number;
  };
  blue: {
    budget: number;
    lossLimit: number;
    evictionTurns: number;
    investigateChance: number;
    patchFactor: number;
    maxPatches: number;
    restoreTurns: number;
  };
  falseAlarmChance: number;
}

export const DEFAULT_CONFIG: GameConfig = {
  turnLimit: 72,
  workstations: 6,
  segmentation: true,
  monitoring: { dmz: 0.6, office: 0.45, servers: 0.7 },
  red: {
    profile: 'aggressive',
    skill: 0.9,
    actionPoints: 3,
    dataGoal: 30,
    dataPerSuccess: 10,
    retryAfter: 6,
  },
  blue: {
    budget: 3,
    lossLimit: 280,
    evictionTurns: 5,
    investigateChance: 0.7,
    patchFactor: 0.7,
    maxPatches: 2,
    restoreTurns: 4,
  },
  falseAlarmChance: 0.03,
};

export const SERVER_SPECS: NodeSpec[] = [
  { id: 'www', name: 'Serwer WWW', type: 'web', zone: 'dmz', vulnerability: 0.6, hardening: 0.4, value: 4 },
  { id: 'mail', name: 'Serwer poczty', type: 'mail', zone: 'dmz', vulnerability: 0.5, hardening: 0.4, value: 5 },
  { id: 'dc', name: 'Kontroler domeny', type: 'dc', zone: 'servers', vulnerability: 0.5, hardening: 0.5, value: 8 },
  { id: 'files', name: 'Serwer plików', type: 'files', zone: 'servers', vulnerability: 0.6, hardening: 0.35, value: 6 },
  { id: 'db', name: 'Baza danych', type: 'database', zone: 'servers', vulnerability: 0.55, hardening: 0.45, value: 10 },
  { id: 'backup', name: 'Serwer kopii', type: 'backup', zone: 'servers', vulnerability: 0.5, hardening: 0.45, value: 2 },
];

export const WORKSTATION_SPEC = { vulnerability: 0.7, hardening: 0.2, value: 1 };

/** Firewall rules. A link that is not listed is blocked. */
export const LINKS: Record<'flat' | 'segmented', LinkRule[]> = {
  flat: [
    { from: 'internet', to: 'dmz' },
    { from: 'dmz', to: 'dmz' },
    { from: 'dmz', to: 'office' },
    { from: 'dmz', to: 'servers' },
    { from: 'office', to: 'office' },
    { from: 'office', to: 'servers' },
    { from: 'servers', to: 'office' },
    { from: 'servers', to: 'servers' },
  ],
  segmented: [
    { from: 'internet', to: 'dmz' },
    { from: 'dmz', to: 'dmz' },
    { from: 'dmz', to: 'files' },
    { from: 'office', to: 'office' },
    { from: 'office', to: 'files' },
    { from: 'office', to: 'dc' },
    { from: 'files', to: 'db' },
    { from: 'files', to: 'dc' },
    { from: 'dc', to: 'files' },
    { from: 'dc', to: 'office' },
    { from: 'dc', to: 'backup' },
  ],
};

export interface RedActionSpec {
  cost: number;
  noise: number;
  /** Fixed chance, or null when the vulnerability formula decides. */
  chance: number | null;
  label: string;
  technique: string;
  url: string;
}

const attack = (id: string) => `https://attack.mitre.org/techniques/${id}/`;

export const RED_ACTIONS: Record<RedActionType, RedActionSpec> = {
  recon: { cost: 1, noise: 0.15, chance: 0.9, label: 'Rekonesans', technique: 'T1046 Network Service Discovery', url: attack('T1046') },
  phishing: { cost: 2, noise: 0.25, chance: null, label: 'Phishing', technique: 'T1566 Phishing', url: attack('T1566') },
  exploit: { cost: 2, noise: 0.45, chance: null, label: 'Atak na usługę publiczną', technique: 'T1190 Exploit Public-Facing Application', url: attack('T1190') },
  escalate: { cost: 1, noise: 0.35, chance: null, label: 'Eskalacja', technique: 'T1068 Exploitation for Privilege Escalation', url: attack('T1068') },
  'steal-credentials': { cost: 1, noise: 0.35, chance: 0.6, label: 'Kradzież haseł', technique: 'T1003 OS Credential Dumping', url: attack('T1003') },
  lateral: { cost: 2, noise: 0.35, chance: null, label: 'Ruch boczny', technique: 'T1021 Remote Services', url: attack('T1021') },
  exfiltrate: { cost: 2, noise: 0.55, chance: 0.8, label: 'Wyniesienie danych', technique: 'T1041 Exfiltration Over C2 Channel', url: attack('T1041') },
};

export const BLUE_ACTIONS: Record<BlueActionType, { cost: number; label: string }> = {
  investigate: { cost: 1, label: 'Zbadaj alert' },
  isolate: { cost: 1, label: 'Izoluj węzeł' },
  reconnect: { cost: 1, label: 'Podłącz ponownie' },
  patch: { cost: 2, label: 'Załataj' },
  'reset-passwords': { cost: 2, label: 'Reset haseł' },
  restore: { cost: 3, label: 'Przywróć z kopii' },
};

/** How Red AI weighs action cost and the risk of being seen. */
export const RED_WEIGHTS: Record<RedProfile, { cost: number; risk: number }> = {
  aggressive: { cost: 0.1, risk: 0.5 },
  cautious: { cost: 0.1, risk: 2.5 },
};

/** Red does not know real vulnerabilities, so its AI plans with one guess. */
export const RED_GUESSED_CHANCE = 0.3;

export const ZONE_NAMES: Record<Zone, string> = { dmz: 'DMZ', office: 'Biuro', servers: 'Serwery' };
