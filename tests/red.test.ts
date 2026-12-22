import { describe, expect, it } from 'vitest';
import { Rng } from '../src/engine/rng';
import { ENTRIES, PLACE_IDS, type PlaceId } from '../src/game/places';
import { DEFENDER_IDS, RED_RULES, chanceOf, newRedGame, planDefender, redLesson, redMoveProblem, redPlay, redSkip, type DefenderId, type RedGame, type RedMove } from '../src/game/red';

type Choice = [RedMove, PlaceId] | null;
const can = (game: RedGame, move: RedMove, id: PlaceId) => redMoveProblem(game, move, id) === null;

function target(game: RedGame): PlaceId {
  if (game.taken.includes('files')) return 'db';
  if (ENTRIES.some((id) => game.taken.includes(id))) return 'files';
  return [...ENTRIES].sort((a, b) => (game.repaired[a] ?? 0) - (game.repaired[b] ?? 0))[0]!;
}
/** Always runs straight at the data. */
const rush = (game: RedGame): Choice => (can(game, 'steal', 'db') ? ['steal', 'db'] : ['loud', can(game, 'loud', 'db') ? 'db' : can(game, 'loud', 'files') ? 'files' : ENTRIES.find((id) => can(game, 'loud', id))!]);
/** A decoy first, then a loud move, as the advice about the Administrator says. */
const decoyFirst = (game: RedGame): Choice => {
  if (can(game, 'steal', 'db')) return ['steal', 'db'];
  const goal = target(game);
  const decoy = (['zofia', 'marek', 'ania', 'www'] as PlaceId[]).find((id) => id !== goal && !game.taken.includes(id) && can(game, 'decoy', id));
  return game.moves === 2 && game.alarms.length < 2 && decoy ? ['decoy', decoy] : ['loud', goal];
};
/** A decoy closer to the data than the real goal, as the advice about the Expert says. */
const decoyDeeper = (game: RedGame): Choice => {
  if (can(game, 'steal', 'db')) return ['steal', 'db'];
  const goal = target(game);
  const decoy = goal === 'files' ? 'db' : 'files';
  return game.moves === 2 && goal !== 'db' && can(game, 'decoy', decoy) ? ['decoy', decoy] : ['loud', goal];
};

function run(seed: string, defender: DefenderId, choose: (game: RedGame) => Choice): RedGame {
  let game = newRedGame(seed, defender);
  while (!game.outcome) {
    const choice = choose(game);
    game = choice ? redPlay(game, ...choice) : redSkip(game);
  }
  return game;
}
const wins = (defender: DefenderId, choose: (game: RedGame) => Choice, games = 500) =>
  Array.from({ length: games }, (_, i) => run(`r${i}`, defender, choose)).filter((g) => g.outcome === 'won').length / games;

describe('Red Team', () => {
  it('each defender is harder than the one before, and the advice beats rushing', () => {
    expect(wins('trainee', rush)).toBeGreaterThan(0.9);
    expect(wins('admin', rush)).toBeLessThan(0.65);
    expect(wins('admin', decoyFirst)).toBeGreaterThan(0.8);
    expect(wins('expert', decoyDeeper)).toBeGreaterThan(wins('expert', rush) + 0.04);
    expect(wins('expert', decoyDeeper)).toBeLessThan(0.6);
  });

  it('doing nothing never wins', () => {
    for (const id of DEFENDER_IDS) expect(wins(id, () => null, 20)).toBe(0);
  });

  it('the defender acts only on alarms and on what it has already found', () => {
    for (const defender of DEFENDER_IDS) {
      for (let i = 0; i < 50; i++) {
        const game = redPlay(newRedGame(`d${i}`, defender), 'loud', 'www');
        const lie = { ...game, taken: PLACE_IDS.filter((id) => !game.taken.includes(id)) };
        expect(planDefender(lie, new Rng('same'))).toEqual(planDefender(game, new Rng('same')));
      }
    }
  });

  it('the database can be reached only through the file server', () => {
    const game = newRedGame('x', 'trainee');
    expect(redMoveProblem(game, 'loud', 'files')).not.toBeNull();
    expect(redMoveProblem({ ...game, taken: ['www'] }, 'loud', 'files')).toBeNull();
    expect(redMoveProblem({ ...game, taken: ['www'] }, 'loud', 'db')).not.toBeNull();
    expect(redMoveProblem({ ...game, taken: ['files'] }, 'loud', 'db')).toBeNull();
  });

  it('a repair throws the player out and makes the place harder to enter', () => {
    const game: RedGame = { ...newRedGame('x', 'trainee'), taken: ['www'], found: ['www'] };
    const after = redSkip(game);
    expect(after.taken).toEqual([]);
    expect(chanceOf(after, 'loud', 'www')).toBeCloseTo(RED_RULES.loud.entry - RED_RULES.harder);
  });

  it('a move does not change the old state, and the same moves give the same game', () => {
    const game = newRedGame('x', 'expert');
    const copy = structuredClone(game);
    redPlay(game, 'loud', 'www');
    expect(game).toEqual(copy);
    expect(run('same', 'expert', decoyDeeper)).toEqual(run('same', 'expert', decoyDeeper));
    expect(redLesson(run('same', 'expert', decoyDeeper)).join()).not.toMatch(/undefined/);
  });
});
