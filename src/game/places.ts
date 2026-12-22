export type PlaceId = 'www' | 'ania' | 'marek' | 'zofia' | 'files' | 'db';

export interface Place {
  id: PlaceId;
  name: string;
  /** "na komputerze Marka" */
  at: string;
  /** "wszedł na komputer Marka" */
  into: string;
  /** "z komputera Marka" */
  outOf: string;
  /** Company loss (thousand zł) for each turn this place does not work. */
  cost: number;
  /** One-time loss for a repair. */
  repairCost: number;
  /** An innocent reason for an alarm here. */
  innocent: string;
}

export const PLACES: Record<PlaceId, Place> = {
  www: { id: 'www', name: 'Strona WWW', at: 'na stronie WWW', into: 'na stronę WWW', outOf: 'ze strony WWW', cost: 1, repairCost: 0, innocent: 'Może to zwykły robot z internetu.' },
  ania: { id: 'ania', name: 'Komputer Ani', at: 'na komputerze Ani', into: 'na komputer Ani', outOf: 'z komputera Ani', cost: 1, repairCost: 0, innocent: 'Może Ania pomyliła hasło.' },
  marek: { id: 'marek', name: 'Komputer Marka', at: 'na komputerze Marka', into: 'na komputer Marka', outOf: 'z komputera Marka', cost: 1, repairCost: 0, innocent: 'Może Marek pomylił hasło.' },
  zofia: { id: 'zofia', name: 'Komputer Zofii', at: 'na komputerze Zofii', into: 'na komputer Zofii', outOf: 'z komputera Zofii', cost: 1, repairCost: 0, innocent: 'Może Zofia pomyliła hasło.' },
  files: { id: 'files', name: 'Serwer plików', at: 'na serwerze plików', into: 'na serwer plików', outOf: 'z serwera plików', cost: 2, repairCost: 2, innocent: 'Może ktoś po prostu pracuje.' },
  db: { id: 'db', name: 'Baza danych', at: 'w bazie danych', into: 'do bazy danych', outOf: 'z bazy danych', cost: 3, repairCost: 3, innocent: 'Może to zwykły raport.' },
};

export const PLACE_IDS = Object.keys(PLACES) as PlaceId[];
/** Places the intruder can enter straight from the internet. */
export const ENTRIES: PlaceId[] = ['www', 'ania', 'marek', 'zofia'];
