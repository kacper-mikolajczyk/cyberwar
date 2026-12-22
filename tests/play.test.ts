import { describe, expect, it } from 'vitest';
import { act, endTurn, goOn, moveProblem, newGame, play, type Game } from '../src/game/game';
import { INTRUDER_IDS, type IntruderId } from '../src/game/intruders';
import { LEVELS, type Level } from '../src/game/levels';
import { hint } from '../src/game/hints';
import { PLACE_IDS } from '../src/game/places';
import { intruderText, lesson, pathToData } from '../src/game/story';
import { visible } from '../src/play/PlayApp';

function run(seed: string, step: (game: Game) => Game | null, intruder: IntruderId = 'rookie', level: Level = 1): Game {
  let game = newGame(seed, intruder, false, level);
  while (!game.outcome) game = step(game) ?? endTurn(game);
  return game;
}
const followHints = (game: Game): Game | null => {
  const { move } = hint(game);
  return move ? play(game, move.move, move.place) : null;
};
const wins = (step: (game: Game) => Game | null, intruder: IntruderId = 'rookie', level: Level = 1, games = 300) =>
  Array.from({ length: games }, (_, i) => run(`t${i}`, step, intruder, level)).filter((g) => g.outcome === 'won').length / games;

describe('balance', () => {
  it.each(INTRUDER_IDS)('%s: doing nothing loses, careful play usually wins but not always', (id) => {
    expect(wins(() => null, id)).toBeLessThan(0.05);
    expect(wins(followHints, id)).toBeGreaterThan(0.5);
    expect(wins(followHints, id)).toBeLessThan(0.97);
  });

  it.each(INTRUDER_IDS)('%s: each level is harder, and the last one can still be won', (id) => {
    const [easy, hard, nightmare] = ([1, 2, 3] as const).map((level) => wins(followHints, id, level)) as [number, number, number];
    expect(hard).toBeLessThan(easy - 0.05);
    expect(nightmare).toBeLessThan(hard - 0.05);
    expect(nightmare).toBeGreaterThan(0.05);
  });

  it('cutting off the only road to the data and waiting always loses', () => {
    for (const id of ['files', 'db'] as const) expect(wins((g) => (moveProblem(g, 'cut', id) ? null : play(g, 'cut', id)))).toBe(0);
  });
});

describe('fair play', () => {
  it('the map, the hints and the buttons do not depend on hidden facts', () => {
    for (let i = 0; i < 40; i++) {
      const id = INTRUDER_IDS[i % 4];
      run(`f${i}`, (game) => {
        const lie = structuredClone(game);
        for (const id of PLACE_IDS) lie.places[id].taken = !lie.places[id].taken;
        for (const alarm of lie.alarms) alarm.real = !alarm.real;
        expect(visible(lie)).toEqual(visible(game));
        expect(hint(lie)).toEqual(hint(game));
        return followHints(game);
      }, id);
    }
  });

  it('the same seed and moves give the same game', () => {
    expect(run('same', followHints)).toEqual(run('same', followHints));
  });
});

describe('moves', () => {
  it('the lesson starts with an intruder on Marek’s computer, and one turn removes him', () => {
    const game = newGame('x', 'rookie', true);
    expect(game.alarms[0]?.place).toBe('marek');
    const checked = act(game, 'check', 'marek');
    expect(checked.game.turn).toBe(1);
    expect(checked.game.places.marek.known).toBe('taken');
    const repaired = act(checked.game, 'repair', 'marek');
    expect(repaired.game.places.marek.taken).toBe(false);
    expect(repaired.game.turn).toBe(2);
    expect(repaired.result?.text).toContain('naprawione');
  });

  it('the player always has something to do against intruders that always raise alarms, and no break-in is silent', () => {
    for (let i = 0; i < 100; i++) {
      let game = newGame(`q${i}`);
      while (!game.outcome) {
        const waiting = game.alarms.some((a) => a.open) || PLACE_IDS.some((id) => game.places[id].cut || game.places[id].known === 'taken');
        expect(waiting).toBe(true);
        const { move } = hint(game);
        game = move ? act(game, move.move, move.place).game : goOn(game);
      }
      expect(game.steps.filter((s) => s.who === 'intruder').every((s) => s.alarm)).toBe(true);
    }
  });

  it('play() leaves the old state alone', () => {
    const game = newGame('x', 'rookie', true);
    const copy = structuredClone(game);
    play(game, 'check', 'marek');
    expect(game).toEqual(copy);
  });
});

it('every finished game has an explanation and a replay of each turn', () => {
  const seen = new Set<string>();
  const styles = [followHints, () => null, (g: Game) => (moveProblem(g, 'cut', 'files') ? null : play(g, 'cut', 'files'))];
  for (const style of styles) {
    for (let i = 0; i < 60; i++) {
      const game = run(`e${i}`, style, INTRUDER_IDS[i % 4]);
      seen.add(game.outcome ?? '');
      expect(lesson(game).length).toBeGreaterThan(0);
      expect(game.frames.map((f) => f.turn)).toEqual(Array.from({ length: game.turn }, (_, t) => t + 1));
      for (let t = 1; t <= game.turn; t++) expect(intruderText(game, t)).not.toMatch(/undefined/);
      if (game.outcome === 'stolen') {
        expect(pathToData(game).map((s) => s.place).slice(-2)).toEqual(['files', 'db']);
        expect(game.stolen).toBe(LEVELS[game.level].dataParts);
      }
    }
  }
  expect([...seen].sort()).toEqual(['broke', 'stolen', 'won']);
});
