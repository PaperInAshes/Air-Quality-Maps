import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const FORBIDDEN = [
  'backdrop-blur',
  'backdrop-filter',
  'bg-gradient',
  'radial-gradient',
  'rounded-2xl',
  'rounded-3xl',
  'shadow-lg',
  'shadow-xl',
  'shadow-2xl',
  'drop-shadow',
  'dark:',
  'text-transparent',
  'glow',
];

function walk(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const full = join(dir, name);
    return statSync(full).isDirectory() ? walk(full) : [full];
  });
}

const sourceFiles = () =>
  [...walk('src/components'), ...walk('src/app')].filter((f) => /\.(tsx|css)$/.test(f));

describe('UI style guard (tampilan polos, tema terang)', () => {
  it('tidak memakai kelas atau gaya dekoratif yang dilarang', () => {
    const offenders: string[] = [];
    for (const file of sourceFiles()) {
      const content = readFileSync(file, 'utf8');
      for (const token of FORBIDDEN) {
        if (content.includes(token)) offenders.push(`${file}: ${token}`);
      }
    }
    expect(offenders).toEqual([]);
  });

  it('tidak memakai emoji pada teks UI', () => {
    const offenders = sourceFiles().filter((file) =>
      /\p{Extended_Pictographic}/u.test(readFileSync(file, 'utf8'))
    );
    expect(offenders).toEqual([]);
  });
});
