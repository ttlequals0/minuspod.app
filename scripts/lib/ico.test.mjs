import { describe, expect, it } from 'vitest';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import sharp from 'sharp';
import { packIco, writeIco } from './ico.mjs';

describe('packIco', () => {
  it('writes a directory entry per image and the data after it', () => {
    const a = Buffer.from('aaaa');
    const b = Buffer.from('bbbbbb');
    const ico = packIco([{ size: 16, png: a }, { size: 32, png: b }]);
    expect([ico.readUInt16LE(0), ico.readUInt16LE(2), ico.readUInt16LE(4)]).toEqual([0, 1, 2]);
    expect([ico.readUInt8(6), ico.readUInt8(7), ico.readUInt32LE(14), ico.readUInt32LE(18)]).toEqual([16, 16, 4, 38]);
    expect([ico.readUInt8(22), ico.readUInt32LE(30), ico.readUInt32LE(34)]).toEqual([32, 6, 42]);
    expect(ico.subarray(38).toString()).toBe('aaaabbbbbb');
  });
});

describe('writeIco', () => {
  it('renders a wide logo as square PNG entries', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'ico-'));
    const svg = join(dir, 'logo.svg');
    writeFileSync(svg, '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 160" width="200" height="160"><rect width="200" height="160" fill="#f00"/></svg>');
    await writeIco(svg, join(dir, 'favicon.ico'));
    const ico = readFileSync(join(dir, 'favicon.ico'));
    expect(ico.readUInt16LE(4)).toBe(3);
    for (const [i, size] of [16, 32, 48].entries()) {
      const at = 6 + 16 * i;
      const png = ico.subarray(ico.readUInt32LE(at + 12), ico.readUInt32LE(at + 12) + ico.readUInt32LE(at + 8));
      const meta = await sharp(png).metadata();
      expect([meta.format, meta.width, meta.height, meta.hasAlpha]).toEqual(['png', size, size, true]);
    }
  });
});
