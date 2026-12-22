import type { World } from './world';

/** A number plus the log entries or parts that explain it. */
export interface Metric {
  label: string;
  value: number | null;
  unit: string;
  why: string[];
}

export function score(world: World): Metric[] {
  const { trace, blue, red, log, alerts } = world;
  const line = (id: number) => `tura ${log[id]?.turn}: ${log[id]?.text}`;
  const first = trace.firstCompromiseTurn;
  const { detection, response } = trace;
  const entry = [...trace.compromised.values()][0];
  const falseAlarms = alerts.filter((a) => !a.real);
  return [
    {
      label: 'Czas do pierwszego wykrycia',
      value: detection && first !== null ? detection.turn - first : null,
      unit: 'tur',
      why: [...(entry !== undefined ? [line(entry)] : []), ...(detection ? [line(detection.logId)] : [])],
    },
    {
      label: 'Czas reakcji',
      value: detection && response ? response.turn - detection.turn : null,
      unit: 'tur',
      why: detection && response ? [line(detection.logId), line(response.logId)] : [],
    },
    { label: 'Przejęte węzły', value: trace.compromised.size, unit: '', why: [...trace.compromised.values()].map(line) },
    { label: 'Wyniesione dane', value: red.exfiltrated, unit: 'GB', why: trace.exfiltration.map(line) },
    {
      label: 'Strata firmy',
      value: blue.businessLoss,
      unit: `pkt z ${world.config.blue.lossLimit}`,
      why: [...trace.downtime].map(([id, loss]) => `${world.nodes.get(id)?.name}: ${loss} pkt`),
    },
    {
      label: 'Fałszywe alarmy',
      value: falseAlarms.length,
      unit: `z ${alerts.length} alertów`,
      why: falseAlarms.map((a) => `tura ${a.turn}: ${world.nodes.get(a.nodeId)?.name}`),
    },
  ];
}
