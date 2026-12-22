import { describe, expect, it } from 'vitest';
import {
  DEFAULT_CONFIG,
  INTERNET,
  RED_ACTIONS,
  applyBlueAction,
  blueActionProblem,
  blueView,
  canReach,
  createWorld,
  finishTurn,
  playTurn,
  runGame,
  type BluePolicy,
  type GameConfig,
  type NetNode,
  type World,
} from '../src/engine';
import { detectionChance } from '../src/engine/monitoring';
import { applyRedAction, attackChance, redActionProblem } from '../src/engine/red';
import { chooseRedAction, possibleRedActions, redView } from '../src/engine/redAi';
import { Rng } from '../src/engine/rng';

const flat: GameConfig = { ...DEFAULT_CONFIG, segmentation: false };
const SEEDS = Array.from({ length: 60 }, (_, i) => i + 1);

function node(world: World, id: string): NetNode {
  const found = world.nodes.get(id);
  if (!found) throw new Error(id);
  return found;
}

describe('determinism', () => {
  it('gives the same game for the same seed and config', () => {
    for (const seed of SEEDS.slice(0, 10)) {
      const a = runGame(seed);
      const b = runGame(seed);
      expect(a.log).toEqual(b.log);
      expect(a.outcome).toEqual(b.outcome);
    }
  });

  it('gives different games for different seeds', () => {
    expect(runGame(1).log).not.toEqual(runGame(2).log);
  });
});

describe('what each side knows', () => {
  it('Red starts without any discovered node and cannot attack one', () => {
    const world = createWorld(DEFAULT_CONFIG, 1);
    expect(redView(world).known.size).toBe(0);
    expect(redActionProblem(world, { type: 'exploit', target: 'www' })).toBe('target not discovered');
    expect(() => applyRedAction(world, { type: 'exploit', target: 'www' })).toThrow();
  });

  it('Red AI never picks a target it has not discovered', () => {
    let checked = 0;
    for (const seed of SEEDS) {
      const world = createWorld(DEFAULT_CONFIG, seed);
      while (!world.outcome) {
        for (const action of possibleRedActions(world, redView(world))) {
          if (!('target' in action)) continue;
          expect(world.red.discovered.has(action.target)).toBe(true);
          checked += 1;
        }
        playTurn(world);
      }
    }
    expect(checked).toBeGreaterThan(1000);
  });

  it('Blue view hides the real state of nodes, true alerts and Red actions', () => {
    const world = runGame(42);
    const view = blueView(world, 3);
    expect(view.alerts.length).toBeGreaterThan(0);
    for (const alert of view.alerts) expect(alert).not.toHaveProperty('real');
    for (const n of view.nodes) {
      expect(n).not.toHaveProperty('access');
      expect(n).not.toHaveProperty('vulnerability');
    }
    expect(view.log.some((entry) => entry.side === 'red')).toBe(false);
  });
});

describe('network', () => {
  it('segmentation changes what the office can reach', () => {
    const { nodes } = createWorld(DEFAULT_CONFIG, 1);
    const servers = ['dc', 'files', 'db', 'backup'];
    expect(servers.filter((id) => canReach('ws1', id, nodes, false))).toEqual(servers);
    expect(servers.filter((id) => canReach('ws1', id, nodes, true))).toEqual(['dc', 'files']);
  });

  it('with segmentation only the file server reaches the database, and only the DC reaches the backup', () => {
    const { nodes } = createWorld(DEFAULT_CONFIG, 1);
    const sources = [INTERNET, ...nodes.keys()];
    expect(sources.filter((from) => canReach(from, 'db', nodes, true))).toEqual(['files']);
    expect(sources.filter((from) => canReach(from, 'backup', nodes, true))).toEqual(['dc']);
  });

  it('isolation blocks lateral movement', () => {
    const world = createWorld(flat, 1);
    node(world, 'ws1').access = 'admin';
    world.red.credentials.add('office');
    world.red.links.set('ws1', new Set(['files']));
    node(world, 'files').vulnerability = 1;
    node(world, 'files').status = 'isolated';
    for (let i = 0; i < 50; i++) applyRedAction(world, { type: 'lateral', from: 'ws1', target: 'files' });
    expect(node(world, 'files').access).toBe('none');

    node(world, 'files').status = 'online';
    node(world, 'ws1').status = 'isolated';
    expect(redActionProblem(world, { type: 'lateral', from: 'ws1', target: 'files' })).toBe('no access to the source');
  });

  // Your task: isolate a node, reconnect it with applyBlueAction, and check canReach() before and after.
it('a reconnected node can be reached again', () => {
  const world = createWorld(flat, 1);
  node(world, 'files').status = 'isolated';
  expect(canReach('ws1', 'files', world.nodes, false)).toBe(false);

  applyBlueAction(world, { type: 'reconnect', nodeId: 'files' }, 3);
  expect(canReach('ws1', 'files', world.nodes, false)).toBe(true);
});
});

describe('Red actions', () => {
  it('needs stolen passwords to enter a server, and a reset takes them away', () => {
    const world = createWorld(flat, 1);
    node(world, 'ws1').access = 'admin';
    world.red.links.set('ws1', new Set(['files']));
    const move = { type: 'lateral', from: 'ws1', target: 'files' } as const;
    expect(redActionProblem(world, move)).toBe('no stolen passwords');
    world.red.credentials.add('office');
    expect(redActionProblem(world, move)).toBeNull();
    applyBlueAction(world, { type: 'reset-passwords', zone: 'office' }, 3);
    expect(redActionProblem(world, move)).toBe('no stolen passwords');
  });

  it('data leaves only from the database and only with admin access', () => {
    const world = createWorld(flat, 1);
    node(world, 'files').access = 'admin';
    expect(redActionProblem(world, { type: 'exfiltrate', target: 'files' })).not.toBeNull();
    node(world, 'db').access = 'user';
    expect(redActionProblem(world, { type: 'exfiltrate', target: 'db' })).not.toBeNull();
    node(world, 'db').access = 'admin';
    expect(redActionProblem(world, { type: 'exfiltrate', target: 'db' })).toBeNull();
  });

  it('never picks an action it cannot pay for', () => {
    for (const seed of SEEDS) {
      const action = chooseRedAction(createWorld(DEFAULT_CONFIG, seed), 1);
      if (action) expect(RED_ACTIONS[action.type].cost).toBeLessThanOrEqual(1);
    }
  });
});

describe('restore from backup', () => {
  function worldWithTakenFiles(): World {
    const world = createWorld(DEFAULT_CONFIG, 1);
    node(world, 'files').access = 'admin';
    world.trace.firstCompromiseTurn = 1;
    return world;
  }
  const restore = { type: 'restore', nodeId: 'files' } as const;

  it('cleans the node after a few turns when the backup is clean', () => {
    const world = worldWithTakenFiles();
    applyBlueAction(world, restore, 3);
    for (let i = 1; i < DEFAULT_CONFIG.blue.restoreTurns; i++) finishTurn(world);
    expect(node(world, 'files').status).toBe('restoring');
    finishTurn(world);
    expect(node(world, 'files')).toMatchObject({ status: 'online', access: 'none' });
  });

  it('fails only at the end when the backup is taken, without an early hint', () => {
    const world = worldWithTakenFiles();
    node(world, 'backup').access = 'user';
    expect(blueActionProblem(world, restore, 3)).toBeNull();
    applyBlueAction(world, restore, 3);
    for (let i = 1; i < DEFAULT_CONFIG.blue.restoreTurns; i++) finishTurn(world);
    expect(blueView(world, 3).backupSuspect).toBe(false);
    finishTurn(world);
    expect(node(world, 'files')).toMatchObject({ status: 'isolated', access: 'admin' });
    expect(blueView(world, 3).backupSuspect).toBe(true);
  });
});

describe('end of the game', () => {
  it('Blue cannot win by eviction before Red has taken anything', () => {
    const world = createWorld(DEFAULT_CONFIG, 1);
    for (let i = 0; i < 20; i++) finishTurn(world);
    expect(world.outcome).toBeNull();
  });

  it('Blue wins after the network stays clean long enough', () => {
    const world = createWorld(DEFAULT_CONFIG, 1);
    world.trace.firstCompromiseTurn = 1;
    for (let i = 1; i < DEFAULT_CONFIG.blue.evictionTurns; i++) finishTurn(world);
    expect(world.outcome).toBeNull();
    finishTurn(world);
    expect(world.outcome).toMatchObject({ winner: 'blue', reason: 'red-evicted' });
  });

  it('isolating the database from turn one and waiting always loses', () => {
    const wait: BluePolicy = (view) =>
      view.nodes.find((n) => n.id === 'db')?.status === 'online' ? { type: 'isolate', nodeId: 'db' } : null;
    for (const seed of SEEDS) {
      expect(runGame(seed, DEFAULT_CONFIG, wait).outcome).toMatchObject({ winner: 'red', reason: 'business-loss' });
    }
  });

  it('every game ends within the turn limit', () => {
    for (const seed of SEEDS) {
      const { outcome } = runGame(seed);
      expect(outcome).not.toBeNull();
      expect(outcome?.turn).toBeLessThanOrEqual(DEFAULT_CONFIG.turnLimit);
    }
  });
});

describe('probabilities', () => {
  const inRange = (p: number) => p >= 0 && p <= 1;

  it('stay between 0 and 1, even for extreme values', () => {
    for (const vulnerability of [0, 0.5, 1, 5])
      for (const hardening of [-1, 0, 0.5, 1, 2])
        for (const skill of [0, 0.9, 3]) expect(inRange(attackChance({ vulnerability, hardening }, skill))).toBe(true);
    for (const noise of [0, 0.5, 4]) for (const coverage of [-1, 0, 1, 2]) expect(inRange(detectionChance(noise, coverage))).toBe(true);
  });

  it('the generator stays in range and is roughly even', () => {
    const rng = new Rng('test');
    const rolls = Array.from({ length: 10_000 }, () => rng.next());
    expect(rolls.every((x) => x >= 0 && x < 1)).toBe(true);
    expect(rolls.reduce((a, b) => a + b) / rolls.length).toBeCloseTo(0.5, 1);
  });
});
