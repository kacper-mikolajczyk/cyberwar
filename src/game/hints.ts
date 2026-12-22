import { moveProblem, type Game, type Move } from './game';
import { INTRUDERS } from './intruders';
import { ENTRIES, PLACES, type PlaceId } from './places';

export interface Hint {
  text: string;
  /** null means "end the turn". */
  move: { move: Move; place: PlaceId } | null;
}

const IMPORTANT: PlaceId[] = ['db', 'files', 'www', 'ania', 'marek', 'zofia'];

/** Advice based only on what the player can see. */
export function hint(game: Game): Hint {
  const can = (move: Move, place: PlaceId) => moveProblem(game, move, place) === null;
  const known = IMPORTANT.filter((id) => game.places[id].known === 'taken');
  const name = (id: PlaceId) => PLACES[id].name;

  for (const id of known) {
    if (can('repair', id)) return { text: `${name(id)}: jest tam włamywacz. Użyj „Napraw”, żeby go wyrzucić.`, move: { move: 'repair', place: id } };
  }
  for (const id of IMPORTANT) {
    if (game.places[id].cut && game.places[id].known === 'clean' && can('connect', id)) {
      return { text: `${name(id)} jest czyste. Podłącz je, bo firma traci pieniądze.`, move: { move: 'connect', place: id } };
    }
  }
  const open = game.alarms.filter((a) => a.open);
  // The oldest alarm first: that is where the intruder has had the most time.
  for (const { place } of open) {
    if (can('check', place)) return { text: `Jest alarm: ${name(place)}. Może być fałszywy, więc najpierw sprawdź.`, move: { move: 'check', place } };
  }

  if (INTRUDERS[game.intruder].alarm === 1) {
    return { text: 'Wszystkie alarmy są sprawdzone. Możesz przejść do następnej tury.', move: null };
  }

  // Only against a silent intruder.
  // An alarm on an inner place means the intruder already sits one step before it.
  const alarmed = (id: PlaceId) => game.alarms.some((a) => a.place === id && game.turn - a.turn <= 2);
  const stale = (id: PlaceId) => (game.places[id].known === 'clean' ? game.places[id].knownTurn : 0);
  if (alarmed('db') && stale('files') < game.turn - 1 && can('check', 'files')) {
    return { text: 'Do bazy wchodzi się tylko z serwera plików. Sprawdź, czy ktoś tam nie siedzi.', move: { move: 'check', place: 'files' } };
  }
  const oldest = [...ENTRIES].sort((a, b) => stale(a) - stale(b))[0] as PlaceId;
  if (alarmed('files') && game.turn - stale(oldest) > 2 && can('check', oldest)) {
    return { text: `Ktoś atakuje serwer plików z wnętrza firmy. Poszukaj, skąd. Dawno nie sprawdzane: ${name(oldest)}.`, move: { move: 'check', place: oldest } };
  }
  const longest = [...IMPORTANT].sort((a, b) => stale(a) - stale(b))[0] as PlaceId;
  if (game.turn > 3 && game.turn - stale(longest) > 3 && can('check', longest)) {
    return { text: `Nie wszystkie włamania dają alarm. Zostały Ci ruchy, więc sprawdź: ${name(longest)}.`, move: { move: 'check', place: longest } };
  }
  return { text: 'Zrobiłeś, co trzeba. Możesz przejść do następnej tury.', move: null };
}
