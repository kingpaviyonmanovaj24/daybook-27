/** Draws the app icons from public/icon.svg. */
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

const at = (name) => fileURLToPath(new URL(`../../public/${name}`, import.meta.url));
const svg = await readFile(at('icon.svg'), 'utf8');
const draw = (text, size, name) => sharp(Buffer.from(text), { density: 300 }).resize(size, size).png({ compressionLevel: 9 }).toFile(at(name));
await draw(svg, 192, 'icon-192.png');
await draw(svg, 512, 'icon-512.png');
// phones cut icons to their own shape: square corners, and everything that matters inside the middle
const full = svg.replace(' rx="112"', '').replace('a112 112 0 0 1-112 112H112A112 112 0 0 1 0 400Z', 'V512H0Z');
await draw(full, 512, 'icon-mask.png');
