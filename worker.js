'use strict';
importScripts('detect.js?v=15');
onmessage = ({ data: { img, aspect, id } }) => {
  let r;
  try { r = Detect.locate(img, aspect); } catch (e) { r = { fail: 'error', message: String(e) }; }
  if (r.quad) { // lines along the keys, to draw over the camera picture
    const h = Detect.fitHomography([[0, 0], [14, 0], [14, 1], [0, 1]].map((p, i) => [...p, ...r.quad[i]])), bend = new Map(r.bends); r.lines2 = [];
    const at = (u, v) => { const [x, y] = Detect.apply(h, u + (bend.get(u) ?? 0), v); return r.camera(x * Detect.COLS - 0.5, y * aspect * Detect.COLS - 0.5); };
    for (const u of [...bend.keys()]) r.lines2.push([...at(u, 0), ...at(u, 1)]);
  }
  delete r.camera;
  let light = 0, glare = 0; for (let i = 0; i < img.data.length; i += 412) { const a = Math.max(img.data[i], img.data[i + 1], img.data[i + 2]); if (a < 110) continue; light++; if (Math.min(img.data[i], img.data[i + 1], img.data[i + 2]) > 249) glare++; }
  r.glare = light ? glare / light : 0;
  postMessage({ ...r, id, w: img.width, h: img.height });
};
