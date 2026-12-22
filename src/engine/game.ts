import { applyBlueAction, advanceRestores, blueView, type BlueView } from './blue';
import { chooseBlueAction } from './blueAi';
import { DEFAULT_CONFIG, RED_ACTIONS, type GameConfig } from './config';
import { runMonitoring } from './monitoring';
import { applyRedAction } from './red';
import { chooseRedAction } from './redAi';
import type { BlueAction, EndReason, NoiseEvent } from './types';
import { addLog, createWorld, type World } from './world';

export type BluePolicy = (view: BlueView) => BlueAction | null;

/** Steps 1-3 of a turn: Red acts, then monitoring raises alerts. */
export function startTurn(world: World): void {
  if (world.outcome) throw new Error('The game is over');
  world.turn += 1;
  const events: NoiseEvent[] = [];
  let points = world.config.red.actionPoints;
  while (points > 0 && world.red.exfiltrated < world.config.red.dataGoal) {
    const action = chooseRedAction(world, points);
    if (!action) break;
    events.push(...applyRedAction(world, action));
    points -= RED_ACTIONS[action.type].cost;
  }
  runMonitoring(world, events);
}

/** Step 5: restores move on, the company counts its loss, the end is checked. */
export function finishTurn(world: World): void {
  const { config, blue, trace } = world;
  for (const node of world.nodes.values()) {
    if (node.status === 'online') continue;
    blue.businessLoss += node.value;
    trace.downtime.set(node.id, (trace.downtime.get(node.id) ?? 0) + node.value);
  }
  advanceRestores(world);

  const taken = [...world.nodes.values()].some((n) => n.access !== 'none');
  world.cleanTurns = trace.firstCompromiseTurn !== null && !taken ? world.cleanTurns + 1 : 0;

  if (world.red.exfiltrated >= config.red.dataGoal) end(world, 'red', 'data-stolen');
  else if (blue.businessLoss >= config.blue.lossLimit) end(world, 'red', 'business-loss');
  else if (world.cleanTurns >= config.blue.evictionTurns) end(world, 'blue', 'red-evicted');
  else if (world.turn >= config.turnLimit) end(world, 'blue', 'time-limit');
}

export const REASON_TEXT: Record<EndReason, string> = {
  'data-stolen': 'dane zostały wyniesione',
  'business-loss': 'firma straciła za dużo czasu pracy',
  'red-evicted': 'Red został usunięty z sieci',
  'time-limit': 'Blue dotrwał do końca czasu',
};

function end(world: World, winner: 'red' | 'blue', reason: EndReason): void {
  world.outcome = { winner, reason, turn: world.turn };
  addLog(world, { side: 'system', text: `Koniec: wygrywa ${winner === 'red' ? 'Red' : 'Blue'}, ${REASON_TEXT[reason]}`, visibleToBlue: true });
}

export function playTurn(world: World, policy: BluePolicy = chooseBlueAction): void {
  startTurn(world);
  let budget = world.config.blue.budget;
  while (budget > 0) {
    const action = policy(blueView(world, budget));
    if (!action) break;
    budget = applyBlueAction(world, action, budget);
  }
  finishTurn(world);
}

export function runGame(seed: number | string, config: GameConfig = DEFAULT_CONFIG, policy?: BluePolicy): World {
  const world = createWorld(config, seed);
  while (!world.outcome) playTurn(world, policy);
  return world;
}
