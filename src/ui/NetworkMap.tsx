import { ZONE_NAMES, type World, type Zone } from '../engine';
import { INTERNET_AT, MAP, NODE_HALF, ZONES, corridors, currentMoves, edgeLine, mapNodes, nodeAt, openInside, type MapNode, type ShownState, type ViewMode } from './mapModel';
import { NodeIcon } from './NodeIcon';

export const STATE_TEXT: Record<ShownState, string> = {
  clean: 'czysty',
  user: 'dostęp użytkownika',
  admin: 'dostęp administratora',
  isolated: 'odizolowany',
  restoring: 'przywracanie',
  unknown: 'brak danych o przejęciu',
  confirmed: 'potwierdzone przejęcie',
};

const CAPTION: Partial<Record<ShownState, string>> = {
  user: 'użytkownik',
  admin: 'administrator',
  isolated: 'odizolowany',
  confirmed: 'przejęty',
};

interface Props {
  world: World;
  mode: ViewMode;
  selected: string | null;
  onSelect: (id: string) => void;
}

export function NetworkMap({ world, mode, selected, onSelect }: Props) {
  const { segmentation } = world.config;
  return (
    <svg className="map" viewBox={`0 0 ${MAP.width} ${MAP.height}`} role="group" aria-label="Mapa sieci firmy">
      <defs>
        <marker id="arrow" viewBox="0 0 8 8" refX="7" refY="4" markerWidth="8" markerHeight="8" markerUnits="userSpaceOnUse" orient="auto-start-reverse">
          <path className="arrow" d="M0 0L8 4L0 8Z" />
        </marker>
        <marker id="attack" viewBox="0 0 8 8" refX="7" refY="4" markerWidth="12" markerHeight="12" markerUnits="userSpaceOnUse" orient="auto">
          <path className="attack-arrow" d="M0 0L8 4L0 8Z" />
        </marker>
      </defs>

      {(Object.keys(ZONES) as Zone[]).map((zone) => {
        const box = ZONES[zone];
        return (
          <g key={zone}>
            <rect className="zone" x={box.x} y={box.y} width={box.w} height={box.h} />
            <text className="zone-name" x={box.x + 14} y={box.y + 24}>
              {ZONE_NAMES[zone]}
            </text>
            {openInside(zone, segmentation) && (
              <text className="zone-note" x={box.x + box.w - 14} y={box.y + 24} textAnchor="end">
                węzły widzą się nawzajem
              </text>
            )}
          </g>
        );
      })}

      {corridors(segmentation).map(({ a, b, bothWays }) => {
        const [from, to] = edgeLine(a, b);
        return (
          <line
            key={`${a}-${b}`}
            className="corridor"
            x1={from.x}
            y1={from.y}
            x2={to.x}
            y2={to.y}
            markerEnd="url(#arrow)"
            markerStart={bothWays ? 'url(#arrow)' : undefined}
          />
        );
      })}

      <g transform={`translate(${INTERNET_AT.x} ${INTERNET_AT.y})`}>
        <circle className="internet" r={NODE_HALF + 3} />
        <NodeIcon type="web" />
        <text className="node-name" y={NODE_HALF + 24}>
          Internet
        </text>
        {mode === 'full' && (
          <text className="node-caption is-red" y={NODE_HALF + 41}>
            start Red
          </text>
        )}
      </g>

      {mapNodes(world, mode).map((node) => (
        <Node key={node.id} node={node} selected={selected === node.id} onSelect={onSelect} />
      ))}

      {currentMoves(world, mode).map((move) => {
        const [from, to] = edgeLine(move.from, move.to);
        return (
          <line
            key={`${move.from}-${move.to}`}
            className={`move ${move.ok ? 'is-ok' : 'is-failed'}`}
            x1={from.x}
            y1={from.y}
            x2={to.x}
            y2={to.y}
            markerEnd="url(#attack)"
          />
        );
      })}
    </svg>
  );
}

function Node({ node, selected, onSelect }: { node: MapNode; selected: boolean; onSelect: (id: string) => void }) {
  const at = nodeAt(node.id);
  const alerts = node.openAlerts > 0 ? `, otwarte alerty: ${node.openAlerts}` : '';
  const caption = node.state === 'restoring' ? `przywracanie: ${node.restoreLeft}` : CAPTION[node.state];
  return (
    <g
      className={`node state-${node.state}${selected ? ' is-selected' : ''}`}
      transform={`translate(${at.x} ${at.y})`}
      role="button"
      tabIndex={0}
      aria-pressed={selected}
      aria-label={`${node.name}: ${STATE_TEXT[node.state]}${node.compromised ? ', przejęty' : ''}${alerts}`}
      onClick={() => onSelect(node.id)}
      onKeyDown={(event) => {
        if (event.key !== 'Enter' && event.key !== ' ') return;
        event.preventDefault();
        onSelect(node.id);
      }}
    >
      <rect className="hit" x={-55} y={-38} width={110} height={98} />
      {selected && <rect className="selection" x={-NODE_HALF - 7} y={-NODE_HALF - 7} width={NODE_HALF * 2 + 14} height={NODE_HALF * 2 + 14} />}
      <Body state={node.state} />
      <NodeIcon type={node.type} />
      <Badge state={node.state} compromised={node.compromised} />
      {node.openAlerts > 0 && (
        <g transform={`translate(${-NODE_HALF} ${-NODE_HALF})`}>
          <path className="alert-mark" d="M0-12L13 10H-13Z" />
          <text className="alert-count" y={7}>
            {node.openAlerts}
          </text>
        </g>
      )}
      <text className="node-name" y={NODE_HALF + 20}>
        {node.name}
      </text>
      {caption && (
        <text className="node-caption" y={NODE_HALF + 36}>
          {caption}
        </text>
      )}
    </g>
  );
}

/** Each state has its own outline, so colour is never the only sign. */
function Body({ state }: { state: ShownState }) {
  const h = NODE_HALF;
  if (state === 'user') return <path className="body" d={`M${-h + 11} ${-h}H${h - 11}L${h} ${-h + 11}V${h - 11}L${h - 11} ${h}H${-h + 11}L${-h} ${h - 11}V${-h + 11}Z`} />;
  if (state === 'admin' || state === 'confirmed') return <path className="body" d={`M0 ${-h - 9}L${h + 9} 0L0 ${h + 9}L${-h - 9} 0Z`} />;
  return <rect className="body" x={-h} y={-h} width={h * 2} height={h * 2} />;
}

function Badge({ state, compromised }: { state: ShownState; compromised: boolean }) {
  const mark: Partial<Record<ShownState, string>> = { user: 'U', admin: 'A', confirmed: '!' };
  const letter = compromised ? '!' : mark[state];
  return (
    <>
      {letter && (
        <g className="badge" transform={`translate(${NODE_HALF} ${-NODE_HALF})`}>
          <circle r={10} />
          <text y={4.5}>{letter}</text>
        </g>
      )}
      {state === 'isolated' && <path className="cut" d={`M${-NODE_HALF - 6} ${NODE_HALF + 6}L${NODE_HALF + 6} ${-NODE_HALF - 6}`} />}
    </>
  );
}

