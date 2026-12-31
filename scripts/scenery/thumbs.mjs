/** Small copies of the six landscapes, for choosing one in Settings. Run after render.mjs. */
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

const folder = new URL('../../src/assets/scenery/', import.meta.url);
const phases = ['dawn', 'morning', 'afternoon', 'evening', 'night', 'midnight'];
for (const phase of phases) {
  const { size } = await sharp(fileURLToPath(new URL(`year-${phase}.webp`, folder)))
    .resize(420)
    .webp({ quality: 72, alphaQuality: 70, effort: 6 })
    .toFile(fileURLToPath(new URL(`small-${phase}.webp`, folder)));
  console.log(phase, `${Math.round(size / 1024)} KB`);
}
