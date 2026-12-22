export type IntruderId = 'rookie' | 'trickster' | 'rusher' | 'ghost';

export interface Intruder {
  id: IntruderId;
  name: string;
  /** Told to the player before the game. */
  about: string;
  advice: string;
  /** Chance to enter a place from the internet, the file server, the database. */
  enter: number;
  files: number;
  db: number;
  steal: number;
  /** Chance that a try to break in raises an alarm. Below 1 means some are silent. */
  alarm: number;
  falseAlarm: number;
  /** Chance of a second move in the same turn. */
  second: number;
}

export const INTRUDERS: Record<IntruderId, Intruder> = {
  rookie: {
    id: 'rookie', name: 'Nowicjusz',
    about: 'Zwykły włamywacz. Każda jego próba daje alarm.',
    advice: 'Sprawdzaj alarmy po kolei, zaczynając od najstarszego.',
    enter: 0.9, files: 0.75, db: 0.7, steal: 0.8, alarm: 1, falseAlarm: 0.75, second: 0,
  },
  trickster: {
    id: 'trickster', name: 'Oszust',
    about: 'Zasypuje Cię fałszywymi alarmami, żebyś nie zdążył sprawdzić prawdziwych.',
    advice: 'Nie sprawdzisz wszystkiego. Wybieraj miejsca, z których najbliżej do danych.',
    enter: 0.9, files: 0.75, db: 0.75, steal: 0.8, alarm: 1, falseAlarm: 1.7, second: 0,
  },
  rusher: {
    id: 'rusher', name: 'Raptus',
    about: 'Czasem robi dwa ruchy w jednej turze. Za to fałszywych alarmów jest mało.',
    advice: 'Prawie każdy alarm jest prawdziwy. Gdy nie nadążasz, odetnij serwer plików na jedną turę.',
    enter: 0.7, files: 0.55, db: 0.55, steal: 0.7, alarm: 1, falseAlarm: 0.15, second: 0.35,
  },
  ghost: {
    id: 'ghost', name: 'Duch',
    about: 'Część jego włamań nie daje żadnego alarmu. Cisza nie znaczy, że go nie ma.',
    advice: 'Gdy zostaje Ci ruch, sprawdź miejsce, w którym dawno nie byłeś.',
    enter: 0.85, files: 0.7, db: 0.7, steal: 0.85, alarm: 0.55, falseAlarm: 0.45, second: 0,
  },
};

export const INTRUDER_IDS = Object.keys(INTRUDERS) as IntruderId[];

export interface Phase {
  from: number;
  name: string;
  /** Multiplies the chances of break-ins and false alarms. */
  pace: number;
  /** Shown when the phase starts. */
  text: string | null;
}

export const PHASES: [Phase, ...Phase[]] = [
  { from: 1, name: 'spokojny początek', pace: 0.75, text: null },
  { from: 8, name: 'szybciej', pace: 1, text: 'Włamywacz się rozkręca. Od teraz częściej mu się udaje.' },
  { from: 15, name: 'końcówka', pace: 1.25, text: 'Końcówka! Włamywacz atakuje z całych sił. Wytrzymaj do tury 20.' },
];

export function phaseAt(turn: number): Phase {
  return PHASES.findLast((p) => p.from <= turn) ?? PHASES[0];
}
