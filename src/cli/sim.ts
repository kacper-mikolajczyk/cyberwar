import { parseArgs } from 'node:util';
import { DEFAULT_CONFIG, runGame, score, type EndReason, type GameConfig, REASON_TEXT } from '../engine';

const HELP = `Użycie: npm run sim -- [opcje]
  --seed <tekst>        ziarno losowości (domyślnie 42)
  --runs <liczba>       wiele gier naraz i odsetek wygranych
  --no-segmentation     wyłącza segmentację sieci
  --cautious            ostrożny Red zamiast agresywnego
  --soc                 dziennik tylko z tym, co widzi Blue
  --why                 pokazuje, z czego wynika każda liczba`;

const { values } = parseArgs({
  options: {
    seed: { type: 'string', default: '42' },
    runs: { type: 'string' },
    'no-segmentation': { type: 'boolean', default: false },
    cautious: { type: 'boolean', default: false },
    soc: { type: 'boolean', default: false },
    why: { type: 'boolean', default: false },
    help: { type: 'boolean', default: false },
  },
});

const config: GameConfig = {
  ...DEFAULT_CONFIG,
  segmentation: !values['no-segmentation'],
  red: { ...DEFAULT_CONFIG.red, profile: values.cautious ? 'cautious' : 'aggressive' },
};

const SIDE = { red: 'RED ', blue: 'BLUE', monitoring: 'MON ', system: 'SYS ' } as const;

if (values.help) console.log(HELP);
else if (values.runs !== undefined) runMany(Number(values.runs));
else runOne(values.seed);

function runOne(seed: string): void {
  const world = runGame(seed, config);
  console.log(`CYBERWAR  ziarno: ${seed}  segmentacja: ${config.segmentation ? 'tak' : 'nie'}  Red: ${values.cautious ? 'ostrożny' : 'agresywny'}\n`);
  for (const entry of world.log) {
    if (values.soc && !entry.visibleToBlue) continue;
    console.log(`${String(entry.turn).padStart(3)}  ${SIDE[entry.side]}  ${entry.text}`);
  }
  console.log('\nWYNIK');
  for (const metric of score(world)) {
    console.log(`  ${metric.label.padEnd(29)}${metric.value === null ? 'brak' : `${metric.value} ${metric.unit}`}`);
    if (values.why) for (const reason of metric.why) console.log(`      ${reason}`);
  }
}

function runMany(runs: number): void {
  if (!Number.isInteger(runs) || runs < 1) {
    console.error('--runs musi być liczbą całkowitą większą od zera');
    process.exitCode = 1;
    return;
  }
  const reasons = new Map<EndReason, number>();
  let blueWins = 0;
  let turns = 0;
  for (let seed = 1; seed <= runs; seed++) {
    const { outcome } = runGame(seed, config);
    if (!outcome) continue;
    if (outcome.winner === 'blue') blueWins += 1;
    turns += outcome.turn;
    reasons.set(outcome.reason, (reasons.get(outcome.reason) ?? 0) + 1);
  }
  const percent = (n: number) => `${((100 * n) / runs).toFixed(1)}%`;
  console.log(`Gry: ${runs}  Blue: ${percent(blueWins)}  Red: ${percent(runs - blueWins)}  średnia długość: ${(turns / runs).toFixed(1)} tur`);
  for (const [reason, count] of [...reasons].sort((a, b) => b[1] - a[1])) console.log(`  ${percent(count).padStart(6)}  ${REASON_TEXT[reason]}`);
}
