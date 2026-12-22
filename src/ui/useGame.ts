import { useCallback, useEffect, useState } from 'react';
import { createWorld, playTurn, type GameConfig, type World } from '../engine';

/**
 * Keeps one game. The engine changes the world in place, so each step wraps it
 * in a new object to tell React that something is new.
 */
export function useGame(initialConfig: GameConfig, initialSeed: string, turnMs: number) {
  const [game, setGame] = useState<{ world: World }>(() => ({ world: createWorld(initialConfig, initialSeed) }));
  const [running, setRunning] = useState(false);
  const { world } = game;

  const step = useCallback(() => {
    if (world.outcome) return;
    playTurn(world);
    if (world.outcome) setRunning(false);
    setGame({ world });
  }, [world]);

  useEffect(() => {
    if (!running) return;
    const timer = setInterval(step, turnMs);
    return () => clearInterval(timer);
  }, [running, step, turnMs]);

  const restart = useCallback((config: GameConfig, seed: string) => {
    setRunning(false);
    setGame({ world: createWorld(config, seed) });
  }, []);

  return { world, running, setRunning, step, restart };
}
