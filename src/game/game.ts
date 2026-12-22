import { Rng } from '../engine/rng';
import { INTRUDERS, phaseAt, type IntruderId } from './intruders';
import { LEVELS, type Level } from './levels';
import { ENTRIES, PLACES, PLACE_IDS, type PlaceId } from './places';

export const RULES = {
  turns: 20,
  movesPerTurn: 2,
  /** Every extra place the intruder holds makes the file server easier to enter. */
  crowdBonus: 0.15,
};

export const MOVES = { check: 1, cut: 1, connect: 0, repair: 1 } as const;
export type Move = keyof typeof MOVES;

export interface PlaceState {
  /** Hidden from the player until a check or a repair. */
  taken: boolean;
  cut: boolean;
  /** What the player knows, and since when. */
  known: 'taken' | 'clean' | null;
  knownTurn: number;
}

export interface Alarm {
  id: number;
  turn: number;
  place: PlaceId;
  /** Hidden from the player until the end. */
  real: boolean;
  open: boolean;
}

/** One line of the story, for the replay after the game. */
export interface Step {
  turn: number;
  who: 'intruder' | 'player';
  move: 'enter' | 'steal' | Move;
  place: PlaceId;
  from: PlaceId | 'internet' | null;
  /** For a check or a repair: was the intruder there? */
  ok: boolean;
  alarm: boolean;
}

export interface Message {
  tone: 'good' | 'bad' | 'plain';
  text: string;
}

export interface Game {
  seed: string;
  intruder: IntruderId;
  level: Level;
  /** The first game starts with three planned turns that teach the moves. */
  lesson: boolean;
  turn: number;
  moves: number;
  loss: number;
  stolen: number;
  places: Record<PlaceId, PlaceState>;
  alarms: Alarm[];
  steps: Step[];
  /** Taken places at the start of each turn, for the replay. */
  frames: { turn: number; taken: PlaceId[]; cut: PlaceId[]; stolen: number }[];
  message: Message | null;
  outcome: 'won' | 'stolen' | 'broke' | null;
}

export function newGame(seed: string, intruder: IntruderId = 'rookie', lesson = false, level: Level = 1): Game {
  const places = Object.fromEntries(
    PLACE_IDS.map((id) => [id, { taken: false, cut: false, known: null, knownTurn: 0 }]),
  ) as Record<PlaceId, PlaceState>;
  const game: Game = {
    seed, intruder, level, lesson, turn: 1, moves: RULES.movesPerTurn, loss: 0, stolen: 0,
    places, alarms: [], steps: [], frames: [], message: null, outcome: null,
  };
  intruderTurn(game);
  return game;
}

/** Why the player cannot do this now, or null. Never uses hidden facts. */
export function moveProblem(game: Game, move: Move, place: PlaceId): string | null {
  const { cut, known, knownTurn } = game.places[place];
  if (game.outcome) return 'Gra jest skończona';
  if (move === 'check' && known === 'taken') return 'Już wiesz, że jest tu włamywacz';
  if (move === 'check' && known === 'clean' && knownTurn === game.turn) return 'Sprawdzone w tej turze';
  if (move === 'cut' && cut) return 'Już odcięte';
  if (move === 'connect' && !cut) return 'To miejsce działa';
  if (MOVES[move] > game.moves) return 'Nie masz już ruchów';
  return null;
}

/** Returns a new game state. The old one stays as it was. */
export function play(before: Game, move: Move, id: PlaceId): Game {
  if (moveProblem(before, move, id)) return before;
  const game = structuredClone(before);
  const place = game.places[id];
  const { name, at, cost, repairCost } = PLACES[id];
  const wasTaken = place.taken;
  const hadAlarm = game.alarms.some((a) => a.open && a.place === id);
  game.moves -= MOVES[move];
  game.steps.push({ turn: game.turn, who: 'player', move, place: id, from: null, ok: move === 'check' || move === 'repair' ? wasTaken : true, alarm: false });
  const learn = (known: 'taken' | 'clean') => {
    place.known = known;
    place.knownTurn = game.turn;
    for (const alarm of game.alarms) if (alarm.place === id) alarm.open = false;
  };

  if (move === 'check') {
    learn(wasTaken ? 'taken' : 'clean');
    game.message = wasTaken
      ? { tone: 'bad', text: `Jest włamywacz ${at}!` }
      : { tone: 'good', text: `${name}: czysto. ${hadAlarm ? 'Alarm był fałszywy albo włamanie się nie udało.' : 'Nikogo tu nie ma.'}` };
  } else if (move === 'cut') {
    place.cut = true;
    game.message = { tone: 'plain', text: `${name}: odcięte. Nikt stąd nie przejdzie dalej, ale firma traci ${cost} tys. zł za każdą turę.` };
  } else if (move === 'connect') {
    place.cut = false;
    game.message = { tone: 'plain', text: `${name}: znowu działa.` };
  } else {
    place.taken = false;
    place.cut = false;
    learn('clean');
    game.loss += repairCost;
    game.message = wasTaken
      ? { tone: 'good', text: `${name}: naprawione. Włamywacz stracił to miejsce.` }
      : { tone: 'plain', text: `${name}: naprawione, ale nikogo tu nie było. Następnym razem najpierw sprawdź.` };
    checkLoss(game);
  }
  return game;
}

/** Nothing is waiting for the player. With a silent intruder that is never certain. */
function nothingToDo(game: Game): boolean {
  return (
    INTRUDERS[game.intruder].alarm === 1 &&
    !game.alarms.some((a) => a.open) &&
    PLACE_IDS.every((id) => !game.places[id].cut && game.places[id].known !== 'taken')
  );
}

/** Ends the turn, and skips turns in which the player has nothing to do. */
export function goOn(game: Game): Game {
  let next = endTurn(game);
  while (!next.outcome && nothingToDo(next)) next = endTurn(next);
  return next;
}

/** A player's move. The turn ends by itself when no moves or no tasks are left. */
export function act(game: Game, move: Move, place: PlaceId): { game: Game; result: Message | null } {
  const after = play(game, move, place);
  if (after === game) return { game, result: null };
  const over = after.outcome !== null || (after.moves > 0 && !nothingToDo(after));
  return { game: over ? after : goOn(after), result: after.message };
}

export function endTurn(before: Game): Game {
  if (before.outcome) return before;
  const game = structuredClone(before);
  for (const id of PLACE_IDS) if (game.places[id].cut) game.loss += PLACES[id].cost;
  game.message = null;
  if (checkLoss(game)) return game;
  if (game.turn === RULES.turns) {
    finish(game, 'won');
    return game;
  }
  game.turn += 1;
  game.moves = RULES.movesPerTurn;
  intruderTurn(game);
  return game;
}

function checkLoss(game: Game): boolean {
  if (game.loss < LEVELS[game.level].lossLimit) return false;
  finish(game, 'broke');
  return true;
}

function finish(game: Game, outcome: 'won' | 'stolen' | 'broke'): void {
  game.outcome = outcome;
  addFrame(game);
}

function addFrame(game: Game): void {
  const which = (test: (p: PlaceState) => boolean) => PLACE_IDS.filter((id) => test(game.places[id]));
  game.frames = game.frames.filter((f) => f.turn !== game.turn);
  game.frames.push({ turn: game.turn, taken: which((p) => p.taken), cut: which((p) => p.cut), stolen: game.stolen });
}

const paceOf = (game: Game) => phaseAt(game.turn).pace * LEVELS[game.level].pace;

/** The intruder makes one move, or sometimes two. Then false alarms may come. */
function intruderTurn(game: Game): void {
  // One generator per turn keeps the game repeatable without storing a generator.
  const rng = new Rng(`${game.seed}/${game.turn}`);
  const who = INTRUDERS[game.intruder];
  const pace = paceOf(game);
  const lessonTurn = game.lesson && game.turn <= 3;

  intruderMove(game, rng);
  if (!lessonTurn && !game.outcome && rng.chance((who.second + LEVELS[game.level].second) * phaseAt(game.turn).pace)) intruderMove(game, rng);

  // 1.5 means one false alarm for sure and a second one half of the time.
  const expected = lessonTurn ? 0 : who.falseAlarm * pace;
  const count = Math.floor(expected) + (rng.chance(expected % 1) ? 1 : 0);
  for (let i = 0; i < count; i++) {
    const quiet = PLACE_IDS.filter((id) => !game.places[id].cut && !game.alarms.some((a) => a.place === id && a.turn === game.turn));
    if (quiet.length > 0) addAlarm(game, rng.pick(quiet), false);
  }
  if (game.lesson && game.turn === 3 && !game.alarms.some((a) => a.place === 'ania' && a.turn === 3)) addAlarm(game, 'ania', false);
  if (!game.outcome) addFrame(game);
}

function intruderMove(game: Game, rng: Rng): void {
  const who = INTRUDERS[game.intruder];
  const pace = paceOf(game);
  const inside = (id: PlaceId) => game.places[id].taken && !game.places[id].cut;
  const free = (id: PlaceId) => !game.places[id].taken && !game.places[id].cut;
  const held = ENTRIES.filter(inside);
  const freeEntries = ENTRIES.filter(free);

  const attack = (place: PlaceId, from: PlaceId | 'internet', chance: number, forced?: { ok: boolean }) => {
    const ok = forced ? forced.ok : rng.chance(Math.min(chance * pace, 0.95));
    const alarm = forced ? true : rng.chance(who.alarm);
    if (ok) game.places[place].taken = true;
    game.steps.push({ turn: game.turn, who: 'intruder', move: 'enter', place, from, ok, alarm });
    if (alarm) addAlarm(game, place, true);
  };

  if (game.lesson && game.turn === 1) attack('marek', 'internet', 1, { ok: true });
  else if (game.lesson && game.turn === 2 && inside('marek')) attack('files', 'marek', 0, { ok: false });
  else if (game.lesson && game.turn === 2) attack('www', 'internet', 0, { ok: false });
  else if (inside('db')) steal(game, rng.chance(who.steal));
  else if (inside('files') && free('db')) attack('db', 'files', who.db);
  else if (held.length > 0 && free('files') && (freeEntries.length === 0 || rng.chance(0.75))) {
    attack('files', rng.pick(held), who.files + RULES.crowdBonus * (held.length - 1));
  } else if (freeEntries.length > 0) attack(rng.pick(freeEntries), 'internet', who.enter);
}

function steal(game: Game, ok: boolean): void {
  game.steps.push({ turn: game.turn, who: 'intruder', move: 'steal', place: 'db', from: 'db', ok, alarm: true });
  if (!ok) {
    addAlarm(game, 'db', true);
    return;
  }
  game.stolen += 1;
  // Stolen data is visible to everyone, so the player now knows where the intruder is.
  game.places.db.known = 'taken';
  game.places.db.knownTurn = game.turn;
  game.message = { tone: 'bad', text: `Włamywacz ukradł część danych! Ma już ${game.stolen} z ${LEVELS[game.level].dataParts}. Odetnij albo napraw bazę.` };
  if (game.stolen >= LEVELS[game.level].dataParts) finish(game, 'stolen');
}

function addAlarm(game: Game, place: PlaceId, real: boolean): void {
  for (const alarm of game.alarms) if (alarm.place === place) alarm.open = false;
  game.alarms.push({ id: game.alarms.length, turn: game.turn, place, real, open: true });
}

export function alarmText(place: PlaceId): string {
  const { name, innocent } = PLACES[place];
  if (place === 'files') return `Ktoś z wnętrza firmy próbuje wejść na serwer plików. ${innocent}`;
  if (place === 'db') return `Ktoś z serwera plików próbuje wejść do bazy danych. ${innocent}`;
  return `${name}: podejrzane logowanie. ${innocent}`;
}
