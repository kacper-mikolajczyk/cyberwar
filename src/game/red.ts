import { Rng } from '../engine/rng';
import { ENTRIES, PLACES, PLACE_IDS, type PlaceId } from './places';

export type DefenderId = 'trainee' | 'admin' | 'expert';

export interface Defender {
  id: DefenderId;
  name: string;
  about: string;
  advice: string;
  /** Checks and repairs in one turn. */
  moves: number;
  /** Which alarm goes first: the oldest one, or the one closest to the data. */
  order: 'oldest' | 'closest';
  /** Chance to use a spare move on a quiet place. */
  patrol: number;
}

export const DEFENDERS: Record<DefenderId, Defender> = {
  trainee: {
    id: 'trainee', name: 'Stażysta',
    about: 'Robi jeden ruch na turę i sprawdza alarmy po kolei.',
    advice: 'Jest wolny, więc idź prosto do bazy. Zanim Cię znajdzie i wyrzuci, miną dwie tury.',
    moves: 1, order: 'oldest', patrol: 0.3,
  },
  admin: {
    id: 'admin', name: 'Administrator',
    about: 'Robi dwa ruchy na turę. Znajdzie Cię i od razu wyrzuci.',
    advice: 'Sprawdza alarmy od najstarszego. Najpierw zrób zmyłkę, a drugim ruchem wejdź głośno. Zabraknie mu ruchu, żeby Cię od razu wyrzucić.',
    moves: 2, order: 'oldest', patrol: 0.5,
  },
  expert: {
    id: 'expert', name: 'Ekspert',
    about: 'Najpierw sprawdza alarmy najbliżej danych i sam zagląda w ciche miejsca.',
    advice: 'Rób zmyłkę bliżej danych niż miejsce, do którego wchodzisz. Idziesz na serwer plików? Zmyłka w bazie.',
    moves: 2, order: 'closest', patrol: 0.9,
  },
};
export const DEFENDER_IDS = Object.keys(DEFENDERS) as DefenderId[];

export const RED_RULES = {
  turns: 15,
  movesPerTurn: 2,
  dataParts: 4,
  /** Chance to get in, and chance that the try raises an alarm. */
  loud: { entry: 0.85, files: 0.7, db: 0.7, alarm: 1 },
  quiet: { entry: 0.5, files: 0.4, db: 0.4, alarm: 0.25 },
  /** Every repair makes the place this much harder to enter again. */
  harder: 0.25,
  minChance: 0.05,
};

export type RedMove = 'loud' | 'quiet' | 'decoy' | 'steal';

export interface RedEvent {
  turn: number;
  who: 'you' | 'defender';
  tone: 'good' | 'bad' | 'plain';
  text: string;
}

export interface RedGame {
  seed: string;
  defender: DefenderId;
  turn: number;
  moves: number;
  stolen: number;
  taken: PlaceId[];
  /** Places on the defender's list, oldest first. */
  alarms: PlaceId[];
  /** Places where the defender has found you but has not repaired yet. */
  found: PlaceId[];
  events: RedEvent[];
  /** How many times each place was repaired. */
  repaired: Partial<Record<PlaceId, number>>;
  kicked: number;
  decoys: number;
  rolls: number;
  outcome: 'won' | 'lost' | null;
}

export function newRedGame(seed: string, defender: DefenderId): RedGame {
  return {
    seed, defender, turn: 1, moves: RED_RULES.movesPerTurn, stolen: 0, taken: [], alarms: [], found: [],
    events: [], repaired: {}, kicked: 0, decoys: 0, rolls: 0, outcome: null,
  };
}

const kindOf = (id: PlaceId) => (id === 'files' || id === 'db' ? id : 'entry');
export function chanceOf(game: RedGame, move: 'loud' | 'quiet', id: PlaceId): number {
  const chance = RED_RULES[move][kindOf(id)] - RED_RULES.harder * (game.repaired[id] ?? 0);
  return Math.max(RED_RULES.minChance, Math.round(chance * 100) / 100);
}

export function redMoveProblem(game: RedGame, move: RedMove, id: PlaceId): string | null {
  if (game.outcome) return 'Gra jest skończona';
  if (game.moves < 1) return 'Nie masz już ruchów';
  const inside = game.taken.includes(id);
  if (move === 'decoy') return game.alarms.includes(id) ? 'Tu już jest alarm' : null;
  if (move === 'steal') return id !== 'db' ? 'Dane są tylko w bazie' : inside ? null : 'Najpierw wejdź do bazy';
  if (inside) return 'Już tu jesteś';
  if (id === 'files' && !ENTRIES.some((e) => game.taken.includes(e))) return 'Najpierw zajmij stronę WWW albo komputer';
  if (id === 'db' && !game.taken.includes('files')) return 'Najpierw zajmij serwer plików';
  return null;
}

function roll(game: RedGame): Rng {
  game.rolls += 1;
  return new Rng(`${game.seed}/red/${game.rolls}`);
}

function ring(game: RedGame, id: PlaceId): void {
  if (!game.alarms.includes(id)) game.alarms.push(id);
}

/** Your move. After the last one the defender answers and a new turn starts. */
export function redPlay(before: RedGame, move: RedMove, id: PlaceId): RedGame {
  if (redMoveProblem(before, move, id)) return before;
  const game = structuredClone(before);
  const rng = roll(game);
  const { name, into } = PLACES[id];
  const tell = (tone: RedEvent['tone'], text: string) => game.events.push({ turn: game.turn, who: 'you', tone, text });
  game.moves -= 1;

  if (move === 'decoy') {
    game.decoys += 1;
    ring(game, id);
    tell('plain', `${name}: zmyłka. Obrońca ma tam alarm.`);
  } else if (move === 'steal') {
    game.stolen += 1;
    ring(game, 'db');
    tell('good', `Masz ${game.stolen} z ${RED_RULES.dataParts} części danych. W bazie włączył się alarm.`);
    if (game.stolen >= RED_RULES.dataParts) {
      game.outcome = 'won';
      return game;
    }
  } else {
    const ok = rng.chance(chanceOf(game, move, id));
    const alarm = rng.chance(RED_RULES[move].alarm);
    if (ok) game.taken.push(id);
    if (alarm) ring(game, id);
    tell(ok ? 'good' : 'bad', `${ok ? `Jesteś ${PLACES[id].at}` : `Nie udało się wejść ${into}`}. ${alarm ? 'Włączył się alarm.' : 'Nikt nic nie zauważył.'}`);
  }
  return game.moves === 0 ? defenderTurn(game) : game;
}

export function redSkip(before: RedGame): RedGame {
  return before.outcome ? before : defenderTurn(structuredClone(before));
}

/** What the defender knows. It never sees which places are really taken. */
export type DefenderView = Pick<RedGame, 'alarms' | 'found' | 'defender'>;

export function planDefender(view: DefenderView, rng: Rng): { move: 'check' | 'repair'; place: PlaceId } | null {
  const who = DEFENDERS[view.defender];
  const closest = (list: PlaceId[]) => (list.includes('db') ? 'db' : list.includes('files') ? 'files' : list[0]);
  const known = closest(view.found);
  if (known) return { move: 'repair', place: known };
  const next = who.order === 'closest' ? closest(view.alarms) : view.alarms[0];
  if (next) return { move: 'check', place: next };
  if (!rng.chance(who.patrol)) return null;
  return { move: 'check', place: rng.pick(who.order === 'closest' ? (['db', 'files', 'files'] as PlaceId[]) : PLACE_IDS) };
}

function defenderTurn(game: RedGame): RedGame {
  const rng = roll(game);
  const tell = (tone: RedEvent['tone'], text: string) => game.events.push({ turn: game.turn, who: 'defender', tone, text });
  let idle = true;
  for (let i = 0; i < DEFENDERS[game.defender].moves; i++) {
    const plan = planDefender(game, rng);
    if (!plan) continue;
    idle = false;
    const { place } = plan;
    const { name, at, outOf } = PLACES[place];
    if (plan.move === 'repair') {
      game.found = game.found.filter((p) => p !== place);
      game.taken = game.taken.filter((p) => p !== place);
      game.kicked += 1;
      game.repaired[place] = (game.repaired[place] ?? 0) + 1;
      tell('bad', `Obrońca wyrzucił Cię ${outOf} i lepiej zabezpieczył to miejsce.`);
      continue;
    }
    game.alarms = game.alarms.filter((p) => p !== place);
    if (game.taken.includes(place)) {
      game.found.push(place);
      tell('bad', `Obrońca znalazł Cię ${at}!`);
    } else tell('plain', `Obrońca sprawdził: ${name}. Nikogo nie znalazł.`);
  }
  if (idle) tell('plain', 'Obrońca niczego nie zauważył.');
  if (game.turn === RED_RULES.turns) {
    game.outcome = 'lost';
    return game;
  }
  game.turn += 1;
  game.moves = RED_RULES.movesPerTurn;
  return game;
}

export function redLesson(game: RedGame): string[] {
  const { name } = DEFENDERS[game.defender];
  if (game.outcome === 'won') {
    return [
      `Masz wszystkie dane w turze ${game.turn}. ${name} wyrzucił Cię po drodze ${game.kicked} ${game.kicked === 1 ? 'raz' : 'razy'}.`,
      game.decoys > 0 ? `Liczba Twoich zmyłek: ${game.decoys}. Tak samo działa Oszust, gdy grasz jako obrońca.` : 'Wygrałeś bez ani jednej zmyłki. Na lepszego obrońcę to może nie wystarczyć.',
    ];
  }
  return [
    `Skończył się czas. Masz ${game.stolen} z ${RED_RULES.dataParts} części danych, a ${name} wyrzucił Cię ${game.kicked} ${game.kicked === 1 ? 'raz' : 'razy'}.`,
    game.decoys < 3 ? `Spróbuj inaczej. ${DEFENDERS[game.defender].advice}` : 'Nie wracaj ciągle w to samo miejsce. Po każdej naprawie trudniej tam wejść, a drogi od internetu masz cztery.',
  ];
}
