import { readdirSync, readFileSync } from 'node:fs';
import { expect, it } from 'vitest';

it('the engine imports nothing from outside and uses no browser or Math.random', () => {
  const dir = new URL('../src/engine/', import.meta.url);
  for (const file of readdirSync(dir)) {
    const code = readFileSync(new URL(file, dir), 'utf8').replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, '');
    for (const [, path] of code.matchAll(/from '([^']+)'/g)) expect(path, file).toMatch(/^\.\//);
    expect(code, file).not.toMatch(/Math\.random|\bwindow\b|\bdocument\b|\bfetch\b|Date\.now/);
  }
});
