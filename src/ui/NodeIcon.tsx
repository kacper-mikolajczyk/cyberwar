import type { NodeType } from '../engine';

/** Line icons on a 24 x 24 grid, centred on (0, 0). */
const PATHS: Record<NodeType, string> = {
  workstation: 'M-10-8H10V5H-10ZM-4 9H4M0 5V9',
  web: 'M-10 0A10 10 0 1 0 10 0A10 10 0 1 0-10 0M-10 0H10M0-10C-6-4-6 4 0 10M0-10C6-4 6 4 0 10',
  mail: 'M-10-7H10V7H-10ZM-10-7L0 1.5L10-7',
  files: 'M-10-7H-3L-1-4H10V8H-10Z',
  database: 'M-8-7A8 3 0 1 0 8-7A8 3 0 1 0-8-7V7A8 3 0 0 0 8 7V-7M-8 0A8 3 0 0 0 8 0',
  dc: 'M-9-1A4 4 0 1 0-1-1A4 4 0 1 0-9-1M-1-1H10V4M6-1V3',
  backup: 'M-10 3H10V9H-10ZM6 6H7M0-10V-1M-4-5L0-1L4-5',
};

export function NodeIcon({ type }: { type: NodeType }) {
  return <path className="icon" d={PATHS[type]} />;
}
