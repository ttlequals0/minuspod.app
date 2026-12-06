import { writeFileSync } from 'node:fs';
import sharp from 'sharp';

const ICO_SIZES = [16, 32, 48];

// PNG-encoded entries
export function packIco(images) {
  const head = Buffer.alloc(6 + 16 * images.length);
  head.writeUInt16LE(1, 2);
  head.writeUInt16LE(images.length, 4);
  let offset = head.length;
  images.forEach(({ size, png }, i) => {
    const at = 6 + 16 * i;
    head.writeUInt8(size, at);
    head.writeUInt8(size, at + 1);
    head.writeUInt16LE(1, at + 4);
    head.writeUInt16LE(32, at + 6);
    head.writeUInt32LE(png.length, at + 8);
    head.writeUInt32LE(offset, at + 12);
    offset += png.length;
  });
  return Buffer.concat([head, ...images.map((i) => i.png)]);
}

// the logo is not square, so each size is padded to one
export async function writeIco(svgPath, outPath) {
  const images = await Promise.all(ICO_SIZES.map(async (size) => ({
    size,
    png: await sharp(svgPath, { density: 300 }).resize(size, size, { fit: 'contain', background: { r: 0, g: 0, b: 0, alpha: 0 } }).png().toBuffer(),
  })));
  writeFileSync(outPath, packIco(images));
}
