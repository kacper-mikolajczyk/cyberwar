import type { NodeType } from '../engine';
import { ENTRIES, PLACES, PLACE_IDS, type PlaceId } from '../game/places';
import { NodeIcon } from '../ui/NodeIcon';

export interface Shown {
  look: 'plain' | 'clean' | 'taken' | 'cut';
  /** Taken and cut off at the same time. */
  taken?: boolean;
  note?: string;
  alarm?: boolean;
}

interface Props {
  places: Record<PlaceId, Shown>;
  selected?: PlaceId | null;
  hinted?: PlaceId | null;
  arrows?: { from: PlaceId | 'internet'; to: PlaceId; ok: boolean }[];
  onSelect?: (id: PlaceId) => void;
}

const AT: Record<PlaceId | 'internet', { x: number; y: number }> = {
  internet: { x: 85, y: 262 },
  www: { x: 325, y: 62 },
  ania: { x: 325, y: 192 },
  marek: { x: 325, y: 322 },
  zofia: { x: 325, y: 452 },
  files: { x: 590, y: 262 },
  db: { x: 815, y: 262 },
};
const ICON: Record<PlaceId, NodeType> = { www: 'web', ania: 'workstation', marek: 'workstation', zofia: 'workstation', files: 'files', db: 'database' };
const HALF = 32;

const ROADS: [PlaceId | 'internet', PlaceId][] = [
  ...ENTRIES.map((id): ['internet', PlaceId] => ['internet', id]),
  ...ENTRIES.map((id): [PlaceId, PlaceId] => [id, 'files']),
  ['files', 'db'],
];

function line(a: PlaceId | 'internet', b: PlaceId) {
  const from = AT[a];
  const to = AT[b];
  const length = Math.hypot(to.x - from.x, to.y - from.y);
  const ux = (to.x - from.x) / length;
  const uy = (to.y - from.y) / length;
  const gap = HALF + 16;
  return { x1: from.x + ux * gap, y1: from.y + uy * gap, x2: to.x - ux * gap, y2: to.y - uy * gap };
}

export function OfficeMap({ places, selected, hinted, arrows = [], onSelect }: Props) {
  return (
    <svg className="office" viewBox="0 0 900 545" role="group" aria-label="Mapa firmy: droga od internetu do bazy danych">
      <defs>
        <marker id="g-road" viewBox="0 0 8 8" refX="7" refY="4" markerWidth="9" markerHeight="9" markerUnits="userSpaceOnUse" orient="auto">
          <path className="g-road-tip" d="M0 0L8 4L0 8Z" />
        </marker>
        <marker id="g-attack" viewBox="0 0 8 8" refX="7" refY="4" markerWidth="15" markerHeight="15" markerUnits="userSpaceOnUse" orient="auto">
          <path className="g-attack-tip" d="M0 0L8 4L0 8Z" />
        </marker>
      </defs>
      {ROADS.map(([a, b]) => {
        const blocked = places[b].look === 'cut' || (a !== 'internet' && places[a].look === 'cut');
        return <line key={`${a}-${b}`} className={`g-road${blocked ? ' is-blocked' : ''}`} {...line(a, b)} markerEnd={blocked ? undefined : 'url(#g-road)'} />;
      })}
      <g transform={`translate(${AT.internet.x} ${AT.internet.y})`}>
        <circle className="g-internet" r={HALF + 4} />
        <g transform="scale(1.35)">
          <NodeIcon type="web" />
        </g>
        <text className="g-name" y={HALF + 30}>
          Internet
        </text>
        <text className="g-note" y={HALF + 49}>
          stąd idzie atak
        </text>
      </g>
      {PLACE_IDS.map((id) => (
        <PlaceNode key={id} id={id} shown={places[id]} selected={selected === id} hinted={hinted === id} onSelect={onSelect} />
      ))}
      {arrows.map((a) => (
        <line key={`${a.from}-${a.to}-${a.ok}`} className={`g-attack${a.ok ? '' : ' is-failed'}`} {...line(a.from, a.to)} markerEnd="url(#g-attack)" />
      ))}
    </svg>
  );
}

function PlaceNode({ id, shown, selected, hinted, onSelect }: { id: PlaceId; shown: Shown; selected: boolean; hinted: boolean; onSelect?: (id: PlaceId) => void }) {
  const { x, y } = AT[id];
  const h = HALF;
  const label = `${PLACES[id].name}${shown.note ? `, ${shown.note}` : ''}${shown.alarm ? ', alarm' : ''}`;
  const events = onSelect
    ? {
        role: 'button',
        tabIndex: 0,
        'aria-pressed': selected,
        onClick: () => onSelect(id),
        onKeyDown: (event: React.KeyboardEvent) => {
          if (event.key !== 'Enter' && event.key !== ' ') return;
          event.preventDefault();
          onSelect(id);
        },
      }
    : { role: 'img' };
  const red = shown.look === 'taken' || shown.taken;
  return (
    <g className={`g-place look-${shown.look}${onSelect ? ' can-select' : ''}`} transform={`translate(${x} ${y})`} aria-label={label} {...events}>
      <rect className="g-hit" x={-72} y={-h - 14} width={144} height={h * 2 + 68} />
      {hinted && <rect className="g-hinted" x={-h - 8} y={-h - 8} width={h * 2 + 16} height={h * 2 + 16} />}
      {selected && !hinted && <rect className="g-selected" x={-h - 7} y={-h - 7} width={h * 2 + 14} height={h * 2 + 14} />}
      <rect className="g-body" x={-h} y={-h} width={h * 2} height={h * 2} />
      <g className="g-icon" transform="scale(1.35)">
        <NodeIcon type={ICON[id]} />
      </g>
      {shown.look === 'cut' && <path className="g-cut" d={`M${-h - 7} ${h + 7}L${h + 7} ${-h - 7}`} />}
      {shown.look === 'clean' && (
        <g transform={`translate(${h} ${-h})`}>
          <circle className="g-ok" r={12} />
          <path className="g-tick" d="M-5 0L-1 4L6-4" />
        </g>
      )}
      {red && (
        <g transform={`translate(${h} ${-h})`}>
          <circle className="g-bad" r={13} />
          <path className="g-mask" d="M-7-2H7V2C7 4 2 4 1 1H-1C-2 4-7 4-7 2Z" />
        </g>
      )}
      {shown.alarm && (
        <g transform={`translate(${-h} ${-h})`}>
          <path className="g-alarm" d="M0-16L17 13H-17Z" />
          <path className="g-alarm-mark" d="M0-6V4M0 8V9" />
        </g>
      )}
      <text className="g-name" y={h + 27}>
        {PLACES[id].name}
      </text>
      {shown.note && (
        <text className="g-note" y={h + 46}>
          {shown.note}
        </text>
      )}
    </g>
  );
}
