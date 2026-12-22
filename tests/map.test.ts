import { describe, expect, it } from 'vitest';
import { DEFAULT_CONFIG, createWorld, playTurn, type World } from '../src/engine';
import { plausibleSignals } from '../src/engine/monitoring';
import { corridors, currentMoves, mapNodes } from '../src/ui/mapModel';

function everyTurn(check: (world: World) => void): void {
  for (let seed = 1; seed <= 25; seed++) {
    const world = createWorld(DEFAULT_CONFIG, seed);
    while (!world.outcome) {
      playTurn(world);
      check(world);
    }
  }
}

describe('SOC view', () => {
  it('does not change when only the hidden truth changes', () => {
    everyTurn((world) => {
      const before = mapNodes(world, 'soc');
      const real = [...world.nodes.values()].map((n) => n.access);
      for (const n of world.nodes.values()) n.access = n.access === 'none' ? 'admin' : 'none';
      expect(mapNodes(world, 'soc')).toEqual(before);
      [...world.nodes.values()].forEach((n, i) => (n.access = real[i] ?? 'none'));
    });
  });

  it('never shows Red moves', () => {
    let seen = 0;
    everyTurn((world) => {
      expect(currentMoves(world, 'soc')).toEqual([]);
      seen += currentMoves(world, 'full').length;
    });
    expect(seen).toBeGreaterThan(100);
  });
});

it('the map draws the firewall rules of the chosen network', () => {
  const lines = (segmentation: boolean) => corridors(segmentation).map((c) => `${c.a}-${c.b}`);
  expect(lines(true)).toContain('files-db');
  expect(lines(true)).not.toContain('office-servers');
  expect(lines(false)).toContain('office-servers');
});

it('false alarms look possible for the node', () => {
  expect(plausibleSignals({ zone: 'servers', type: 'files' })).not.toContain('phishing');
  expect(plausibleSignals({ zone: 'servers', type: 'database' })).toContain('exfiltrate');
  everyTurn((world) => {
    for (const alert of world.alerts) {
      const node = world.nodes.get(alert.nodeId);
      if (node) expect(plausibleSignals(node)).toContain(alert.signal);
    }
  });
});
