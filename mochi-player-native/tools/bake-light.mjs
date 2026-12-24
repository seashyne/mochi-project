// Diffuse irradiance for the six principal directions. Use the same EXR decoder,
// luminance clamp and exposure normalization as Studio, once per shipped preset.
import { build } from 'esbuild';
import { fileURLToPath } from 'node:url';
import { readFileSync, writeFileSync } from 'node:fs';
const { outputFiles } = await build({
  stdin: { resolveDir: fileURLToPath(new URL('../../mochi/src/engine/environment/', import.meta.url)),
    contents: `export { EXRLoader } from 'three/examples/jsm/loaders/EXRLoader.js';
    export { FloatType } from 'three';
    export { SKYBOX_PRESETS } from './skyboxPresets';
    export { createAmbientIblTexture } from './skyboxBackgroundClamp';
    export { computeHdrIblScale } from './sceneEnvironmentHelpers';`
  }, platform: 'node', bundle: true, format: 'esm', write: false
});
const { EXRLoader, FloatType, SKYBOX_PRESETS, createAmbientIblTexture, computeHdrIblScale } =
  await import('data:text/javascript;base64,' + Buffer.from(outputFiles[0].contents).toString('base64'));
const lights = {};
for (const {id, environment} of SKYBOX_PRESETS) {
  const bytes = readFileSync(new URL('../../mochi/public' + environment, import.meta.url));
  const image = new EXRLoader().setDataType(FloatType).parse(Uint8Array.from(bytes).buffer);
  const hdr = { image, type: FloatType, flipY: false };
  const scale = computeHdrIblScale(hdr);
  const { data, width, height } = createAmbientIblTexture(hdr).image;
  const stride = data.length / (width * height);
  const faces = Array.from({length: 6}, () => [0,0,0,0]);
  for (let y = 0; y < height; y++) {
    const v = Math.PI * ((y + 0.5) / height - 0.5);
    const w = Math.cos(v);
    for (let x = 0; x < width; x++) {
      const u = 2 * Math.PI * ((x + 0.5) / width - 0.5);
      const xyz = [w*Math.cos(u), Math.sin(v), w*Math.sin(u)];
      const index = (y*width+x)*stride;
      for (let axis = 0; axis < 3; axis++) {
        const face = faces[2*axis+Number(xyz[axis]<0)];
        const weight = Math.abs(xyz[axis]) * w;
        for (let c=0; c<3; c++) face[c] += weight * data[index+c];
        face[3] += weight;
      }
    }
  }
  lights[id] = faces.map(f => f.slice(0,3).map(x=>Number((x * scale / f[3]).toFixed(6))));
}
writeFileSync(new URL('../assets/irradiance.json',import.meta.url),JSON.stringify(lights,null,2)+'\n');
