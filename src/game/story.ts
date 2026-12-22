import { type Game, type Step } from './game';
import { LEVELS } from './levels';
import { PLACES, PLACE_IDS, type PlaceId } from './places';

/** What the intruder did in one turn, told after the game. */
export function intruderText(game: Game, turn: number): string {
  const steps = game.steps.filter((s) => s.turn === turn && s.who === 'intruder');
  if (steps.length === 0) return 'Włamywacz nie miał którędy wejść.';
  return steps.map(stepText).join(' Drugi ruch: ');
}

function stepText(step: Step): string {
  if (step.move === 'steal') return step.ok ? 'Włamywacz ukradł część danych.' : 'Włamywacz próbował skopiować dane, ale mu się nie udało.';
  const from = step.from && step.from !== 'internet' ? ` ${PLACES[step.from].outOf}` : ' z internetu';
  const what = step.ok ? `Włamywacz wszedł ${PLACES[step.place].into}${from}.` : `Włamywacz próbował wejść ${PLACES[step.place].into}${from}. Nie udało się.`;
  return `${what} ${step.alarm ? 'Był alarm.' : 'Alarmu nie było.'}`;
}

function lastEntry(game: Game, place: PlaceId, before: number): Step | undefined {
  return game.steps.filter((s) => s.who === 'intruder' && s.move === 'enter' && s.ok && s.place === place && s.turn <= before).at(-1);
}

/** The path that ended in the last theft, from the first place to the database. */
export function pathToData(game: Game): Step[] {
  const theft = game.steps.filter((s) => s.move === 'steal' && s.ok).at(-1);
  const path: Step[] = [];
  let step = theft && lastEntry(game, 'db', theft.turn);
  while (step) {
    path.unshift(step);
    step = step.from && step.from !== 'internet' ? lastEntry(game, step.from, step.turn) : undefined;
  }
  return path;
}

/** Two or three sentences that explain the result. */
export function lesson(game: Game): string[] {
  const caught = game.steps.filter((s) => s.move === 'repair' && s.ok).length;
  const falseAlarms = game.alarms.filter((a) => !a.real).length;

  if (game.outcome === 'stolen') {
    const path = pathToData(game);
    const route = path.map((s) => `tura ${s.turn}: ${PLACES[s.place].name}`).join(', ');
    const missed = path.find((s, i) => {
      const next = path[i + 1]?.turn ?? game.turn;
      if (next === s.turn) return false; // two moves in one turn left no time to react
      return !game.steps.some((p) => p.who === 'player' && p.place === s.place && p.turn >= s.turn && p.turn < next);
    });
    const lines = [`Droga włamywacza do danych: ${route}.`];
    if (missed?.alarm) lines.push(`Najważniejszy moment to tura ${missed.turn}. Był alarm (${PLACES[missed.place].name}), ale nie zareagowałeś, zanim poszedł dalej.`);
    else if (missed) lines.push(`W turze ${missed.turn} wszedł bez alarmu (${PLACES[missed.place].name}). Dlatego gdy zostają Ci ruchy, sprawdzaj też spokojne miejsca.`);
    return lines;
  }

  if (game.outcome === 'broke') {
    const costs = PLACE_IDS.map((id) => ({
      id,
      loss:
        game.steps.filter((s) => s.move === 'repair' && s.place === id).length * PLACES[id].repairCost +
        cutTurns(game, id) * PLACES[id].cost,
    })).sort((a, b) => b.loss - a.loss);
    const top = costs[0];
    return [
      top ? `Najwięcej kosztowało: ${PLACES[top.id].name} (${top.loss} tys. zł).` : '',
      'Odcięcie kosztuje w każdej turze, a naprawa serwera plików i bazy też nie jest darmowa. Najtaniej jest złapać włamywacza wcześniej, na komputerach pracowników.',
    ].filter(Boolean);
  }

  return [
    `Wyrzuciłeś włamywacza ${caught} ${caught === 1 ? 'raz' : 'razy'}. Fałszywych alarmów było ${falseAlarms}.`,
    game.stolen === 0 ? 'Nie ukradł ani jednej części danych.' : `Zdążył ukraść ${game.stolen} z ${LEVELS[game.level].dataParts} części danych.`,
  ];
}

/** Turns that ended with the place cut off. */
function cutTurns(game: Game, id: PlaceId): number {
  let cut = false;
  let turns = 0;
  for (let turn = 1; turn <= game.turn; turn++) {
    for (const s of game.steps) {
      if (s.turn !== turn || s.who !== 'player' || s.place !== id) continue;
      if (s.move === 'cut') cut = true;
      if (s.move === 'connect' || s.move === 'repair') cut = false;
    }
    if (cut) turns += 1;
  }
  return turns;
}
