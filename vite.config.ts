import react from '@vitejs/plugin-react';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  plugins: [react()],
  // The balance tests play thousands of games, so slower computers need more time.
  test: { include: ['tests/**/*.test.ts'], testTimeout: 60_000 },
});
