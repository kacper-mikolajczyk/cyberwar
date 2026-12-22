export type Level = 1 | 2 | 3;

export interface LevelRules {
  name: string;
  about: string;
  /** Multiplies the chances of break-ins and false alarms. */
  pace: number;
  /** Added to the intruder's chance of a second move in a turn. */
  second: number;
  /** Stolen parts that lose the game. */
  dataParts: number;
  /** Company loss (thousand zł) that loses the game. */
  lossLimit: number;
}

export const LEVELS: Record<Level, LevelRules> = {
  1: { name: 'Normalny', about: 'Przegrywasz po 3 częściach danych albo 20 tys. zł strat.', pace: 1, second: 0, dataParts: 3, lossLimit: 20 },
  2: { name: 'Trudny', about: 'Włamywaczowi częściej się udaje, a firma wytrzyma tylko 18 tys. zł strat.', pace: 1.05, second: 0.05, dataParts: 3, lossLimit: 18 },
  3: { name: 'Koszmar', about: 'Jak na trudnym, ale przegrywasz już po 2 częściach danych. Większość partii przegrasz.', pace: 1.05, second: 0.05, dataParts: 2, lossLimit: 18 },
};

export const LEVEL_IDS: Level[] = [1, 2, 3];
