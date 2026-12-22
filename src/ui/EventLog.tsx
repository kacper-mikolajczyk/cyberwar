import type { LogEntry, World } from '../engine';
import type { ViewMode } from './mapModel';

const SIDE: Record<LogEntry['side'], string> = { red: 'RED', blue: 'BLUE', monitoring: 'ALERT', system: 'SIEĆ' };

interface Props {
  world: World;
  mode: ViewMode;
  selected: string | null;
  onClear: () => void;
}

export function EventLog({ world, mode, selected, onClear }: Props) {
  const entries = world.log.filter((e) => (mode === 'full' || e.visibleToBlue) && (selected === null || e.nodeId === selected));
  const turns = new Map<number, LogEntry[]>();
  for (const entry of entries) turns.set(entry.turn, [...(turns.get(entry.turn) ?? []), entry]);
  const name = selected ? world.nodes.get(selected)?.name : null;

  return (
    <section className="log" aria-label="Dziennik zdarzeń">
      <header>
        <h2>{name ? `Dziennik: ${name}` : 'Dziennik zdarzeń'}</h2>
        {name && (
          <button type="button" className="quiet" onClick={onClear}>
            Pokaż wszystko
          </button>
        )}
      </header>
      <div className="log-scroll" tabIndex={0}>
        {entries.length === 0 && (
          <p className="empty">{world.turn === 0 ? 'Naciśnij Start albo Krok, żeby zacząć.' : 'Nic tu jeszcze nie zapisano.'}</p>
        )}
        {[...turns].reverse().map(([turn, items]) => (
          <div className={`turn${turn === world.turn ? ' is-now' : ''}`} key={turn}>
            <span className="turn-number">{turn}</span>
            <ul>
              {items.map((entry) => (
                <li key={entry.id} className={`side-${entry.side}`}>
                  <span className="side">{SIDE[entry.side]}</span>
                  <span>{entry.text.replace(/^Alert: /, '')}</span>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>
    </section>
  );
}
