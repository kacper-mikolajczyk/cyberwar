import { useState } from 'react';
import { DEFAULT_CONFIG, REASON_TEXT, score } from '../engine';
import { EventLog } from './EventLog';
import { NetworkMap } from './NetworkMap';
import type { ViewMode } from './mapModel';
import { useGame } from './useGame';

const SPEEDS = { slow: 2200, normal: 1000, fast: 250 };
type Speed = keyof typeof SPEEDS;

export function SimulationApp() {
  const [mode, setMode] = useState<ViewMode>('full');
  const [speed, setSpeed] = useState<Speed>('normal');
  const [seed, setSeed] = useState('42');
  const [segmentation, setSegmentation] = useState(DEFAULT_CONFIG.segmentation);
  const [selected, setSelected] = useState<string | null>(null);
  const { world, running, setRunning, step, restart } = useGame(DEFAULT_CONFIG, seed, SPEEDS[speed]);
  const { outcome, config } = world;

  const newGame = (nextSeed: string, nextSegmentation = segmentation) => {
    setSelected(null);
    restart({ ...DEFAULT_CONFIG, segmentation: nextSegmentation }, nextSeed);
  };
  const randomSeed = () => {
    const next = String(Math.floor(Math.random() * 100_000));
    setSeed(next);
    newGame(next);
  };

  return (
    <div className="app">
      <header className="bar">
        <h1>CYBERWAR</h1>
        <p className="turn-counter">
          Tura <strong>{world.turn}</strong> z {config.turnLimit}
        </p>
        <div className="controls">
          <button type="button" className="main" disabled={outcome !== null} onClick={() => setRunning(!running)}>
            {running ? 'Pauza' : 'Start'}
          </button>
          <button type="button" disabled={running || outcome !== null} onClick={step}>
            Krok
          </button>
          <label>
            Tempo
            <select value={speed} onChange={(e) => setSpeed(e.target.value as Speed)}>
              <option value="slow">wolne</option>
              <option value="normal">normalne</option>
              <option value="fast">szybkie</option>
            </select>
          </label>
        </div>
        <form
          className="controls"
          onSubmit={(e) => {
            e.preventDefault();
            newGame(seed);
          }}
        >
          <label>
            Ziarno
            <input value={seed} maxLength={12} required onChange={(e) => setSeed(e.target.value)} />
          </label>
          <button type="submit">Od nowa</button>
          <button type="button" onClick={randomSeed}>
            Losowe
          </button>
          <label className="check">
            <input
              type="checkbox"
              checked={segmentation}
              onChange={(e) => {
                setSegmentation(e.target.checked);
                newGame(seed, e.target.checked);
              }}
            />
            Segmentacja
          </label>
        </form>
        <fieldset className="switch">
          <legend>Widok</legend>
          {(['full', 'soc'] as const).map((value) => (
            <label key={value}>
              <input type="radio" name="mode" checked={mode === value} onChange={() => setMode(value)} />
              <span>{value === 'full' ? 'Pełny' : 'SOC'}</span>
            </label>
          ))}
        </fieldset>
      </header>

      <main className="field">
        <NetworkMap world={world} mode={mode} selected={selected} onSelect={(id) => setSelected(id === selected ? null : id)} />
        <p className="hint">
          {mode === 'full'
            ? 'Widok pełny: prawdziwy stan sieci. Czerwone linie to ruchy Red w tej turze.'
            : 'Widok SOC: tylko to, co wie Blue. Węzeł bez oznaczeń też może być przejęty.'}
        </p>
      </main>

      <aside className="side-panel">
        {outcome && (
          <section className={`result winner-${outcome.winner}`} role="status">
            <h2>
              {outcome.winner === 'red' ? 'Wygrywa Red' : 'Wygrywa Blue'}: {REASON_TEXT[outcome.reason]}
            </h2>
            <dl>
              {score(world).map((m) => (
                <div key={m.label}>
                  <dt>{m.label}</dt>
                  <dd>{m.value === null ? 'brak' : `${m.value} ${m.unit}`}</dd>
                </div>
              ))}
            </dl>
          </section>
        )}
        <EventLog world={world} mode={mode} selected={selected} onClear={() => setSelected(null)} />
      </aside>

      <footer className="status">
        <Meter label="Strata firmy" value={world.blue.businessLoss} max={config.blue.lossLimit} unit="pkt" />
        {mode === 'full' || outcome ? (
          <Meter label="Wyniesione dane" value={world.red.exfiltrated} max={config.red.dataGoal} unit="GB" danger />
        ) : (
          <p className="meter">
            <span>Wyniesione dane</span> Blue tego nie wie
          </p>
        )}
      </footer>
    </div>
  );
}

function Meter({ label, value, max, unit, danger = false }: { label: string; value: number; max: number; unit: string; danger?: boolean }) {
  return (
    <div className={`meter${danger ? ' is-red' : ''}`}>
      <span>{label}</span>
      <progress value={Math.min(value, max)} max={max} aria-label={label} />
      <span className="number">
        {value} z {max} {unit}
      </span>
    </div>
  );
}
