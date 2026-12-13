// Both layouts use the same 1024-unit artboard. Keep the portrait, lettering
// and the specular edges separate from the soft background and light spills.
import {createCanvas} from '@napi-rs/canvas';

const TAU = Math.PI * 2;
const SAMPLE = 2;
const clamp = (v, min, max) => Math.max(min, Math.min(max, v));
const ink = (rgb, opacity = 1) => 'rgba(' + rgb.join(',') + ',' + opacity + ')';
const white = a => 'rgba(255,255,255,' + a + ')';

function palette(hex) {
  const rgb = [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16));
  const tint = (amount, opacity = 1) => ink(rgb.map(v => Math.round(v + (255 - v) * amount)), opacity);
  // A black accent still needs a visible rim and readable icons on dark glass.
  const lift = Math.max(0, (68 - Math.max(...rgb)) / 255);
  return {color: hex, light: (a = 1) => tint(lift, a), tint};
}

function stops(gradient, colors) {
  for (const [p, color] of colors) gradient.addColorStop(p, color);
  return gradient;
}
export const gradient = (g, x, y, x2, y2, colors) => stops(g.createLinearGradient(x, y, x2, y2), colors);

export function roundBox(g, x, y, w, h, r) {
  g.beginPath();
  g.moveTo(x + r, y);
  g.arcTo(x + w, y, x + w, y + h, r);
  g.arcTo(x + w, y + h, x, y + h, r);
  g.arcTo(x, y + h, x, y, r);
  g.arcTo(x, y, x + w, y, r);
  g.closePath();
}
function circle(g, x, y, radius) {
  g.beginPath();
  g.arc(x, y, radius, 0, TAU);
  g.closePath();
}
function fill(g, color) {
  g.fillStyle = color;
  g.fill();
}
export function stroke(g, width, color) {
  g.lineWidth = width;
  g.strokeStyle = color;
  g.stroke();
}
function glow(g, x, y, radius, color) {
  g.fillStyle = stops(g.createRadialGradient(x, y, 0, x, y, radius), [
    [0, color], [1, 'rgba(0,0,0,0)']
  ]);
  g.fillRect(x - radius, y - radius, 2 * radius, 2 * radius);
}
function randomSequence(seed) {
  let n = 2166136261;
  for (const ch of seed) n = Math.imul(n ^ ch.codePointAt(0), 16777619);
  return () => (n = (Math.imul(n, 1664525) + 1013904223) >>> 0) / 4294967296;
}
function context(w, h) {
  const g = createCanvas(w, h).getContext('2d');
  g.imageSmoothingEnabled = true;
  g.imageSmoothingQuality = 'high';
  return g;
}

// Crop in source space. Even a very wide photo only needs the requested
// square or banner, and the portrait is always sampled from the original.
function crop(g, image, w, h) {
  const scale = Math.min(image.width / w, image.height / h);
  const sw = w * scale, sh = h * scale;
  g.drawImage(image, (image.width - sw) / 2, (image.height - sh) / 2, sw, sh, 0, 0, w, h);
}

// A normal photograph should fill the circle. For cut-outs, measure the
// silhouette so a wide logo does not lose its edges to the circular clip.
function cutoutScale(image) {
  const n = 64;
  const sample = context(n, n);
  sample.drawImage(image, 0, 0, n, n);
  const pixels = sample.getImageData(0, 0, n, n).data;
  const alpha = (x, y) => pixels[(y * n + x) * 4 + 3];
  const last = n - 1;
  if (Math.max(alpha(0, 0), alpha(0, last), alpha(last, 0), alpha(last, last)) > 24) return 0;
  let extent = 0;
  for (let y = 0; y < n; y++) {
    for (let x = 0; x < n; x++) {
      if (alpha(x, y) < 32) continue;
      const dx = (Math.abs(x - last / 2) + .5) * image.width / n;
      const dy = (Math.abs(y - last / 2) + .5) * image.height / n;
      extent = Math.max(extent, Math.hypot(dx, dy));
    }
  }
  return extent > Math.min(image.width, image.height) * .51 ? .47 / extent : 0;
}

function portrait(image, diameter) {
  const size = diameter * SAMPLE;
  const g = context(size, size);
  g.fillStyle = '#12101a';
  g.fillRect(0, 0, size, size);
  const fit = cutoutScale(image);
  if (fit) {
    const w = image.width * fit * size, h = image.height * fit * size;
    g.drawImage(image, (size - w) / 2, (size - h) / 2, w, h);
  } else if (Math.min(image.width, image.height) > size * 2) {
    // Suppress aliasing of fine fabric and hair on large uploads.
    const half = context(size * 2, size * 2);
    crop(half, image, size * 2, size * 2);
    g.drawImage(half.canvas, 0, 0, size, size);
  } else {
    crop(g, image, size, size);
  }
  // A small, bounded luminance correction. Flat areas stay flat and high
  // contrast edges cannot develop a large white/black fringe.
  const pixels = g.getImageData(0, 0, size, size), data = pixels.data;
  const luma = new Uint8Array(size * size);
  for (let i = 0, p = 0; i < luma.length; i++, p += 4) {
    luma[i] = (54 * data[p] + 183 * data[p + 1] + 19 * data[p + 2]) >> 8;
  }
  for (let y = 1; y < size - 1; y++) {
    for (let i = y * size + 1, end = (y + 1) * size - 1; i < end; i++) {
      const mean = (luma[i - 1] + luma[i + 1] + luma[i - size] + luma[i + size]) / 4;
      const detail = luma[i] - mean;
      if (Math.abs(detail) < 3) continue;
      const delta = clamp(Math.round(detail * .34), -10, 10);
      const p = 4 * i;
      data[p] += delta; data[p + 1] += delta; data[p + 2] += delta;
    }
  }
  g.putImageData(pixels, 0, 0);
  return g.canvas;
}

function backdrop(g, image, w, h, compact, p) {
  // Only this low-resolution copy goes through the defocus pass.
  const bw = 192, bh = Math.round(bw * h / w);
  const source = context(bw, bh), soft = context(bw, bh);
  crop(source, image, bw, bh);
  soft.filter = compact ? 'blur(2px)' : 'blur(2.8px)';
  soft.drawImage(source.canvas, 0, 0);
  g.fillStyle = '#100d19';
  g.fillRect(0, 0, w, h);
  g.save();
  g.globalAlpha = .50;
  g.drawImage(soft.canvas, -36, -30, w + 72, h + 60);
  g.restore();
  g.fillStyle = gradient(g, 0, 0, compact ? w : w * .22, h, [
    [0, p.light(.14)], [.40, 'rgba(14,10,24,.32)'], [1, 'rgba(6,5,14,.88)']
  ]);
  g.fillRect(0, 0, w, h);
  glow(g, w * .93, h * .05, compact ? 320 : 570, p.light(compact ? .21 : .44));
  glow(g, w * .04, h * .88, compact ? 235 : 540, p.light(.38));
  // Broad curved reflection in the upper corner.
  g.beginPath();
  g.moveTo(0, 0);
  g.lineTo(w * .79, 0);
  g.bezierCurveTo(w * .62, h * .14, w * .15, h * .065, 0, h * .55);
  g.closePath();
  fill(g, gradient(g, 0, 0, w * .33, h * .39, [[0, white(.34)], [.57, white(.04)], [1, white(0)]]));
  glow(g, 44, 26, compact ? 151 : 306, white(.16));
}

// Two curved strokes passing behind the portrait, with fine, tapered
// bristles. The light and the decorative marks never cross the lettering.
function ribbons(g, cx, cy, r, p, random, compact) {
  g.save();
  g.translate(cx, cy);
  g.scale(r, r);
  g.rotate(compact ? -.55 : -.32);
  function strand(y, thickness, paint) {
    g.beginPath();
    g.moveTo(-3.7, y + .58);
    g.bezierCurveTo(-1.63, y - .83, .93, y + 1.10, 3.74, y - .74);
    g.bezierCurveTo(1.20, y + 1.11 + thickness, -1.53, y - .83 + thickness, -3.7, y + .58);
    g.closePath();
    fill(g, paint);
  }
  for (const direction of [1, -1]) {
    g.save();
    g.scale(direction, direction);
    const ribbon = gradient(g, -3, 0, 2.1, 0, [
      [0, p.light(.03)], [.29, p.light(.68)], [.55, p.light(.19)], [1, p.light(0)]
    ]);
    strand(.08, .56, ribbon);
    strand(.02, .072, gradient(g, -3, 0, 0, 0, [
      [0, p.tint(.55, .08)], [.42, p.tint(.6, .97)], [1, p.light(.2)]
    ]));
    for (let i = 0; i < 32; i++) {
      const offset = random();
      strand(-.09 + offset * offset * .92, .004 + random() * .015,
        i % 7 === 0 ? white(.26) : p.light(.09 + random() * .40));
    }
    g.restore();
  }
  g.restore();
  if (compact) {
    // Fade the brightest brush strokes out before the server name.
    g.fillStyle = gradient(g, cx + r, 0, cx + 2.4 * r, 0, [
      [0, 'rgba(8,6,18,0)'], [.45, 'rgba(8,6,18,.57)'], [1, 'rgba(8,6,18,.33)']
    ]);
    g.fillRect(cx + r, 0, 1024 - cx - r, cy * 2);
  }
}

export function sparkle(g, x, y, r, p) {
  glow(g, x, y, r * 2.4, p.tint(.25, .50));
  const d = r * .12;
  g.beginPath();
  g.moveTo(x, y - r);
  g.quadraticCurveTo(x + d, y - d, x + r, y);
  g.quadraticCurveTo(x + d, y + d, x, y + r);
  g.quadraticCurveTo(x - d, y + d, x - r, y);
  g.quadraticCurveTo(x - d, y - d, x, y - r);
  g.closePath();
  fill(g, white(.97));
}

function stars(g, w, h, cx, cy, r, p, random, compact) {
  for (let i = 0; i < (compact ? 53 : 107); i++) {
    const x = 38 + random() * ((compact ? 348 : w) - 76), y = 36 + (h - 72) * random();
    if (Math.hypot(x - cx, y - cy) < r + 22) continue;
    const rad = .65 + random() ** 2 * 2.65;
    if (rad > 2) glow(g, x, y, rad * 4.5, p.light(.48));
    circle(g, x, y, rad);
    fill(g, p.tint(i % 3 === 0 ? .98 : .4, .27 + random() * .6));
  }
  for (const [x, y, s] of compact
    ? [[65, 107, 8], [280, 87, 11], [302, 264, 6], [77, 301, 5]]
    : [[245, 231, 8], [288, 526, 13], [731, 177, 16], [757, 197, 6], [812, 464, 9], [410, 105, 5]]) {
    sparkle(g, x, y, s, p);
  }
}

function ring(g, x, y, r, p, compact) {
  const band = compact ? 6 : 9;
  glow(g, x, y, r * 1.66, p.light(.78));
  const halo = g.createRadialGradient(x, y, r, x, y, r * 1.31);
  fillRing(r * 1.31, stops(halo, [[0, p.light(.94)], [.36, p.light(.33)], [1, p.light(0)]]));
  function fillRing(radius, paint) {
    circle(g, x, y, radius);
    fill(g, paint);
  }
  const edge = gradient(g, x - r * .67, y - r, x + r * .62, y + r, [
    [0, p.light()], [.11, '#fff'], [.24, p.tint(.32)], [.51, p.light()],
    [.80, p.tint(.18)], [.91, '#fff'], [1, p.light()]
  ]);
  fillRing(r + band + 5, '#120e18');
  circle(g, x, y, r + 4 + band / 2);
  stroke(g, band, edge);
  circle(g, x, y, r + 1);
  stroke(g, 1.5, white(.65));
  const orbit = r + (compact ? 20 : 29);
  g.save();
  g.lineCap = 'round';
  circle(g, x, y, orbit);
  stroke(g, 1.2, p.tint(.34, .45));
  for (const [a, b, width] of [[-2.94, -1.53, 2.6], [-.55, .42, 1.8], [.98, 2.38, 2]]) {
    g.beginPath();
    g.arc(x, y, orbit, a, b);
    stroke(g, width, edge);
  }
  for (const a of [-.60, 2.45]) {
    const px = x + orbit * Math.cos(a), py = y + orbit * Math.sin(a);
    glow(g, px, py, 15, p.tint(.6, .85));
    circle(g, px, py, compact ? 3.5 : 5);
    fill(g, '#fff');
  }
  g.restore();
}

function frame(g, p, x, y, w, h, r, compact) {
  const width = compact ? 4 : 5;
  roundBox(g, x, y, w, h, r);
  g.save();
  g.shadowColor = p.light(.94);
  g.shadowBlur = SAMPLE * (compact ? 10 : 14);
  stroke(g, width + 1, p.color);
  g.restore();
  stroke(g, width, p.color);
  stroke(g, width - 1, gradient(g, x, y, x + w, y + h, [
    [0, p.tint(.25)], [.07, '#fff'], [.20, p.tint(.18)], [.40, p.light()],
    [.66, p.light()], [.91, p.tint(.75)], [1, p.light()]
  ]));
  roundBox(g, x + 6, y + 6, w - 12, h - 12, r - 6);
  stroke(g, 1.25, gradient(g, x, y, x + w, y + h, [
    [0, white(.71)], [.29, white(.09)], [.69, white(.06)], [1, white(.54)]
  ]));
}

export function glass(g, x, y, w, h, p, compact) {
  const radius = compact ? 24 : 36;
  roundBox(g, x, y, w, h, radius);
  g.save();
  g.shadowBlur = SAMPLE * 22;
  g.shadowColor = 'rgba(0,0,0,.56)';
  g.shadowOffsetY = SAMPLE * 9;
  fill(g, 'rgba(10,8,19,.87)');
  g.restore();
  fill(g, gradient(g, x, y, x + w * .16, y + h, [
    [0, p.tint(.62, .21)], [.52, p.light(.13)], [1, p.light(.045)]
  ]));
  stroke(g, 2, gradient(g, x, y, x + w, y + h, [
    [0, white(.96)], [.18, p.tint(.18, .81)], [.54, white(.21)],
    [.84, p.light(.72)], [1, white(.87)]
  ]));
  g.save();
  g.clip();
  glow(g, x + .05 * w, y - 32, w * .4, p.light(.17));
  glow(g, x + w * .98, y + h + 32, w * .32, p.light(.19));
  // Keep glints on the bevel rather than on the text.
  g.fillStyle = gradient(g, x, y, x, y + 26, [[0, white(.1)], [1, white(0)]]);
  g.fillRect(x, y, w, 26);
  g.restore();
}

export async function renderCard(img, options, layout, drawType) {
  const {width, height, inset, radius, cx, cy, avatar, compact} = layout;
  const p = palette(options.color);
  const random = randomSequence(options.image + '|' + options.color + '|' + width + 'x' + height);
  const g = context(width * SAMPLE, height * SAMPLE);
  g.scale(SAMPLE, SAMPLE);
  const box = [inset, inset, width - 2 * inset, height - 2 * inset, radius];
  g.save();
  roundBox(g, ...box);
  g.clip();
  backdrop(g, img, width, height, compact, p);
  ribbons(g, cx, cy, avatar, p, random, compact);
  stars(g, width, height, cx, cy, avatar, p, random, compact);
  ring(g, cx, cy, avatar, p, compact);
  g.save();
  circle(g, cx, cy, avatar);
  g.clip();
  g.drawImage(portrait(img, avatar * 2), cx - avatar, cy - avatar, avatar * 2, avatar * 2);
  g.restore();
  drawType(g, options, p, layout);
  g.restore();
  frame(g, p, ...box, compact);

  // Always rasterize at 2x. Preserve legacy dimensions for existing callers
  // by downsampling the completed artwork only once.
  let output = g.canvas;
  if (options.scale !== SAMPLE) {
    const reduced = context(width, height);
    reduced.drawImage(output, 0, 0, width, height);
    output = reduced.canvas;
  }
  const bytes = await output.encode('png');
  if (bytes.length > 4 * 1024 * 1024) throw Object.assign(Error('PNG too large'), {name: 'WelcomeTooLarge'});
  return bytes;
}
