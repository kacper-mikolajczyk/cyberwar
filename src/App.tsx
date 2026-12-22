import { PlayApp } from './play/PlayApp';
import { SimulationApp } from './ui/SimulationApp';

/** The game opens first. The older computer-against-computer view stays at #symulacja. */
export function App() {
  return window.location.hash === '#symulacja' ? <SimulationApp /> : <PlayApp />;
}
