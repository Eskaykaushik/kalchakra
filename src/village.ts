/**
 * KALCHAKRA — village environment
 *
 * The whole playable world is procedural: mud roads, lime-washed houses,
 * exposed brick, shops, charpoys, hand pumps, tangled overhead wires, trees,
 * animals, dust and rain. Geometry is batched per segment so the street can
 * recycle forever without turning the draw call count into a disaster.
 */

import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";

// — world tuning ————————————————————————————————————————————

const SEGMENT_LENGTH = 26;
const SEGMENT_COUNT = 8;
const SEGMENT_START_Z = 14;
const FACADE_X = 7.15;
const ROAD_WIDTH = 10.8;
const ROAD_PLANE_LENGTH = 520;
const GROUND_PLANE_LENGTH = 560;
const GROUND_WIDTH = 86;

// — eras ——————————————————————————————————————————————————

export interface VillageEra {
  name: string;
  fog: THREE.Color;
  skyTop: THREE.Color;
  skyBottom: THREE.Color;
  sunColor: THREE.Color;
  sunIntensity: number;
  sunPosition: THREE.Vector3;
  hemiSky: THREE.Color;
  hemiGround: THREE.Color;
  hemiIntensity: number;
  ambientColor: THREE.Color;
  ambientIntensity: number;
  fogNear: number;
  fogFar: number;
  exposure: number;
  cloudColor: THREE.Color;
  cloudOpacity: number;
  dustOpacity: number;
  rainOpacity: number;
  puddleOpacity: number;
  wetness: number;
  groundTint: THREE.Color;
  puddleColor: THREE.Color;
  sunGlowColor: THREE.Color;
  sunGlowOpacity: number;
  sunGlowScale: number;
  lampGlowOpacity: number;
}

export const VILLAGE_ERAS: VillageEra[] = [
  {
    name: "VILLAGE NOON",
    fog: new THREE.Color(0xc9ad83),
    skyTop: new THREE.Color(0x5b8db8),
    skyBottom: new THREE.Color(0xe8d2a6),
    sunColor: new THREE.Color(0xffdfad),
    sunIntensity: 2.75,
    sunPosition: new THREE.Vector3(18, 28, -14),
    hemiSky: new THREE.Color(0xbed8e6),
    hemiGround: new THREE.Color(0x6a5138),
    hemiIntensity: 0.9,
    ambientColor: new THREE.Color(0x5a4a38),
    ambientIntensity: 0.3,
    fogNear: 32,
    fogFar: 150,
    exposure: 1.02,
    cloudColor: new THREE.Color(0xf5ead4),
    cloudOpacity: 0.48,
    dustOpacity: 0.5,
    rainOpacity: 0,
    puddleOpacity: 0.22,
    wetness: 0.14,
    groundTint: new THREE.Color(0xffffff),
    puddleColor: new THREE.Color(0x5a5c52),
    sunGlowColor: new THREE.Color(0xffe6b8),
    sunGlowOpacity: 0.55,
    sunGlowScale: 19,
    lampGlowOpacity: 0.06,
  },
  {
    name: "MONSOON STREET",
    fog: new THREE.Color(0x8b938a),
    skyTop: new THREE.Color(0x4b5a61),
    skyBottom: new THREE.Color(0xa5a79d),
    sunColor: new THREE.Color(0xdde5e3),
    sunIntensity: 1.35,
    sunPosition: new THREE.Vector3(10, 22, -18),
    hemiSky: new THREE.Color(0x9fb1b2),
    hemiGround: new THREE.Color(0x454a3f),
    hemiIntensity: 1.15,
    ambientColor: new THREE.Color(0x5b6662),
    ambientIntensity: 0.55,
    fogNear: 18,
    fogFar: 100,
    exposure: 0.98,
    cloudColor: new THREE.Color(0x7d8584),
    cloudOpacity: 0.92,
    dustOpacity: 0.04,
    rainOpacity: 0.62,
    puddleOpacity: 0.95,
    wetness: 1,
    groundTint: new THREE.Color(0xc7d1c9),
    puddleColor: new THREE.Color(0x4a5450),
    sunGlowColor: new THREE.Color(0xd8e2df),
    sunGlowOpacity: 0.06,
    sunGlowScale: 13,
    lampGlowOpacity: 0.34,
  },
  {
    name: "DUSK BAZAAR",
    fog: new THREE.Color(0x9d6b50),
    skyTop: new THREE.Color(0x4b3d62),
    skyBottom: new THREE.Color(0xe88d53),
    sunColor: new THREE.Color(0xffb067),
    sunIntensity: 2.15,
    sunPosition: new THREE.Vector3(-24, 10, -20),
    hemiSky: new THREE.Color(0xffb98a),
    hemiGround: new THREE.Color(0x4a332a),
    hemiIntensity: 0.82,
    ambientColor: new THREE.Color(0x523c3a),
    ambientIntensity: 0.36,
    fogNear: 24,
    fogFar: 122,
    exposure: 1.1,
    cloudColor: new THREE.Color(0xffc49b),
    cloudOpacity: 0.56,
    dustOpacity: 0.34,
    rainOpacity: 0,
    puddleOpacity: 0.28,
    wetness: 0.06,
    groundTint: new THREE.Color(0xffd2a4),
    puddleColor: new THREE.Color(0x5b4b3c),
    sunGlowColor: new THREE.Color(0xffa04a),
    sunGlowOpacity: 0.92,
    sunGlowScale: 31,
    lampGlowOpacity: 0.72,
  },
];

// — deterministic random ————————————————————————————————————

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// — canvas helpers ——————————————————————————————————————————

type Ctx = CanvasRenderingContext2D;

function makeCanvas(w: number, h = w): { canvas: HTMLCanvasElement; g: Ctx } {
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const g = canvas.getContext("2d")!;
  return { canvas, g };
}

function texOf(
  canvas: HTMLCanvasElement,
  repeatX = 1,
  repeatY = 1,
  anisotropy = 1,
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = anisotropy;
  return tex;
}

function bumpOf(tex: THREE.CanvasTexture): THREE.CanvasTexture {
  const bump = tex.clone();
  bump.colorSpace = THREE.NoColorSpace;
  bump.needsUpdate = true;
  return bump;
}

function mottle(
  g: Ctx,
  size: number,
  colors: string[],
  count: number,
  minR: number,
  maxR: number,
  alpha = 0.14,
): void {
  for (let i = 0; i < count; i++) {
    const x = Math.random() * size;
    const y = Math.random() * size;
    const r = minR + Math.random() * (maxR - minR);
    const grad = g.createRadialGradient(x, y, 0, x, y, r);
    grad.addColorStop(0, colors[(Math.random() * colors.length) | 0]);
    grad.addColorStop(1, "rgba(0,0,0,0)");
    g.globalAlpha = alpha * (0.45 + Math.random());
    g.fillStyle = grad;
    g.fillRect(x - r, y - r, r * 2, r * 2);
  }
  g.globalAlpha = 1;
}

function speckle(
  g: Ctx,
  size: number,
  colors: string[],
  count: number,
  maxSize = 3,
  alpha = 1,
): void {
  g.globalAlpha = alpha;
  for (let i = 0; i < count; i++) {
    g.fillStyle = colors[(Math.random() * colors.length) | 0];
    const s = 0.75 + Math.random() * maxSize;
    g.fillRect(Math.random() * size, Math.random() * size, s, s);
  }
  g.globalAlpha = 1;
}

function drawCrack(
  g: Ctx,
  x: number,
  y: number,
  length: number,
  color: string,
): void {
  g.strokeStyle = color;
  g.lineWidth = 0.7 + Math.random() * 1.8;
  g.beginPath();
  g.moveTo(x, y);
  let cx = x;
  let cy = y;
  const steps = 5 + ((Math.random() * 5) | 0);
  for (let i = 0; i < steps; i++) {
    cx += (Math.random() - 0.5) * 13;
    cy += length / steps;
    g.lineTo(cx, cy);
  }
  g.stroke();
}

// — ground textures ————————————————————————————————————————

function makeRoadCanvas(anisotropy: number): THREE.CanvasTexture {
  const size = 512;
  const { canvas, g } = makeCanvas(size);
  g.fillStyle = "#6d5a44";
  g.fillRect(0, 0, size, size);
  mottle(
    g,
    size,
    ["#7c674f", "#5d4c3a", "#897152", "#514233", "#75624a"],
    110,
    18,
    110,
    0.22,
  );
  speckle(
    g,
    size,
    [
      "#8c7b63",
      "#554637",
      "#9b8768",
      "#4b3d30",
      "#7c6c55",
      "#a08a68",
    ],
    6500,
    1.1,
    0.42,
  );

  // Long wheel ruts, gently wandering down the street.
  const track = (u: number, width: number, alpha: number) => {
    const baseX = u * size;
    g.strokeStyle = `rgba(44,35,25,${alpha})`;
    g.lineWidth = width;
    g.beginPath();
    g.moveTo(baseX + (Math.random() - 0.5) * 4, 0);
    for (let y = 16; y <= size; y += 16) {
      g.lineTo(baseX + Math.sin(y * 0.021 + u * 13) * 6 + (Math.random() - 0.5) * 3, y);
    }
    g.stroke();
    g.strokeStyle = "rgba(176,157,124,0.10)";
    g.lineWidth = width * 0.24;
    g.beginPath();
    g.moveTo(baseX - width * 0.27, 0);
    g.lineTo(baseX - width * 0.27, size);
    g.stroke();
    g.beginPath();
    g.moveTo(baseX + width * 0.27, 0);
    g.lineTo(baseX + width * 0.27, size);
    g.stroke();
  };
  for (const [u, w, a] of [
    [0.25, 23, 0.2],
    [0.32, 15, 0.16],
    [0.47, 21, 0.19],
    [0.55, 14, 0.14],
    [0.69, 24, 0.21],
    [0.76, 14, 0.13],
  ] as const) {
    track(u, w, a);
  }

  // Footprints hugging both edges.
  for (let i = 0; i < 64; i++) {
    const x = Math.random() < 0.5 ? 22 + Math.random() * 78 : 412 + Math.random() * 78;
    const y = Math.random() * size;
    g.fillStyle = "rgba(50,40,30,0.2)";
    for (const off of [-4, 4]) {
      g.beginPath();
      g.ellipse(x + off, y + (off > 0 ? 7 : 0), 3.1, 7.4, 0.25, 0, Math.PI * 2);
      g.fill();
    }
  }

  // Wet blotches and broken surface.
  mottle(g, size, ["#40372b", "#342c23", "#5f513e"], 24, 20, 70, 0.17);
  for (let i = 0; i < 24; i++) {
    drawCrack(
      g,
      Math.random() * size,
      Math.random() * size,
      20 + Math.random() * 80,
      "rgba(35,28,22,0.3)",
    );
  }
  speckle(g, size, ["#b6a281", "#3d3328"], 1400, 0.9, 0.35);

  return texOf(canvas, 1, 24, anisotropy);
}

function makeDirtCanvas(anisotropy: number): THREE.CanvasTexture {
  const size = 512;
  const { canvas, g } = makeCanvas(size);
  g.fillStyle = "#8a7150";
  g.fillRect(0, 0, size, size);
  mottle(
    g,
    size,
    ["#9b805c", "#776246", "#a38b66", "#6a573e", "#856c4e"],
    100,
    20,
    120,
    0.24,
  );
  speckle(
    g,
    size,
    ["#a58f6b", "#6f5d44", "#b19a72", "#5f4f3a", "#8f7a57"],
    6000,
    1.3,
    0.42,
  );

  // Dry straw, twigs and tiny green weeds.
  for (let i = 0; i < 120; i++) {
    const x = Math.random() * size;
    const y = Math.random() * size;
    g.strokeStyle = Math.random() < 0.3 ? "rgba(86,102,48,0.5)" : "rgba(190,164,104,0.45)";
    g.lineWidth = 1 + Math.random();
    g.beginPath();
    g.moveTo(x, y);
    g.lineTo(x + (Math.random() - 0.5) * 18, y - 2 - Math.random() * 9);
    g.stroke();
  }
  mottle(g, size, ["#5d4c36", "#726047"], 26, 18, 64, 0.2);
  for (let i = 0; i < 14; i++) {
    drawCrack(
      g,
      Math.random() * size,
      Math.random() * size,
      16 + Math.random() * 60,
      "rgba(55,43,30,0.22)",
    );
  }
  speckle(g, size, ["#b9b2a0", "#857c69"], 700, 1.0, 0.35);

  return texOf(canvas, 5, 22, anisotropy);
}

// — wall textures ——————————————————————————————————————————

function makePlasterCanvas(
  base: string,
  stain: string,
  peel: string,
  seed: number,
  anisotropy: number,
): THREE.CanvasTexture {
  const size = 512;
  const { canvas, g } = makeCanvas(size);
  const rng = mulberry32(seed);
  g.fillStyle = base;
  g.fillRect(0, 0, size, size);

  mottle(g, size, [base, stain, "#ffffff", "#8c765a"], 75, 16, 100, 0.19);
  speckle(
    g,
    size,
    [stain, "#ffffff", "#7f6b52", "#a99576"],
    3200,
    2.4,
  );

  // Damp rising from the ground.
  const damp = g.createLinearGradient(0, size * 0.58, 0, size);
  damp.addColorStop(0, "rgba(48,42,32,0)");
  damp.addColorStop(0.72, "rgba(48,42,32,0.2)");
  damp.addColorStop(1, "rgba(38,32,24,0.48)");
  g.fillStyle = damp;
  g.fillRect(0, size * 0.58, size, size * 0.42);

  // Peeling patches expose brick beneath.
  for (let i = 0; i < 5 + ((rng() * 4) | 0); i++) {
    const cx = rng() * size;
    const cy = rng() * size;
    const rx = 18 + rng() * 54;
    const ry = 12 + rng() * 40;
    g.beginPath();
    for (let k = 0; k < 12; k++) {
      const a = (k / 12) * Math.PI * 2;
      const wob = 0.65 + rng() * 0.55;
      const px = cx + Math.cos(a) * rx * wob;
      const py = cy + Math.sin(a) * ry * wob;
      if (k === 0) g.moveTo(px, py);
      else g.lineTo(px, py);
    }
    g.closePath();
    g.fillStyle = peel;
    g.globalAlpha = 0.82;
    g.fill();
    g.globalAlpha = 1;
    g.strokeStyle = "rgba(60,48,36,0.35)";
    g.lineWidth = 1.4;
    g.stroke();

    g.save();
    g.beginPath();
    g.rect(cx - rx, cy - ry, rx * 2, ry * 2);
    g.clip();
    g.strokeStyle = "rgba(225,204,166,0.35)";
    g.lineWidth = 1;
    for (let y = cy - ry; y < cy + ry; y += 8) {
      g.beginPath();
      g.moveTo(cx - rx, y);
      g.lineTo(cx + rx, y);
      g.stroke();
    }
    g.restore();
  }

  for (let i = 0; i < 9; i++) {
    drawCrack(
      g,
      rng() * size,
      rng() * size,
      24 + rng() * 90,
      "rgba(56,44,32,0.34)",
    );
  }

  // Faded lime drips.
  for (let i = 0; i < 14; i++) {
    const x = rng() * size;
    const y = rng() * size * 0.6;
    const h = 22 + rng() * 110;
    const grad = g.createLinearGradient(0, y, 0, y + h);
    grad.addColorStop(0, "rgba(255,255,255,0.2)");
    grad.addColorStop(1, "rgba(255,255,255,0)");
    g.fillStyle = grad;
    g.fillRect(x, y, 2 + rng() * 5, h);
  }

  return texOf(canvas, 2, 2, anisotropy);
}

function makeBrickCanvas(anisotropy: number): THREE.CanvasTexture {
  const size = 512;
  const { canvas, g } = makeCanvas(size);
  g.fillStyle = "#9b8c76";
  g.fillRect(0, 0, size, size);
  const bw = 62;
  const bh = 26;
  const mortar = 5;
  const palette = ["#8f4c37", "#a35a41", "#7d4030", "#99553d", "#864732", "#ad6749"];
  for (let row = 0; row * bh < size + bh; row++) {
    const offset = row % 2 === 0 ? 0 : -bw / 2;
    for (let col = -1; col * bw < size + bw; col++) {
      const x = col * bw + offset + mortar / 2;
      const y = row * bh + mortar / 2;
      g.fillStyle = palette[(Math.random() * palette.length) | 0];
      g.fillRect(x, y, bw - mortar, bh - mortar + 1);
      g.fillStyle = "rgba(255,220,180,0.07)";
      g.fillRect(x + 2, y + 2, bw - mortar - 4, 2);
      g.fillStyle = "rgba(35,20,14,0.16)";
      g.fillRect(x + 1, y + bh - mortar - 2, bw - mortar - 2, 2);
    }
  }
  mottle(g, size, ["#5c3a2b", "#8d795f", "#c4a47e"], 44, 14, 84, 0.17);
  speckle(g, size, ["#5d3727", "#b58c65", "#3f2b21"], 2600, 2.2);
  for (let i = 0; i < 12; i++) {
    drawCrack(
      g,
      Math.random() * size,
      Math.random() * size,
      20 + Math.random() * 80,
      "rgba(40,28,20,0.36)",
    );
  }
  return texOf(canvas, 2, 2, anisotropy);
}

function makeConcreteCanvas(anisotropy: number): THREE.CanvasTexture {
  const size = 512;
  const { canvas, g } = makeCanvas(size);
  g.fillStyle = "#a8a398";
  g.fillRect(0, 0, size, size);
  mottle(g, size, ["#b9b4a8", "#8e8a80", "#7b786f", "#c6c0b1"], 90, 16, 100, 0.2);
  speckle(g, size, ["#c9c3b4", "#8a867b", "#6e6b62"], 6200, 2.5);
  for (let i = 0; i < 20; i++) {
    drawCrack(
      g,
      Math.random() * size,
      Math.random() * size,
      18 + Math.random() * 100,
      "rgba(64,62,56,0.3)",
    );
  }
  const damp = g.createLinearGradient(0, size * 0.66, 0, size);
  damp.addColorStop(0, "rgba(55,54,48,0)");
  damp.addColorStop(1, "rgba(55,54,48,0.36)");
  g.fillStyle = damp;
  g.fillRect(0, size * 0.66, size, size * 0.34);
  mottle(g, size, ["#5f5c54", "#7a7568"], 18, 20, 74, 0.16);
  return texOf(canvas, 2, 2, anisotropy);
}

function makeWoodCanvas(anisotropy: number): THREE.CanvasTexture {
  const size = 512;
  const { canvas, g } = makeCanvas(size);
  g.fillStyle = "#724b2d";
  g.fillRect(0, 0, size, size);
  for (let x = 0; x < size; x += 72) {
    const shade = ["#7d5434", "#6a4428", "#875c39", "#5f3d24"][(Math.random() * 4) | 0];
    g.fillStyle = shade;
    g.fillRect(x, 0, 68, size);
    g.fillStyle = "rgba(40,24,12,0.35)";
    g.fillRect(x + 68, 0, 4, size);
    for (let i = 0; i < 20; i++) {
      g.strokeStyle = "rgba(46,28,14,0.16)";
      g.lineWidth = 1;
      g.beginPath();
      const gx = x + 6 + Math.random() * 56;
      g.moveTo(gx, 0);
      g.bezierCurveTo(
        gx + (Math.random() - 0.5) * 8,
        size * 0.3,
        gx + (Math.random() - 0.5) * 9,
        size * 0.66,
        gx + (Math.random() - 0.5) * 7,
        size,
      );
      g.stroke();
    }
  }
  mottle(g, size, ["#4f331e", "#9b7046"], 26, 12, 54, 0.14);
  speckle(g, size, ["#3f2816", "#a1764c"], 1500, 2);
  return texOf(canvas, 1, 2, anisotropy);
}

function makeTinCanvas(anisotropy: number): THREE.CanvasTexture {
  const size = 512;
  const { canvas, g } = makeCanvas(size);
  g.fillStyle = "#8d8e86";
  g.fillRect(0, 0, size, size);
  for (let x = 0; x < size; x += 14) {
    g.fillStyle = x % 28 === 0 ? "rgba(255,255,255,0.1)" : "rgba(40,40,38,0.10)";
    g.fillRect(x, 0, 7, size);
  }
  mottle(g, size, ["#6f716b", "#a7a79d", "#8d5b3c", "#60402d"], 46, 12, 70, 0.18);
  for (let i = 0; i < 26; i++) {
    const x = Math.random() * size;
    const y = Math.random() * size * 0.5;
    const h = 20 + Math.random() * 180;
    const grad = g.createLinearGradient(0, y, 0, y + h);
    grad.addColorStop(0, "rgba(112,54,30,0.34)");
    grad.addColorStop(1, "rgba(112,54,30,0)");
    g.fillStyle = grad;
    g.fillRect(x, y, 1 + Math.random() * 5, h);
  }
  speckle(g, size, ["#b0b0a5", "#5e3f2d", "#77796f"], 2400, 2);
  return texOf(canvas, 3, 1, anisotropy);
}

function makeStrawCanvas(anisotropy: number): THREE.CanvasTexture {
  const size = 256;
  const { canvas, g } = makeCanvas(size);
  g.fillStyle = "#b69552";
  g.fillRect(0, 0, size, size);
  for (let i = 0; i < 2600; i++) {
    g.strokeStyle = [
      "rgba(218,192,122,0.6)",
      "rgba(150,118,58,0.6)",
      "rgba(236,211,150,0.45)",
      "rgba(108,82,38,0.5)",
    ][(Math.random() * 4) | 0];
    g.lineWidth = 0.6 + Math.random() * 1.2;
    const x = Math.random() * size;
    const y = Math.random() * size;
    g.beginPath();
    g.moveTo(x, y);
    g.lineTo(x + (Math.random() - 0.5) * 26, y + (Math.random() - 0.5) * 10);
    g.stroke();
  }
  return texOf(canvas, 2, 2, anisotropy);
}

function makeSignTexture(
  hindi: string,
  latin: string,
  bg: string,
  fg: string,
): THREE.CanvasTexture {
  const { canvas, g } = makeCanvas(512, 192);
  g.fillStyle = bg;
  g.fillRect(0, 0, 512, 192);
  g.strokeStyle = fg;
  g.lineWidth = 9;
  g.strokeRect(13, 13, 486, 166);
  g.fillStyle = fg;
  g.textAlign = "center";
  g.textBaseline = "middle";
  g.font =
    'bold 80px "Kohinoor Devanagari", "Noto Sans Devanagari", "Mangal", "Nirmala UI", serif';
  g.fillText(hindi, 256, 82);
  g.font = "bold 22px ui-monospace, Menlo, monospace";
  g.fillText(latin, 256, 151);
  // Sun fade, grime, nail heads.
  mottle(g, 512, ["#3e2c1c", "#f6e7c6"], 18, 6, 48, 0.08);
  for (let i = 0; i < 12; i++) {
    g.fillStyle = "rgba(60,45,30,0.22)";
    g.fillRect(Math.random() * 512, Math.random() * 192, 1 + Math.random() * 20, 1 + Math.random() * 5);
  }
  for (const [x, y] of [
    [30, 30],
    [482, 30],
    [30, 162],
    [482, 162],
  ]) {
    g.fillStyle = "rgba(35,32,28,0.55)";
    g.beginPath();
    g.arc(x, y, 5, 0, Math.PI * 2);
    g.fill();
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

function makeContactTexture(): THREE.CanvasTexture {
  const size = 128;
  const { canvas, g } = makeCanvas(size);
  const grad = g.createRadialGradient(64, 64, 4, 64, 64, 62);
  grad.addColorStop(0, "rgba(20,14,9,0.5)");
  grad.addColorStop(0.55, "rgba(20,14,9,0.26)");
  grad.addColorStop(1, "rgba(20,14,9,0)");
  g.fillStyle = grad;
  g.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeSoftTexture(
  size: number,
  stops: [number, string][],
): THREE.CanvasTexture {
  const { canvas, g } = makeCanvas(size);
  const grad = g.createRadialGradient(
    size / 2,
    size / 2,
    2,
    size / 2,
    size / 2,
    size / 2 - 2,
  );
  for (const [at, color] of stops) grad.addColorStop(at, color);
  g.fillStyle = grad;
  g.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeCloudTexture(): THREE.CanvasTexture {
  const size = 256;
  const { canvas, g } = makeCanvas(size);
  g.clearRect(0, 0, size, size);
  for (let i = 0; i < 28; i++) {
    const x = 30 + Math.random() * (size - 60);
    const y = 50 + Math.random() * 130;
    const r = 18 + Math.random() * 44;
    const grad = g.createRadialGradient(x, y, 0, x, y, r);
    grad.addColorStop(0, "rgba(255,255,255,0.22)");
    grad.addColorStop(1, "rgba(255,255,255,0)");
    g.fillStyle = grad;
    g.fillRect(x - r, y - r, r * 2, r * 2);
  }
  return texOf(canvas);
}

// — shared materials ——————————————————————————————————————

interface VillageMaterials {
  roadTex: THREE.CanvasTexture;
  dirtTex: THREE.CanvasTexture;
  road: THREE.MeshStandardMaterial;
  dirt: THREE.MeshStandardMaterial;
  puddle: THREE.MeshStandardMaterial;
  gutter: THREE.MeshStandardMaterial;
  wetMud: THREE.MeshStandardMaterial;
  gravel: THREE.MeshStandardMaterial;
  crack: THREE.MeshStandardMaterial;
  contact: THREE.MeshBasicMaterial;
  lime: THREE.MeshStandardMaterial;
  ochre: THREE.MeshStandardMaterial;
  rose: THREE.MeshStandardMaterial;
  bluewash: THREE.MeshStandardMaterial;
  mudWall: THREE.MeshStandardMaterial;
  brick: THREE.MeshStandardMaterial;
  concreteWall: THREE.MeshStandardMaterial;
  concrete: THREE.MeshStandardMaterial;
  wood: THREE.MeshStandardMaterial;
  woodDark: THREE.MeshStandardMaterial;
  tin: THREE.MeshStandardMaterial;
  rustTin: THREE.MeshStandardMaterial;
  metal: THREE.MeshStandardMaterial;
  darkMetal: THREE.MeshStandardMaterial;
  glass: THREE.MeshStandardMaterial;
  appliance: THREE.MeshStandardMaterial;
  blackTank: THREE.MeshStandardMaterial;
  yellowTank: THREE.MeshStandardMaterial;
  clothRed: THREE.MeshStandardMaterial;
  clothGold: THREE.MeshStandardMaterial;
  clothTeal: THREE.MeshStandardMaterial;
  clothBlue: THREE.MeshStandardMaterial;
  clothWhite: THREE.MeshStandardMaterial;
  clothPink: THREE.MeshStandardMaterial;
  plasticRed: THREE.MeshStandardMaterial;
  plasticBlue: THREE.MeshStandardMaterial;
  terracotta: THREE.MeshStandardMaterial;
  brass: THREE.MeshStandardMaterial;
  straw: THREE.MeshStandardMaterial;
  paper: THREE.MeshStandardMaterial;
  leaf1: THREE.MeshStandardMaterial;
  leaf2: THREE.MeshStandardMaterial;
  leaf3: THREE.MeshStandardMaterial;
  trunk: THREE.MeshStandardMaterial;
  cowHide: THREE.MeshStandardMaterial;
  cowSpot: THREE.MeshStandardMaterial;
  cowHorn: THREE.MeshStandardMaterial;
  cowPink: THREE.MeshStandardMaterial;
  buffalo: THREE.MeshStandardMaterial;
  goat: THREE.MeshStandardMaterial;
  dog: THREE.MeshStandardMaterial;
  produceGreen: THREE.MeshStandardMaterial;
  produceOrange: THREE.MeshStandardMaterial;
  produceRed: THREE.MeshStandardMaterial;
  bulb: THREE.MeshStandardMaterial;
  signs: THREE.MeshStandardMaterial[];
  wire: THREE.LineBasicMaterial;
}

function makeStandard(
  options: THREE.MeshStandardMaterialParameters,
): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial(options);
}

function createMaterials(anisotropy: number): VillageMaterials {
  const roadTex = makeRoadCanvas(anisotropy);
  const dirtTex = makeDirtCanvas(anisotropy);
  const limeTex = makePlasterCanvas("#d8c8a5", "#9c855f", "#a05c3e", 11, anisotropy);
  const ochreTex = makePlasterCanvas("#c9a56b", "#8a6a42", "#93543a", 29, anisotropy);
  const roseTex = makePlasterCanvas("#c18e7b", "#8a5a4b", "#844b37", 47, anisotropy);
  const blueTex = makePlasterCanvas("#93a8a2", "#5f726c", "#955b43", 71, anisotropy);
  const mudTex = makePlasterCanvas("#a7865f", "#6d5438", "#7d5134", 89, anisotropy);
  const brickTex = makeBrickCanvas(anisotropy);
  const concreteTex = makeConcreteCanvas(anisotropy);
  const woodTex = makeWoodCanvas(anisotropy);
  const tinTex = makeTinCanvas(anisotropy);
  const strawTex = makeStrawCanvas(anisotropy);

  const road = makeStandard({
    map: roadTex,
    bumpMap: bumpOf(roadTex),
    bumpScale: 0.055,
    roughness: 0.94,
    metalness: 0.02,
    color: 0xffffff,
  });
  const dirt = makeStandard({
    map: dirtTex,
    bumpMap: bumpOf(dirtTex),
    bumpScale: 0.06,
    roughness: 0.98,
    metalness: 0,
  });

  const wall = (
    tex: THREE.CanvasTexture,
    roughness = 0.94,
  ): THREE.MeshStandardMaterial =>
    makeStandard({
      map: tex,
      bumpMap: bumpOf(tex),
      bumpScale: 0.065,
      roughness,
      metalness: 0,
    });

  const cloth = (color: number, roughness = 0.92): THREE.MeshStandardMaterial =>
    makeStandard({ color, roughness, metalness: 0 });

  const contact = new THREE.MeshBasicMaterial({
    map: makeContactTexture(),
    transparent: true,
    opacity: 0.9,
    depthWrite: false,
    color: 0xffffff,
  });

  const signs = [
    makeStandard({ map: makeSignTexture("चाय", "CHAI", "#d7a62c", "#7d1e12"), roughness: 0.82 }),
    makeStandard({ map: makeSignTexture("समोसा", "SAMOSA", "#b83a27", "#ffe8b2"), roughness: 0.84 }),
    makeStandard({ map: makeSignTexture("किराना", "KIRANA", "#2f6d98", "#f4e6c8"), roughness: 0.82 }),
    makeStandard({ map: makeSignTexture("सब्ज़ी", "SABZI", "#3e793c", "#f2e2b1"), roughness: 0.84 }),
    makeStandard({ map: makeSignTexture("पान", "PAAN", "#772c5d", "#ffe7bd"), roughness: 0.8 }),
    makeStandard({ map: makeSignTexture("मिठाई", "MITHAI", "#bb5e20", "#fbe6b5"), roughness: 0.82 }),
  ];

  return {
    roadTex,
    dirtTex,
    road,
    dirt,
    puddle: makeStandard({
      color: 0x5a5c52,
      roughness: 0.08,
      metalness: 0.72,
      transparent: true,
      opacity: 0.72,
      depthWrite: false,
      envMapIntensity: 1.4,
    }),
    gutter: makeStandard({ color: 0x30382f, roughness: 0.38, metalness: 0.25 }),
    wetMud: makeStandard({ color: 0x42372a, roughness: 0.58, metalness: 0.04 }),
    gravel: makeStandard({ color: 0x8f8677, roughness: 0.96 }),
    crack: makeStandard({ color: 0x33291f, roughness: 0.98 }),
    contact,
    lime: wall(limeTex),
    ochre: wall(ochreTex),
    rose: wall(roseTex),
    bluewash: wall(blueTex),
    mudWall: wall(mudTex),
    brick: wall(brickTex, 0.96),
    concreteWall: wall(concreteTex, 0.97),
    concrete: makeStandard({
      map: concreteTex,
      bumpMap: bumpOf(concreteTex),
      bumpScale: 0.04,
      roughness: 0.96,
      metalness: 0.02,
    }),
    wood: makeStandard({
      map: woodTex,
      bumpMap: bumpOf(woodTex),
      bumpScale: 0.03,
      roughness: 0.82,
    }),
    woodDark: makeStandard({ color: 0x4a2f1c, roughness: 0.9 }),
    tin: makeStandard({
      map: tinTex,
      bumpMap: bumpOf(tinTex),
      bumpScale: 0.02,
      roughness: 0.56,
      metalness: 0.38,
    }),
    rustTin: makeStandard({ color: 0x8a5636, roughness: 0.78, metalness: 0.28 }),
    metal: makeStandard({ color: 0x7c8080, roughness: 0.46, metalness: 0.62 }),
    darkMetal: makeStandard({ color: 0x272827, roughness: 0.58, metalness: 0.5 }),
    glass: makeStandard({ color: 0x1d2424, roughness: 0.14, metalness: 0.35 }),
    appliance: makeStandard({ color: 0xc8c6bc, roughness: 0.5, metalness: 0.16 }),
    blackTank: makeStandard({ color: 0x1b1d1e, roughness: 0.62 }),
    yellowTank: makeStandard({ color: 0xcaa22d, roughness: 0.66 }),
    clothRed: cloth(0xb5373a),
    clothGold: cloth(0xd1962c),
    clothTeal: cloth(0x2a8d88),
    clothBlue: cloth(0x385d9e),
    clothWhite: cloth(0xeee5d2),
    clothPink: cloth(0xc45c83),
    plasticRed: cloth(0xb5372f, 0.72),
    plasticBlue: cloth(0x2f5e98, 0.72),
    terracotta: makeStandard({ color: 0xae5c38, roughness: 0.9 }),
    brass: makeStandard({ color: 0xc99a43, roughness: 0.34, metalness: 0.72 }),
    straw: makeStandard({
      map: strawTex,
      bumpMap: bumpOf(strawTex),
      bumpScale: 0.08,
      roughness: 1,
    }),
    paper: makeStandard({ color: 0xe8dcc0, roughness: 0.96 }),
    leaf1: cloth(0x3e6f32, 0.94),
    leaf2: cloth(0x527f36, 0.94),
    leaf3: cloth(0x2f5b2c, 0.95),
    trunk: makeStandard({ color: 0x5c4730, roughness: 0.96 }),
    cowHide: makeStandard({ color: 0xd8c9ac, roughness: 0.94 }),
    cowSpot: makeStandard({ color: 0x69503b, roughness: 0.95 }),
    cowHorn: makeStandard({ color: 0xd9c896, roughness: 0.58 }),
    cowPink: makeStandard({ color: 0xbe8178, roughness: 0.86 }),
    buffalo: makeStandard({ color: 0x3f4142, roughness: 0.92 }),
    goat: makeStandard({ color: 0xb9a684, roughness: 0.94 }),
    dog: makeStandard({ color: 0x9f7d55, roughness: 0.94 }),
    produceGreen: makeStandard({ color: 0x5a8b34, roughness: 0.78 }),
    produceOrange: makeStandard({ color: 0xd17725, roughness: 0.76 }),
    produceRed: makeStandard({ color: 0xa9312c, roughness: 0.76 }),
    bulb: makeStandard({
      color: 0xffe4a8,
      emissive: 0xffb347,
      emissiveIntensity: 1.6,
      roughness: 0.3,
    }),
    signs,
    wire: new THREE.LineBasicMaterial({
      color: 0x1c1b19,
      transparent: true,
      opacity: 0.85,
    }),
  };
}

// — batched geometry ———————————————————————————————————————

type Batch = Map<THREE.Material, THREE.BufferGeometry[]>;

const UNIT_BOX = new THREE.BoxGeometry(1, 1, 1);
const UNIT_CYL = new THREE.CylinderGeometry(1, 1, 1, 12);
const UNIT_SPHERE = new THREE.SphereGeometry(1, 12, 9);
const UNIT_CONE = new THREE.ConeGeometry(1, 1, 10);
const UNIT_PLANE = new THREE.PlaneGeometry(1, 1);
const UNIT_TORUS = new THREE.TorusGeometry(1, 0.08, 6, 16);

const _pos = new THREE.Vector3();
const _scale = new THREE.Vector3();
const _quat = new THREE.Quaternion();
const _euler = new THREE.Euler();
const _matrix = new THREE.Matrix4();

function batchPart(
  batch: Batch,
  material: THREE.Material,
  geometry: THREE.BufferGeometry,
  x: number,
  y: number,
  z: number,
  sx = 1,
  sy = 1,
  sz = 1,
  rx = 0,
  ry = 0,
  rz = 0,
): void {
  const geo = geometry.clone();
  _euler.set(rx, ry, rz);
  _quat.setFromEuler(_euler);
  _pos.set(x, y, z);
  _scale.set(sx, sy, sz);
  _matrix.compose(_pos, _quat, _scale);
  geo.applyMatrix4(_matrix);
  const list = batch.get(material);
  if (list) list.push(geo);
  else batch.set(material, [geo]);
}

function batchBox(
  batch: Batch,
  material: THREE.Material,
  w: number,
  h: number,
  d: number,
  x: number,
  y: number,
  z: number,
  rx = 0,
  ry = 0,
  rz = 0,
): void {
  batchPart(batch, material, UNIT_BOX, x, y, z, w, h, d, rx, ry, rz);
}

function batchCyl(
  batch: Batch,
  material: THREE.Material,
  radius: number,
  height: number,
  x: number,
  y: number,
  z: number,
  rx = 0,
  rz = 0,
): void {
  batchPart(batch, material, UNIT_CYL, x, y, z, radius, height, radius, rx, 0, rz);
}

function batchSphere(
  batch: Batch,
  material: THREE.Material,
  rx: number,
  ry: number,
  rz: number,
  x: number,
  y: number,
  z: number,
): void {
  batchPart(batch, material, UNIT_SPHERE, x, y, z, rx, ry, rz);
}

function batchCone(
  batch: Batch,
  material: THREE.Material,
  radius: number,
  height: number,
  x: number,
  y: number,
  z: number,
  rx = 0,
  rz = 0,
): void {
  batchPart(batch, material, UNIT_CONE, x, y, z, radius, height, radius, rx, 0, rz);
}

function batchShadow(
  batch: Batch,
  material: THREE.Material,
  x: number,
  z: number,
  w: number,
  d: number,
): void {
  batchPart(batch, material, UNIT_PLANE, x, 0.048, z, w, d, 1, -Math.PI / 2, 0, 0);
}

function batchSign(
  batch: Batch,
  material: THREE.Material,
  side: number,
  x: number,
  y: number,
  z: number,
  w: number,
  h: number,
): void {
  batchPart(
    batch,
    material,
    UNIT_PLANE,
    x,
    y,
    z,
    w,
    h,
    1,
    0,
    side > 0 ? -Math.PI / 2 : Math.PI / 2,
    0,
  );
}

function flushBatch(batch: Batch, group: THREE.Group): void {
  for (const [material, geometries] of batch) {
    const merged = mergeGeometries(geometries, false);
    for (const geo of geometries) geo.dispose();
    if (!merged) continue;
    const mesh = new THREE.Mesh(merged, material);
    mesh.castShadow = !material.transparent;
    mesh.receiveShadow = !material.transparent;
    group.add(mesh);
  }
  batch.clear();
}

function makeBlobGeometry(seed: number): THREE.BufferGeometry {
  const rng = mulberry32(seed);
  const geo = new THREE.CircleGeometry(1, 11);
  const pos = geo.attributes.position as THREE.BufferAttribute;
  for (let i = 1; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const k = 0.72 + rng() * 0.38;
    pos.setXY(i, x * k, y * k);
  }
  pos.needsUpdate = true;
  geo.computeVertexNormals();
  return geo;
}

// — village ———————————————————————————————————————————————

export class Village {
  readonly eras = VILLAGE_ERAS;

  private readonly root = new THREE.Group();
  private readonly scene: THREE.Scene;
  private readonly renderer: THREE.WebGLRenderer;
  private readonly camera: THREE.PerspectiveCamera;
  private readonly m: VillageMaterials;
  private readonly fog: THREE.Fog;
  private sky!: THREE.Mesh;
  private readonly skyUniforms = {
    topColor: { value: new THREE.Color() },
    bottomColor: { value: new THREE.Color() },
    sunColor: { value: new THREE.Color() },
    sunDir: { value: new THREE.Vector3(0.45, 0.7, -0.55).normalize() },
  };
  private hemi!: THREE.HemisphereLight;
  private sun!: THREE.DirectionalLight;
  private ambient!: THREE.AmbientLight;
  private readonly lightTarget = new THREE.Object3D();
  private sunSprite!: THREE.Sprite;
  private lampGlowMat!: THREE.SpriteMaterial;
  private cloudMat!: THREE.SpriteMaterial;
  private readonly clouds: THREE.Sprite[] = [];
  private readonly segments: THREE.Group[] = [];
  private readonly blobs: THREE.BufferGeometry[];
  private readonly wallMats: THREE.MeshStandardMaterial[];
  private dust!: THREE.Points;
  private dustMat!: THREE.PointsMaterial;
  private dustPos!: Float32Array;
  private rain!: THREE.LineSegments;
  private rainMat!: THREE.LineBasicMaterial;
  private rainTops!: Float32Array;
  private rainLens!: Float32Array;
  private rainPos!: Float32Array;
  private readonly pmrem: THREE.PMREMGenerator;
  private readonly envCache = new Map<number, THREE.Texture>();
  private readonly envTargets: THREE.WebGLRenderTarget[] = [];
  private targetEra = VILLAGE_ERAS[0];
  private wetness = 0;
  private elapsed = 0;

  constructor(
    scene: THREE.Scene,
    renderer: THREE.WebGLRenderer,
    camera: THREE.PerspectiveCamera,
  ) {
    this.scene = scene;
    this.renderer = renderer;
    this.camera = camera;
    const anisotropy = renderer.capabilities.getMaxAnisotropy();
    this.m = createMaterials(anisotropy);
    this.wallMats = [
      this.m.lime,
      this.m.ochre,
      this.m.rose,
      this.m.bluewash,
      this.m.mudWall,
    ];
    this.blobs = [makeBlobGeometry(7), makeBlobGeometry(23), makeBlobGeometry(51), makeBlobGeometry(83)];

    this.root.name = "village";
    scene.add(this.root);

    this.lampGlowMat = new THREE.SpriteMaterial({
      map: makeSoftTexture(64, [
        [0, "rgba(255,244,210,1)"],
        [0.25, "rgba(255,186,92,0.68)"],
        [1, "rgba(255,130,30,0)"],
      ]),
      color: 0xffcf7a,
      transparent: true,
      opacity: 0.06,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });

    this.fog = new THREE.Fog(0xc9ad83, 32, 150);
    scene.fog = this.fog;

    this.setupGround();
    this.setupSky();
    this.setupLights();
    this.setupWeather();
    this.pmrem = new THREE.PMREMGenerator(renderer);

    for (let i = 0; i < SEGMENT_COUNT; i++) {
      this.addSegment(i);
    }

    scene.environmentIntensity = 0.9;
    this.setEra(0, true);
  }

  private setupGround(): void {
    const dirt = new THREE.Mesh(
      new THREE.PlaneGeometry(GROUND_WIDTH, GROUND_PLANE_LENGTH),
      this.m.dirt,
    );
    dirt.rotation.x = -Math.PI / 2;
    dirt.position.set(0, -0.006, -220);
    dirt.receiveShadow = true;
    this.root.add(dirt);

    const road = new THREE.Mesh(
      new THREE.PlaneGeometry(ROAD_WIDTH, ROAD_PLANE_LENGTH),
      this.m.road,
    );
    road.rotation.x = -Math.PI / 2;
    road.position.set(0, 0.02, -200);
    road.receiveShadow = true;
    this.root.add(road);
  }

  private setupSky(): void {
    const sky = new THREE.Mesh(
      new THREE.SphereGeometry(280, 32, 20),
      new THREE.ShaderMaterial({
        uniforms: this.skyUniforms,
        side: THREE.BackSide,
        depthWrite: false,
        vertexShader: /* glsl */ `
          varying vec3 vDir;
          void main() {
            vDir = position;
            gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
          }
        `,
        fragmentShader: /* glsl */ `
          uniform vec3 topColor;
          uniform vec3 bottomColor;
          uniform vec3 sunColor;
          uniform vec3 sunDir;
          varying vec3 vDir;
          void main() {
            vec3 dir = normalize(vDir);
            float h = clamp(dir.y, -1.0, 1.0);
            float t = smoothstep(-0.06, 0.58, h);
            vec3 col = mix(bottomColor, topColor, t);
            float sd = max(dot(dir, normalize(sunDir)), 0.0);
            col += sunColor * pow(sd, 420.0) * 1.35;
            col += sunColor * pow(sd, 9.0) * 0.105;
            gl_FragColor = vec4(col, 1.0);
          }
        `,
      }),
    );
    this.sky = sky;
    sky.frustumCulled = false;
    this.root.add(sky);

    this.cloudMat = new THREE.SpriteMaterial({
      map: makeCloudTexture(),
      color: 0xf5ead4,
      transparent: true,
      opacity: 0.5,
      depthWrite: false,
      fog: false,
    });
    const cloudData: [number, number, number, number, number][] = [
      [-78, 42, -168, 102, 34],
      [56, 50, -185, 124, 40],
      [-8, 64, -196, 112, 34],
      [-132, 34, -148, 92, 30],
      [118, 38, -170, 96, 32],
      [24, 33, -140, 78, 26],
      [158, 50, -205, 130, 42],
    ];
    for (const [x, y, z, sx, sy] of cloudData) {
      const cloud = new THREE.Sprite(this.cloudMat);
      cloud.position.set(x, y, z);
      cloud.scale.set(sx, sy, 1);
      this.root.add(cloud);
      this.clouds.push(cloud);
    }

    this.sunSprite = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: makeSoftTexture(256, [
          [0, "rgba(255,255,245,1)"],
          [0.14, "rgba(255,238,190,0.95)"],
          [0.42, "rgba(255,175,90,0.35)"],
          [1, "rgba(255,120,30,0)"],
        ]),
        color: 0xffe6b8,
        transparent: true,
        opacity: 0.55,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        fog: false,
      }),
    );
    this.sunSprite.scale.set(19, 19, 1);
    this.root.add(this.sunSprite);
  }

  private setupLights(): void {
    this.hemi = new THREE.HemisphereLight(0xbed8e6, 0x6a5138, 0.9);
    this.root.add(this.hemi);

    this.sun = new THREE.DirectionalLight(0xffdfad, 2.75);
    this.sun.position.set(18, 28, -14);
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(2048, 2048);
    this.sun.shadow.camera.left = -24;
    this.sun.shadow.camera.right = 24;
    this.sun.shadow.camera.top = 34;
    this.sun.shadow.camera.bottom = -34;
    this.sun.shadow.camera.near = 1;
    this.sun.shadow.camera.far = 110;
    this.sun.shadow.bias = -0.00025;
    this.sun.shadow.normalBias = 0.035;
    this.sun.shadow.camera.updateProjectionMatrix();
    this.lightTarget.position.set(0, 0, -12);
    this.root.add(this.lightTarget);
    this.sun.target = this.lightTarget;
    this.root.add(this.sun);

    this.ambient = new THREE.AmbientLight(0x5a4a38, 0.3);
    this.root.add(this.ambient);
  }

  private setupWeather(): void {
    const dustCount = 440;
    this.dustPos = new Float32Array(dustCount * 3);
    for (let i = 0; i < dustCount; i++) {
      this.dustPos[i * 3] = (Math.random() - 0.5) * 68;
      this.dustPos[i * 3 + 1] = 0.3 + Math.random() * 13;
      this.dustPos[i * 3 + 2] = 12 - Math.random() * 128;
    }
    const dustGeo = new THREE.BufferGeometry();
    dustGeo.setAttribute("position", new THREE.BufferAttribute(this.dustPos, 3));
    this.dustMat = new THREE.PointsMaterial({
      map: makeSoftTexture(64, [
        [0, "rgba(255,236,196,0.9)"],
        [0.45, "rgba(255,220,160,0.35)"],
        [1, "rgba(255,210,140,0)"],
      ]),
      color: 0xffe3b0,
      size: 0.11,
      transparent: true,
      opacity: 0.5,
      depthWrite: false,
      sizeAttenuation: true,
    });
    this.dust = new THREE.Points(dustGeo, this.dustMat);
    this.dust.frustumCulled = false;
    this.root.add(this.dust);

    const rainCount = 760;
    this.rainTops = new Float32Array(rainCount * 3);
    this.rainLens = new Float32Array(rainCount);
    this.rainPos = new Float32Array(rainCount * 6);
    for (let i = 0; i < rainCount; i++) {
      this.rainTops[i * 3] = (Math.random() - 0.5) * 72;
      this.rainTops[i * 3 + 1] = 1 + Math.random() * 20;
      this.rainTops[i * 3 + 2] = 12 - Math.random() * 130;
      this.rainLens[i] = 0.35 + Math.random() * 0.8;
      const a = i * 6;
      this.rainPos[a] = this.rainTops[i * 3];
      this.rainPos[a + 1] = this.rainTops[i * 3 + 1];
      this.rainPos[a + 2] = this.rainTops[i * 3 + 2];
      this.rainPos[a + 3] = this.rainTops[i * 3] + 0.16;
      this.rainPos[a + 4] = this.rainTops[i * 3 + 1] - this.rainLens[i];
      this.rainPos[a + 5] = this.rainTops[i * 3 + 2];
    }
    const rainGeo = new THREE.BufferGeometry();
    rainGeo.setAttribute("position", new THREE.BufferAttribute(this.rainPos, 3));
    this.rainMat = new THREE.LineBasicMaterial({
      color: 0xb9c7c9,
      transparent: true,
      opacity: 0,
      depthWrite: false,
    });
    this.rain = new THREE.LineSegments(rainGeo, this.rainMat);
    this.rain.frustumCulled = false;
    this.rain.visible = false;
    this.root.add(this.rain);
  }

  setEra(index: number, instant = false): void {
    const next = ((index % this.eras.length) + this.eras.length) % this.eras.length;
    this.targetEra = this.eras[next];
    this.scene.environment = this.getEnvMap(next);
    if (instant) this.blendEra(this.targetEra, 1);
  }

  private blendEra(era: VillageEra, k: number): void {
    this.fog.color.lerp(era.fog, k);
    this.fog.near += (era.fogNear - this.fog.near) * k;
    this.fog.far += (era.fogFar - this.fog.far) * k;
    this.skyUniforms.topColor.value.lerp(era.skyTop, k);
    this.skyUniforms.bottomColor.value.lerp(era.skyBottom, k);
    this.skyUniforms.sunColor.value.lerp(era.sunGlowColor, k);

    this.sun.position.lerp(era.sunPosition, k);
    this.sun.color.lerp(era.sunColor, k);
    this.sun.intensity += (era.sunIntensity - this.sun.intensity) * k;
    this.hemi.color.lerp(era.hemiSky, k);
    this.hemi.groundColor.lerp(era.hemiGround, k);
    this.hemi.intensity += (era.hemiIntensity - this.hemi.intensity) * k;
    this.ambient.color.lerp(era.ambientColor, k);
    this.ambient.intensity += (era.ambientIntensity - this.ambient.intensity) * k;
    this.renderer.toneMappingExposure +=
      (era.exposure - this.renderer.toneMappingExposure) * k;

    this.cloudMat.color.lerp(era.cloudColor, k);
    this.cloudMat.opacity += (era.cloudOpacity - this.cloudMat.opacity) * k;

    this.wetness += (era.wetness - this.wetness) * k;
    this.m.road.roughness = THREE.MathUtils.lerp(0.94, 0.46, this.wetness);
    this.m.road.metalness = this.wetness * 0.09;
    this.m.dirt.roughness = THREE.MathUtils.lerp(0.98, 0.62, this.wetness);
    this.m.dirt.metalness = this.wetness * 0.04;
    this.m.road.color.lerp(era.groundTint, k);
    this.m.dirt.color.lerp(era.groundTint, k);
    this.m.puddle.roughness = THREE.MathUtils.lerp(0.18, 0.035, this.wetness);
    this.m.puddle.color.lerp(era.puddleColor, k);
    this.m.puddle.opacity += (era.puddleOpacity - this.m.puddle.opacity) * k;
    this.m.wetMud.roughness = THREE.MathUtils.lerp(0.76, 0.34, this.wetness);
    this.m.wetMud.metalness = this.wetness * 0.12;

    this.dustMat.opacity += (era.dustOpacity - this.dustMat.opacity) * k;
    this.rainMat.opacity += (era.rainOpacity - this.rainMat.opacity) * k;
    this.dust.visible = this.dustMat.opacity > 0.015;
    this.rain.visible = this.rainMat.opacity > 0.015;

    this.lampGlowMat.opacity += (era.lampGlowOpacity - this.lampGlowMat.opacity) * k;
    this.m.bulb.emissiveIntensity +=
      (0.55 + era.lampGlowOpacity * 3.4 - this.m.bulb.emissiveIntensity) * k;

    this.sunSprite.material.color.lerp(era.sunGlowColor, k);
    this.sunSprite.material.opacity +=
      (era.sunGlowOpacity - this.sunSprite.material.opacity) * k;
    const glowScale = THREE.MathUtils.lerp(
      this.sunSprite.scale.x,
      era.sunGlowScale,
      k,
    );
    this.sunSprite.scale.set(glowScale, glowScale, 1);
    this.sunSprite.position
      .copy(this.sun.position)
      .normalize()
      .multiplyScalar(252);
  }

  private getEnvMap(index: number): THREE.Texture {
    const cached = this.envCache.get(index);
    if (cached) return cached;
    const era = this.eras[index];
    const { canvas, g } = makeCanvas(1024, 512);
    const grad = g.createLinearGradient(0, 0, 0, 512);
    grad.addColorStop(0, `#${era.skyTop.getHexString()}`);
    grad.addColorStop(0.46, `#${era.skyBottom.getHexString()}`);
    grad.addColorStop(0.53, "#b49a73");
    grad.addColorStop(1, "#5a4935");
    g.fillStyle = grad;
    g.fillRect(0, 0, 1024, 512);

    const dir = era.sunPosition.clone().normalize();
    const u = (Math.atan2(dir.x, dir.z) / (Math.PI * 2) + 0.5) * 1024;
    const v = (0.5 - Math.asin(Math.max(-1, Math.min(1, dir.y))) / Math.PI) * 512;
    g.globalCompositeOperation = "lighter";
    const glow = g.createRadialGradient(u, v, 2, u, v, 95);
    glow.addColorStop(0, "rgba(255,248,224,1)");
    glow.addColorStop(0.18, "rgba(255,213,150,0.72)");
    glow.addColorStop(1, "rgba(255,170,80,0)");
    g.fillStyle = glow;
    g.fillRect(u - 110, v - 110, 220, 220);
    g.globalCompositeOperation = "source-over";

    const cloud = `#${era.cloudColor.getHexString()}`;
    for (let i = 0; i < 20; i++) {
      const cx = Math.random() * 1024;
      const cy = 60 + Math.random() * 150;
      const r = 24 + Math.random() * 76;
      const cg = g.createRadialGradient(cx, cy, 0, cx, cy, r);
      cg.addColorStop(0, cloud);
      cg.addColorStop(1, "rgba(255,255,255,0)");
      g.globalAlpha = 0.16 + Math.random() * 0.18;
      g.fillStyle = cg;
      g.fillRect(cx - r, cy - r, r * 2, r * 2);
    }
    g.globalAlpha = 1;

    const tex = new THREE.CanvasTexture(canvas);
    tex.mapping = THREE.EquirectangularReflectionMapping;
    tex.colorSpace = THREE.SRGBColorSpace;
    const target = this.pmrem.fromEquirectangular(tex);
    tex.dispose();
    this.envTargets.push(target);
    this.envCache.set(index, target.texture);
    return target.texture;
  }

  update(dt: number, move: number): void {
    this.elapsed += dt;
    this.scrollWorld(move);
    this.blendEra(this.targetEra, 1 - Math.exp(-dt * 1.6));
    this.updateWeather(dt, move);

    this.sky.position.set(this.camera.position.x, 0, this.camera.position.z);
    this.skyUniforms.sunDir.value.copy(this.sun.position).normalize();
    this.sunSprite.position
      .copy(this.sun.position)
      .normalize()
      .multiplyScalar(252);
    for (const cloud of this.clouds) {
      cloud.position.x += dt * 0.32;
      if (cloud.position.x > 156) cloud.position.x -= 312;
    }
  }

  private scrollWorld(move: number): void {
    const roadTile = ROAD_PLANE_LENGTH / this.m.roadTex.repeat.y;
    const dirtTile = GROUND_PLANE_LENGTH / this.m.dirtTex.repeat.y;
    this.m.roadTex.offset.y =
      (this.m.roadTex.offset.y + move / roadTile) % 1;
    this.m.dirtTex.offset.y =
      (this.m.dirtTex.offset.y + move / dirtTile) % 1;

    for (const segment of this.segments) {
      segment.position.z += move;
      if (segment.position.z - SEGMENT_LENGTH > 12) {
        segment.position.z -= SEGMENT_COUNT * SEGMENT_LENGTH;
      }
    }
  }

  private updateWeather(dt: number, move: number): void {
    const dustPos = this.dustPos;
    for (let i = 0; i < dustPos.length / 3; i++) {
      const a = i * 3;
      dustPos[a] += Math.sin(this.elapsed * 0.7 + i) * dt * 0.05;
      dustPos[a + 1] += Math.cos(this.elapsed * 0.5 + i * 0.7) * dt * 0.035;
      dustPos[a + 2] += move * 0.28 + dt * 0.18;
      if (dustPos[a + 2] > 13) {
        dustPos[a + 2] -= 142;
        dustPos[a] = (Math.random() - 0.5) * 68;
        dustPos[a + 1] = 0.3 + Math.random() * 13;
      }
    }
    (this.dust.geometry.attributes.position as THREE.BufferAttribute).needsUpdate = true;

    if (this.rain.visible) {
      for (let i = 0; i < this.rainLens.length; i++) {
        const a = i * 3;
        this.rainTops[a + 1] -= (13 + (i % 5)) * dt;
        this.rainTops[a + 2] += move * 0.22;
        if (this.rainTops[a + 1] < -0.5) {
          this.rainTops[a] = (Math.random() - 0.5) * 72;
          this.rainTops[a + 1] = 15 + Math.random() * 7;
          this.rainTops[a + 2] = 13 - Math.random() * 132;
        }
        if (this.rainTops[a + 2] > 13) this.rainTops[a + 2] -= 145;
        const b = i * 6;
        this.rainPos[b] = this.rainTops[a];
        this.rainPos[b + 1] = this.rainTops[a + 1];
        this.rainPos[b + 2] = this.rainTops[a + 2];
        this.rainPos[b + 3] = this.rainTops[a] + 0.16;
        this.rainPos[b + 4] = this.rainTops[a + 1] - this.rainLens[i];
        this.rainPos[b + 5] = this.rainTops[a + 2];
      }
      (this.rain.geometry.attributes.position as THREE.BufferAttribute).needsUpdate = true;
    }
  }

  private addSegment(index: number): void {
    const group = new THREE.Group();
    group.position.z = SEGMENT_START_Z - index * SEGMENT_LENGTH;
    const batch: Batch = new Map();
    const rng = mulberry32(1337 + index * 7919);

    this.addRoadDressing(batch, rng);

    for (const side of [-1, 1]) {
      const gapSpots: number[] = [];
      let cursor = -0.35;
      while (cursor > -SEGMENT_LENGTH + 2.0) {
        const width = 4.0 + rng() * 4.6;
        const usable = Math.min(
          width,
          Math.max(0, SEGMENT_LENGTH + cursor - 2.0),
        );
        if (usable < 3.0) break;
        const center = cursor - usable / 2;
        this.addLot(batch, side, center, usable, rng);
        const gap = 0.45 + rng() * 1.2;
        gapSpots.push(cursor - usable - gap * 0.5);
        cursor -= usable + gap;
      }

      if (gapSpots.length > 0 && rng() < 0.86) {
        const treeZ = gapSpots[(rng() * gapSpots.length) | 0];
        this.addTree(batch, side, treeZ, rng);
      }
      if (rng() < 0.34) {
        this.addTree(batch, side, -3 - rng() * (SEGMENT_LENGTH - 7), rng);
      }

      this.addStreetFurniture(batch, side, rng);
      this.addPole(batch, group, side, 0);
    }

    this.addWires(group);
    flushBatch(batch, group);
    this.root.add(group);
    this.segments.push(group);
  }

  private addRoadDressing(batch: Batch, rng: () => number): void {
    for (const side of [-1, 1]) {
      batchBox(
        batch,
        this.m.concrete,
        0.3,
        0.22,
        SEGMENT_LENGTH + 0.4,
        side * 5.42,
        0.1,
        -SEGMENT_LENGTH / 2,
      );
      batchBox(
        batch,
        this.m.gutter,
        0.5,
        0.035,
        SEGMENT_LENGTH + 0.2,
        side * 5.79,
        0.035,
        -SEGMENT_LENGTH / 2,
      );
      for (let i = 0; i < 7; i++) {
        const z = -rng() * SEGMENT_LENGTH;
        if (rng() < 0.52) {
          batchBox(
            batch,
            this.m.concrete,
            0.62,
            0.07,
            0.75 + rng() * 1.4,
            side * 5.79,
            0.075,
            z,
            0,
            (rng() - 0.5) * 0.08,
          );
        }
      }
      for (let i = 0; i < 10; i++) {
        const leaf = [this.m.leaf1, this.m.leaf2, this.m.leaf3][
          (rng() * 3) | 0
        ];
        const x = side * (5.05 + rng() * 0.7);
        const z = -rng() * SEGMENT_LENGTH;
        batchCone(batch, leaf, 0.055 + rng() * 0.07, 0.18 + rng() * 0.24, x, 0.11, z);
        if (rng() < 0.5) {
          batchCone(
            batch,
            leaf,
            0.04 + rng() * 0.05,
            0.13 + rng() * 0.2,
            x + side * 0.12,
            0.09,
            z + 0.1,
            0,
            side * 0.3,
          );
        }
      }
      for (let i = 0; i < 4; i++) {
        batchBox(
          batch,
          this.m.terracotta,
          0.22,
          0.12,
          0.42,
          side * (5.55 + rng() * 1.1),
          0.06,
          -rng() * SEGMENT_LENGTH,
          0,
          rng() * Math.PI,
          0,
        );
      }
    }

    for (let i = 0; i < 3; i++) {
      const blob = this.blobs[(rng() * this.blobs.length) | 0];
      const x = -4.4 + rng() * 8.8;
      const z = -2 - rng() * (SEGMENT_LENGTH - 5);
      batchPart(
        batch,
        this.m.puddle,
        blob,
        x,
        0.043,
        z,
        0.7 + rng() * 1.25,
        0.42 + rng() * 0.95,
        1,
        -Math.PI / 2,
        0,
        rng() * Math.PI * 2,
      );
    }

    for (let i = 0; i < 2; i++) {
      const blob = this.blobs[(rng() * this.blobs.length) | 0];
      batchPart(
        batch,
        this.m.wetMud,
        blob,
        -4.2 + rng() * 8.4,
        0.032,
        -2 - rng() * (SEGMENT_LENGTH - 5),
        0.8 + rng() * 1.6,
        0.5 + rng() * 1.1,
        1,
        -Math.PI / 2,
        0,
        rng() * Math.PI * 2,
      );
    }

    for (let i = 0; i < 8; i++) {
      batchBox(
        batch,
        this.m.crack,
        0.025 + rng() * 0.035,
        0.006,
        0.55 + rng() * 1.5,
        -4.8 + rng() * 9.6,
        0.039,
        -rng() * SEGMENT_LENGTH,
        0,
        rng() * Math.PI,
        0,
      );
    }

    for (let i = 0; i < 26; i++) {
      const s = 0.025 + rng() * 0.07;
      batchPart(
        batch,
        this.m.gravel,
        UNIT_SPHERE,
        (rng() - 0.5) * 10.2,
        0.028,
        -rng() * SEGMENT_LENGTH,
        s,
        s * 0.55,
        s,
      );
    }
  }

  private addLot(
    batch: Batch,
    side: number,
    z: number,
    width: number,
    rng: () => number,
  ): void {
    const roll = rng();
    if (roll < 0.35) this.addHouse(batch, side, z, width, rng);
    else if (roll < 0.59) this.addShop(batch, side, z, width, rng);
    else if (roll < 0.76) this.addBrickHouse(batch, side, z, width, rng);
    else if (roll < 0.9) this.addCourtyard(batch, side, z, width, rng);
    else this.addUnfinished(batch, side, z, width, rng);
  }

  private addDoor(
    batch: Batch,
    side: number,
    z: number,
    w = 1.15,
    h = 2.1,
  ): void {
    batchBox(
      batch,
      this.m.woodDark,
      0.18,
      h + 0.24,
      w + 0.26,
      side * (FACADE_X - 0.08),
      (h + 0.24) / 2,
      z,
    );
    batchBox(
      batch,
      this.m.wood,
      0.12,
      h,
      w,
      side * (FACADE_X - 0.17),
      h / 2,
      z,
    );
    batchBox(
      batch,
      this.m.brass,
      0.06,
      0.09,
      0.09,
      side * (FACADE_X - 0.25),
      h * 0.52,
      z + w * 0.32,
    );
    batchBox(
      batch,
      this.m.concrete,
      0.66,
      0.14,
      w + 0.4,
      side * (FACADE_X - 0.36),
      0.07,
      z,
    );
  }

  private addWindow(batch: Batch, side: number, z: number, y = 2.2): void {
    batchBox(
      batch,
      this.m.woodDark,
      0.14,
      1.04,
      0.94,
      side * (FACADE_X - 0.06),
      y,
      z,
    );
    batchBox(
      batch,
      this.m.glass,
      0.08,
      0.84,
      0.74,
      side * (FACADE_X - 0.16),
      y,
      z,
    );
    for (let k = -1; k <= 1; k++) {
      batchBox(
        batch,
        this.m.metal,
        0.05,
        0.9,
        0.035,
        side * (FACADE_X - 0.23),
        y,
        z + k * 0.22,
      );
    }
    batchBox(
      batch,
      this.m.concrete,
      0.28,
      0.08,
      1.1,
      side * (FACADE_X - 0.18),
      y - 0.58,
      z,
    );
  }

  private addWaterTank(
    batch: Batch,
    x: number,
    y: number,
    z: number,
    tank: THREE.Material,
  ): void {
    batchCyl(batch, tank, 0.4, 0.74, x, y + 0.4, z);
    batchCyl(batch, this.m.darkMetal, 0.43, 0.07, x, y + 0.79, z);
    for (const dx of [-0.27, 0.27]) {
      for (const dz of [-0.27, 0.27]) {
        batchCyl(
          batch,
          this.m.metal,
          0.035,
          0.36,
          x + dx,
          y - 0.1,
          z + dz,
        );
      }
    }
  }

  private addClothesLine(
    batch: Batch,
    side: number,
    z: number,
    span = 2.3,
  ): void {
    const x = side * (FACADE_X - 0.92);
    const z1 = z - span / 2;
    const z2 = z + span / 2;
    batchCyl(batch, this.m.wood, 0.035, 2.0, x, 1.0, z1);
    batchCyl(batch, this.m.wood, 0.035, 2.0, x, 1.0, z2);
    batchCyl(
      batch,
      this.m.darkMetal,
      0.012,
      span,
      x,
      1.94,
      z,
      Math.PI / 2,
    );
    const clothMats = [
      this.m.clothRed,
      this.m.clothGold,
      this.m.clothTeal,
      this.m.clothBlue,
      this.m.clothWhite,
      this.m.clothPink,
    ];
    const count = 3 + ((Math.random() * 3) | 0);
    for (let i = 0; i < count; i++) {
      const cz = z1 + 0.35 + Math.random() * (span - 0.7);
      const mat = clothMats[(Math.random() * clothMats.length) | 0];
      const h = 0.4 + Math.random() * 0.42;
      const w = 0.3 + Math.random() * 0.32;
      batchBox(batch, mat, 0.035, h, w, x, 1.9 - h / 2, cz);
      batchBox(
        batch,
        this.m.woodDark,
        0.04,
        0.07,
        0.035,
        x,
        1.92,
        cz - w * 0.25,
      );
      batchBox(
        batch,
        this.m.woodDark,
        0.04,
        0.07,
        0.035,
        x,
        1.92,
        cz + w * 0.25,
      );
    }
  }

  private addHouse(
    batch: Batch,
    side: number,
    z: number,
    width: number,
    rng: () => number,
  ): void {
    const height = 3.0 + rng() * 1.75;
    const depth = 4.2 + rng() * 2.3;
    const x = side * (FACADE_X + depth / 2);
    const wallMat = this.wallMats[(rng() * this.wallMats.length) | 0];

    batchBox(batch, wallMat, depth, height, width, x, height / 2, z);
    batchBox(
      batch,
      this.m.concrete,
      0.26,
      0.34,
      width + 0.08,
      side * (FACADE_X - 0.1),
      0.17,
      z,
    );
    batchBox(
      batch,
      this.m.concrete,
      depth + 0.18,
      0.16,
      width + 0.18,
      x,
      height + 0.08,
      z,
    );
    batchBox(
      batch,
      wallMat,
      0.17,
      0.54,
      width + 0.12,
      side * (FACADE_X - 0.02),
      height + 0.34,
      z,
    );
    batchBox(batch, wallMat, depth, 0.54, 0.15, x, height + 0.34, z - width / 2);
    batchBox(batch, wallMat, depth, 0.54, 0.15, x, height + 0.34, z + width / 2);

    const doorZ = z + (rng() - 0.5) * width * 0.34;
    this.addDoor(batch, side, doorZ);

    for (const dir of [-1, 1]) {
      const winZ = z + dir * width * 0.29;
      if (Math.abs(winZ - doorZ) > 1.45) {
        this.addWindow(batch, side, winZ, 2.05 + rng() * 0.4);
      }
    }

    batchCyl(
      batch,
      this.m.metal,
      0.045,
      height - 0.35,
      side * (FACADE_X - 0.08),
      (height - 0.35) / 2,
      z + width * 0.4,
    );

    if (rng() < 0.62) {
      this.addWaterTank(
        batch,
        side * (FACADE_X + depth * 0.52),
        height + 0.2,
        z + (rng() - 0.5) * width * 0.5,
        rng() < 0.3 ? this.m.yellowTank : this.m.blackTank,
      );
    }
    if (rng() < 0.38) {
      this.addClothesLine(
        batch,
        side,
        z + (rng() - 0.5) * width * 0.5,
        1.9 + rng() * 1.2,
      );
    }
    if (rng() < 0.42) {
      batchBox(
        batch,
        this.m.appliance,
        0.28,
        0.48,
        0.62,
        side * (FACADE_X - 0.18),
        2.7,
        z - width * 0.34,
      );
    }
    if (rng() < 0.5) {
      batchCyl(
        batch,
        this.m.terracotta,
        0.17,
        0.3,
        side * (FACADE_X - 0.42),
        0.16,
        z + width * 0.25,
      );
      batchCone(
        batch,
        this.m.leaf2,
        0.22,
        0.42,
        side * (FACADE_X - 0.42),
        0.48,
        z + width * 0.25,
        0,
        side * 0.18,
      );
    }
  }

  private addShop(
    batch: Batch,
    side: number,
    z: number,
    width: number,
    rng: () => number,
  ): void {
    const height = 2.8 + rng() * 0.7;
    const depth = 4.4 + rng() * 1.5;
    const x = side * (FACADE_X + depth / 2);
    const wallMat =
      rng() < 0.4
        ? this.m.ochre
        : rng() < 0.5
          ? this.m.lime
          : rng() < 0.5
            ? this.m.rose
            : this.m.concreteWall;

    batchBox(batch, wallMat, depth, height, width, x, height / 2, z);
    batchBox(batch, this.m.concrete, depth + 0.2, 0.14, width + 0.2, x, height + 0.07, z);
    batchBox(
      batch,
      wallMat,
      0.18,
      0.48,
      width + 0.1,
      side * (FACADE_X - 0.02),
      height + 0.3,
      z,
    );

    const signZ = z + (rng() - 0.5) * 0.4;
    const signW = Math.min(width * 0.78, 3.35);
    batchBox(
      batch,
      this.m.woodDark,
      0.12,
      0.84,
      signW + 0.1,
      side * (FACADE_X - 0.08),
      height - 0.36,
      signZ,
    );
    const sign = this.m.signs[(rng() * this.m.signs.length) | 0];
    batchSign(
      batch,
      sign,
      side,
      side * (FACADE_X - 0.16),
      height - 0.36,
      signZ,
      signW,
      0.68,
    );

    batchBox(
      batch,
      this.m.tin,
      1.05,
      0.05,
      width * 0.92,
      side * (FACADE_X - 0.54),
      height - 0.86,
      z,
      0,
      0,
      side * 0.09,
    );
    for (const dz of [-width * 0.38, width * 0.38]) {
      batchCyl(
        batch,
        this.m.darkMetal,
        0.035,
        height - 1.0,
        side * (FACADE_X - 1.02),
        (height - 1.0) / 2,
        z + dz,
      );
    }

    batchBox(
      batch,
      this.m.glass,
      0.08,
      1.55,
      width * 0.6,
      side * (FACADE_X - 0.1),
      1.08,
      z,
    );
    batchBox(
      batch,
      this.m.wood,
      0.1,
      0.72,
      width * 0.6,
      side * (FACADE_X - 0.18),
      1.78,
      z,
    );

    const counterZ = z + (rng() - 0.5) * width * 0.22;
    batchBox(
      batch,
      this.m.wood,
      0.72,
      0.95,
      width * 0.52,
      side * (FACADE_X - 0.72),
      0.48,
      counterZ,
    );
    batchBox(
      batch,
      this.m.woodDark,
      0.82,
      0.08,
      width * 0.56,
      side * (FACADE_X - 0.74),
      0.99,
      counterZ,
    );

    const produce = [
      this.m.produceGreen,
      this.m.produceOrange,
      this.m.produceRed,
      this.m.straw,
    ];
    for (let i = 0; i < 12; i++) {
      const mat = produce[(rng() * produce.length) | 0];
      const s = 0.07 + rng() * 0.08;
      batchSphere(
        batch,
        mat,
        s,
        s * 0.8,
        s,
        side * (FACADE_X - 0.74) + (rng() - 0.5) * 0.28,
        1.07 + rng() * 0.08,
        counterZ + (rng() - 0.5) * width * 0.4,
      );
    }

    const chairMat = rng() < 0.5 ? this.m.plasticRed : this.m.plasticBlue;
    for (const dz of [-width * 0.24, width * 0.22]) {
      batchBox(
        batch,
        chairMat,
        0.38,
        0.05,
        0.38,
        side * (FACADE_X - 1.12),
        0.42,
        z + dz,
      );
      batchBox(
        batch,
        chairMat,
        0.38,
        0.44,
        0.05,
        side * (FACADE_X - 1.12),
        0.63,
        z + dz + 0.16,
      );
      for (const dx of [-0.14, 0.14]) {
        for (const ddz of [-0.14, 0.14]) {
          batchCyl(
            batch,
            chairMat,
            0.02,
            0.42,
            side * (FACADE_X - 1.12) + dx,
            0.21,
            z + dz + ddz,
          );
        }
      }
    }

    batchBox(
      batch,
      this.m.appliance,
      0.66,
      1.18,
      0.68,
      side * (FACADE_X - 0.55),
      0.59,
      z - width * 0.35,
    );
    batchBox(
      batch,
      this.m.darkMetal,
      0.02,
      0.62,
      0.54,
      side * (FACADE_X - 0.9),
      0.72,
      z - width * 0.35,
    );

    for (let i = 0; i < 4; i++) {
      batchSphere(
        batch,
        this.m.bulb,
        0.055,
        0.055,
        0.055,
        side * (FACADE_X - 0.62),
        height - 0.92,
        z + (i - 1.5) * width * 0.16,
      );
    }

    for (let i = 0; i < 2; i++) {
      const poster = this.m.signs[(rng() * this.m.signs.length) | 0];
      batchSign(
        batch,
        poster,
        side,
        side * (FACADE_X - 0.14),
        1.65 + rng() * 0.3,
        z + (rng() - 0.5) * width * 0.6,
        0.62,
        0.32,
      );
    }

    for (let i = 0; i < 2; i++) {
      batchBox(
        batch,
        this.m.straw,
        0.5,
        0.42,
        0.42,
        side * (FACADE_X - 0.45),
        0.21,
        z + width * 0.34 + i * 0.45,
        0,
        rng() * 0.4,
      );
    }
  }

  private addBrickHouse(
    batch: Batch,
    side: number,
    z: number,
    width: number,
    rng: () => number,
  ): void {
    const height = 2.65 + rng() * 1.15;
    const depth = 3.8 + rng() * 1.8;
    const x = side * (FACADE_X + depth / 2);

    batchBox(batch, this.m.brick, depth, height, width, x, height / 2, z);
    batchBox(
      batch,
      this.m.concrete,
      0.24,
      0.3,
      width + 0.06,
      side * (FACADE_X - 0.1),
      0.15,
      z,
    );
    batchBox(
      batch,
      this.m.tin,
      depth + 0.9,
      0.08,
      width + 0.65,
      x - side * 0.2,
      height + 0.2,
      z,
      0,
      0,
      side * 0.055,
    );
    batchBox(
      batch,
      this.m.woodDark,
      0.14,
      0.14,
      width + 0.35,
      side * (FACADE_X - 0.24),
      height + 0.08,
      z,
    );

    const doorZ = z + (rng() - 0.5) * width * 0.3;
    this.addDoor(batch, side, doorZ, 1.05, 2.0);
    this.addWindow(batch, side, z + (doorZ > z ? -1 : 1) * width * 0.3, 1.95);

    if (rng() < 0.45) {
      this.addWaterTank(
        batch,
        side * (FACADE_X + depth * 0.5),
        height + 0.28,
        z + (rng() - 0.5) * width * 0.4,
        this.m.yellowTank,
      );
    }
    for (let i = 0; i < 8; i++) {
      batchBox(
        batch,
        this.m.brick,
        0.24,
        0.1,
        0.42,
        side * (FACADE_X - 0.45 - rng() * 0.45),
        0.05 + ((i / 3) | 0) * 0.1,
        z + width * 0.38 + (i % 3) * 0.28,
        0,
        rng() * 0.6,
      );
    }
    if (rng() < 0.4) {
      this.addClothesLine(batch, side, z - width * 0.2, 2.0);
    }
  }

  private addCourtyard(
    batch: Batch,
    side: number,
    z: number,
    width: number,
    rng: () => number,
  ): void {
    const wallMat = rng() < 0.5 ? this.m.lime : this.m.brick;
    const wallH = 1.75 + rng() * 0.45;
    const gateW = 1.65 + rng() * 0.45;
    const gateZ = z + (rng() - 0.5) * Math.max(0.2, width - gateW - 0.4);
    const front = side * FACADE_X;
    const segLen = (width - gateW) / 2;

    for (const dir of [-1, 1]) {
      const zc = z + dir * (gateW / 2 + segLen / 2);
      batchBox(batch, wallMat, 0.4, wallH, segLen, front, wallH / 2, zc);
      batchBox(batch, this.m.concrete, 0.52, 0.09, segLen + 0.08, front, wallH + 0.04, zc);
    }
    for (const dir of [-1, 1]) {
      const postZ = gateZ + dir * gateW / 2;
      batchBox(batch, this.m.brick, 0.5, 2.25, 0.4, front, 1.125, postZ);
      batchBox(batch, this.m.concrete, 0.62, 0.1, 0.52, front, 2.3, postZ);
    }

    for (let i = 0; i < 6; i++) {
      const barZ = gateZ - gateW / 2 + 0.2 + (i / 5) * (gateW - 0.4);
      batchBox(
        batch,
        this.m.darkMetal,
        0.06,
        1.4,
        0.055,
        side * (FACADE_X - 0.16),
        1.0,
        barZ,
      );
    }
    batchBox(
      batch,
      this.m.darkMetal,
      0.06,
      0.06,
      gateW - 0.25,
      side * (FACADE_X - 0.16),
      0.55,
      gateZ,
    );
    batchBox(
      batch,
      this.m.darkMetal,
      0.06,
      0.06,
      gateW - 0.25,
      side * (FACADE_X - 0.16),
      1.55,
      gateZ,
    );

    batchBox(
      batch,
      this.m.dirt,
      2.35,
      0.035,
      width,
      side * (FACADE_X + 1.15),
      0.03,
      z,
    );

    const houseH = 3.0 + rng() * 0.8;
    const houseDepth = 3.8 + rng() * 1.8;
    const houseX = side * (FACADE_X + 2.45 + houseDepth / 2);
    const houseWall = this.wallMats[(rng() * this.wallMats.length) | 0];
    batchBox(batch, houseWall, houseDepth, houseH, width * 0.84, houseX, houseH / 2, z);
    batchBox(
      batch,
      this.m.concrete,
      houseDepth + 0.16,
      0.14,
      width * 0.84 + 0.16,
      houseX,
      houseH + 0.07,
      z,
    );
    const setback = side * (FACADE_X + 2.4);
    batchBox(batch, this.m.woodDark, 0.16, 2.0, 1.1, setback, 1.0, z);
    batchBox(batch, this.m.wood, 0.1, 1.8, 0.9, setback - side * 0.08, 0.9, z);
    batchBox(batch, this.m.brass, 0.05, 0.07, 0.07, setback - side * 0.14, 0.95, z + 0.3);
    batchBox(
      batch,
      this.m.glass,
      0.08,
      0.8,
      0.72,
      setback - side * 0.06,
      1.95,
      z - width * 0.26,
    );
    batchBox(
      batch,
      this.m.woodDark,
      0.13,
      0.96,
      0.9,
      setback - side * 0.0,
      1.95,
      z - width * 0.26,
    );
    if (rng() < 0.6) {
      this.addWaterTank(
        batch,
        side * (FACADE_X + 2.45 + houseDepth * 0.5),
        houseH + 0.2,
        z + width * 0.18,
        this.m.blackTank,
      );
    }
    batchBox(
      batch,
      this.m.straw,
      0.9,
      0.28,
      0.55,
      side * (FACADE_X + 1.15),
      0.16,
      z - width * 0.25,
    );
  }

  private addUnfinished(
    batch: Batch,
    side: number,
    z: number,
    width: number,
    rng: () => number,
  ): void {
    const height = 2.2 + rng() * 1.45;
    const depth = 4.0 + rng() * 1.5;
    const x = side * (FACADE_X + depth / 2);

    batchBox(batch, this.m.concreteWall, depth, height, width, x, height / 2, z);
    batchBox(
      batch,
      this.m.brick,
      0.1,
      1.2,
      width,
      side * (FACADE_X - 0.03),
      0.6,
      z,
    );
    batchBox(
      batch,
      this.m.concrete,
      0.22,
      0.36,
      width + 0.05,
      side * (FACADE_X - 0.1),
      0.18,
      z,
    );
    batchBox(
      batch,
      this.m.glass,
      0.09,
      1.7,
      1.0,
      side * (FACADE_X - 0.1),
      0.85,
      z + (rng() - 0.5) * width * 0.22,
    );
    for (let i = 0; i < 9; i++) {
      batchCyl(
        batch,
        this.m.darkMetal,
        0.016,
        0.4 + rng() * 0.65,
        side * (FACADE_X + 0.45 + rng() * (depth - 0.9)),
        height + 0.2 + rng() * 0.18,
        z + (rng() - 0.5) * width * 0.8,
      );
    }
    batchBox(
      batch,
      this.m.tin,
      depth * 0.75,
      0.05,
      width * 0.55,
      x + side * 0.4,
      height - 0.08,
      z + width * 0.2,
      0,
      0,
      side * 0.08,
    );
    for (let i = 0; i < 6; i++) {
      batchBox(
        batch,
        this.m.brick,
        0.26,
        0.11,
        0.46,
        side * (FACADE_X - 0.55 - rng() * 0.6),
        0.055 + (i % 2) * 0.11,
        z - width * 0.3 + (i % 3) * 0.35,
        0,
        rng() * 0.8,
      );
    }
  }

  private addTree(
    batch: Batch,
    side: number,
    z: number,
    rng: () => number,
  ): void {
    const x = side * (6.45 + rng() * 0.32);
    const scale = 0.84 + rng() * 0.54;
    const trunkH = (3.4 + rng() * 1.2) * scale;
    const banyan = rng() < 0.3;

    batchCyl(
      batch,
      this.m.trunk,
      0.15 * scale,
      trunkH,
      x,
      trunkH / 2,
      z,
      0,
      (rng() - 0.5) * 0.08,
    );
    for (let i = 0; i < 4; i++) {
      const ang = (i / 4) * Math.PI * 2 + rng();
      batchCyl(
        batch,
        this.m.trunk,
        0.055 * scale,
        1.3 * scale,
        x + Math.cos(ang) * 0.45 * scale,
        trunkH * 0.88,
        z + Math.sin(ang) * 0.45 * scale,
        Math.cos(ang) * 0.55,
        Math.sin(ang) * 0.55,
      );
    }

    const leaves = [this.m.leaf1, this.m.leaf2, this.m.leaf3];
    const blobs = banyan ? 14 : 11;
    const spread = (banyan ? 2.75 : 2.0) * scale;
    for (let i = 0; i < blobs; i++) {
      const ang = (i / blobs) * Math.PI * 2 + rng() * 0.45;
      const inner = i % 3 === 0 ? 0.12 : 0.42;
      const rad = inner * spread + rng() * spread * 0.48;
      const s = (0.62 + rng() * 0.62) * scale;
      batchSphere(
        batch,
        leaves[(rng() * leaves.length) | 0],
        s * (0.95 + rng() * 0.25),
        s * (0.66 + rng() * 0.28),
        s * (0.95 + rng() * 0.25),
        x + Math.cos(ang) * rad,
        trunkH + (banyan ? 0.18 : 0.42) + rng() * 1.35 * scale,
        z + Math.sin(ang) * rad,
      );
    }
    if (banyan) {
      for (let i = 0; i < 9; i++) {
        const ang = (i / 9) * Math.PI * 2;
        const rad = 1.2 + rng() * 1.1;
        batchCyl(
          batch,
          this.m.trunk,
          0.012,
          1.0 + rng() * 1.7,
          x + Math.cos(ang) * rad,
          2.0 + rng() * 0.5,
          z + Math.sin(ang) * rad,
        );
      }
    }

    batchShadow(batch, this.m.contact, x, z, spread * 2.6, spread * 2.2);
    for (let i = 0; i < 5; i++) {
      batchCone(
        batch,
        leaves[(rng() * leaves.length) | 0],
        0.05 + rng() * 0.05,
        0.1 + rng() * 0.12,
        x + (rng() - 0.5) * spread * 1.5,
        0.04,
        z + (rng() - 0.5) * spread * 1.5,
        0,
        rng() * 0.8,
      );
    }
  }

  private addStreetFurniture(
    batch: Batch,
    side: number,
    rng: () => number,
  ): void {
    const z = -2.8 - rng() * (SEGMENT_LENGTH - 5.6);
    const roll = rng();
    if (roll < 0.27) this.addCharpoy(batch, side, z);
    else if (roll < 0.44) this.addBicycle(batch, side, z, rng() < 0.5 ? -1 : 1);
    else if (roll < 0.57) this.addHandPump(batch, side, z);
    else if (roll < 0.69) this.addParkedMotorcycle(batch, side, z, rng);
    else {
      const animal =
        rng() < 0.34
          ? "cow"
          : rng() < 0.5
            ? "buffalo"
            : rng() < 0.5
              ? "goat"
              : "dog";
      this.addAnimal(batch, side, z, animal, rng);
    }

    if (rng() < 0.46) {
      const animal =
        rng() < 0.28 ? "goat" : rng() < 0.65 ? "dog" : "cow";
      this.addAnimal(
        batch,
        side,
        -2.4 - rng() * (SEGMENT_LENGTH - 5),
        animal,
        rng,
      );
    }
    if (rng() < 0.32) this.addCharpoy(batch, side, -2.6 - rng() * (SEGMENT_LENGTH - 5));

    if (rng() < 0.55) {
      const cx = side * (6.1 + rng() * 0.8);
      const cz = -2.5 - rng() * (SEGMENT_LENGTH - 5);
      batchBox(batch, this.m.terracotta, 0.42, 0.36, 0.42, cx, 0.18, cz);
      batchSphere(
        batch,
        this.m.produceGreen,
        0.26,
        0.1,
        0.26,
        cx,
        0.39,
        cz,
      );
      batchBox(
        batch,
        this.m.plasticBlue,
        0.28,
        0.34,
        0.28,
        cx + side * 0.4,
        0.17,
        cz + 0.3,
      );
    }
  }

  private addCharpoy(batch: Batch, side: number, z: number): void {
    const x = side * (6.25 + Math.random() * 0.25);
    batchBox(batch, this.m.wood, 1.05, 0.08, 1.95, x, 0.47, z);
    batchBox(batch, this.m.straw, 0.94, 0.045, 1.82, x, 0.51, z);
    for (const dx of [-0.43, 0.43]) {
      for (const dz of [-0.82, 0.82]) {
        batchCyl(batch, this.m.wood, 0.045, 0.46, x + dx, 0.23, z + dz);
      }
    }
    batchBox(batch, this.m.clothRed, 0.7, 0.1, 0.34, x, 0.57, z - 0.62);
    batchShadow(batch, this.m.contact, x, z, 1.8, 2.8);
  }

  private addBicycle(
    batch: Batch,
    side: number,
    z: number,
    dir: number,
  ): void {
    const x = side * (6.05 + Math.random() * 0.22);
    for (const dz of [-0.56, 0.56]) {
      batchPart(
        batch,
        this.m.darkMetal,
        UNIT_TORUS,
        x,
        0.34,
        z + dz * dir,
        0.31,
        0.31,
        0.31,
        0,
        Math.PI / 2,
        0,
      );
      batchCyl(
        batch,
        this.m.metal,
        0.02,
        0.56,
        x,
        0.34,
        z + dz * dir,
        Math.PI / 2,
      );
    }
    batchCyl(batch, this.m.metal, 0.03, 1.0, x, 0.62, z, Math.PI / 2);
    batchCyl(batch, this.m.metal, 0.03, 0.65, x, 0.55, z - 0.18 * dir, 0, 0.6);
    batchCyl(batch, this.m.metal, 0.03, 0.65, x, 0.55, z + 0.22 * dir, 0, -0.45);
    batchCyl(batch, this.m.metal, 0.025, 0.38, x, 0.8, z + 0.48 * dir, 0.25);
    batchBox(batch, this.m.woodDark, 0.22, 0.06, 0.16, x, 0.91, z + 0.24 * dir);
    batchCyl(batch, this.m.metal, 0.022, 0.5, x, 0.98, z - 0.46 * dir, 0, Math.PI / 2);
    for (const dx of [-0.21, 0.21]) {
      batchBox(batch, this.m.woodDark, 0.08, 0.035, 0.18, x + dx, 0.97, z - 0.46 * dir);
    }
    batchBox(batch, this.m.rustTin, 0.28, 0.16, 0.32, x - side * 0.18, 0.72, z + 0.28);
    batchShadow(batch, this.m.contact, x, z, 1.2, 1.7);
  }

  private addParkedMotorcycle(
    batch: Batch,
    side: number,
    z: number,
    rng: () => number,
  ): void {
    const x = side * (6.1 + rng() * 0.24);
    const dir = rng() < 0.5 ? -1 : 1;
    for (const dz of [-0.58, 0.58]) {
      batchPart(
        batch,
        this.m.darkMetal,
        UNIT_TORUS,
        x,
        0.36,
        z + dz * dir,
        0.33,
        0.33,
        0.33,
        0,
        Math.PI / 2,
        0,
      );
      batchCyl(
        batch,
        this.m.metal,
        0.075,
        0.1,
        x,
        0.36,
        z + dz * dir,
        0,
        Math.PI / 2,
      );
    }
    batchBox(
      batch,
      this.m.plasticRed,
      0.3,
      0.34,
      0.95,
      x,
      0.66,
      z,
    );
    batchBox(batch, this.m.woodDark, 0.28, 0.11, 0.5, x, 0.88, z + 0.08 * dir);
    batchBox(batch, this.m.metal, 0.4, 0.24, 0.38, x, 0.8, z - 0.3 * dir);
    batchSphere(batch, this.m.bulb, 0.1, 0.1, 0.06, x, 0.82, z + 0.52 * dir);
    batchCyl(
      batch,
      this.m.metal,
      0.022,
      0.7,
      x,
      1.0,
      z + 0.5 * dir,
      0,
      Math.PI / 2,
    );
    for (const dx of [-0.33, 0.33]) {
      batchSphere(batch, this.m.metal, 0.055, 0.035, 0.02, x + dx, 1.08, z + 0.5 * dir);
    }
    batchCyl(
      batch,
      this.m.metal,
      0.035,
      0.85,
      x - side * 0.18,
      0.38,
      z - 0.05 * dir,
      Math.PI / 2,
    );
    batchCyl(
      batch,
      this.m.darkMetal,
      0.02,
      0.36,
      x - side * 0.28,
      0.18,
      z - 0.46 * dir,
      0,
      0.45,
    );
    batchShadow(batch, this.m.contact, x, z, 1.3, 1.9);
  }

  private addHandPump(
    batch: Batch,
    side: number,
    z: number,
  ): void {
    const x = side * (6.35 + Math.random() * 0.2);
    batchBox(batch, this.m.concrete, 0.92, 0.14, 0.92, x, 0.07, z);
    batchCyl(batch, this.m.metal, 0.075, 1.15, x, 0.64, z);
    batchCyl(batch, this.m.darkMetal, 0.11, 0.16, x, 1.23, z);
    batchCyl(
      batch,
      this.m.metal,
      0.045,
      0.5,
      x,
      0.92,
      z - 0.26,
      Math.PI / 2,
    );
    batchCyl(
      batch,
      this.m.metal,
      0.03,
      1.0,
      x,
      1.25,
      z + 0.42,
      -0.78,
    );
    batchBox(batch, this.m.woodDark, 0.3, 0.05, 0.08, x, 1.62, z + 0.72);
    batchCyl(batch, this.m.terracotta, 0.15, 0.24, x, 0.13, z - 0.55);
    const blob = this.blobs[(Math.random() * this.blobs.length) | 0];
    batchPart(
      batch,
      this.m.puddle,
      blob,
      x - side * 0.05,
      0.046,
      z - 0.5,
      0.48,
      0.32,
      1,
      -Math.PI / 2,
      0,
      0.6,
    );
    batchShadow(batch, this.m.contact, x, z, 1.3, 1.3);
  }

  private addAnimal(
    batch: Batch,
    side: number,
    z: number,
    kind: "cow" | "buffalo" | "goat" | "dog",
    rng: () => number,
  ): void {
    const x = side * (5.95 + rng() * 0.34);
    const s =
      kind === "buffalo" ? 1.14 : kind === "goat" ? 0.62 : kind === "dog" ? 0.5 : 1;
    const bodyMat =
      kind === "cow"
        ? this.m.cowHide
        : kind === "buffalo"
          ? this.m.buffalo
          : kind === "goat"
            ? this.m.goat
            : this.m.dog;

    batchSphere(batch, bodyMat, 0.4 * s, 0.36 * s, 0.74 * s, x, 0.79 * s, z);
    batchSphere(
      batch,
      bodyMat,
      0.25 * s,
      0.24 * s,
      0.28 * s,
      x,
      0.99 * s,
      z + 0.65 * s,
    );
    batchSphere(
      batch,
      kind === "dog" ? this.m.dog : this.m.cowPink,
      0.14 * s,
      0.12 * s,
      0.12 * s,
      x,
      0.92 * s,
      z + 0.87 * s,
    );
    for (const dx of [-0.24, 0.24]) {
      for (const dz of [-0.42, 0.5]) {
        batchCyl(
          batch,
          bodyMat,
          0.055 * s,
          0.58 * s,
          x + dx * s,
          0.29 * s,
          z + dz * s,
        );
      }
    }

    if (kind === "dog") {
      batchCone(batch, bodyMat, 0.08 * s, 0.22 * s, x - 0.15 * s, 1.18 * s, z + 0.66 * s);
      batchCone(batch, bodyMat, 0.08 * s, 0.22 * s, x + 0.15 * s, 1.18 * s, z + 0.66 * s);
      batchCyl(
        batch,
        bodyMat,
        0.035 * s,
        0.5 * s,
        x,
        0.88 * s,
        z - 0.78 * s,
        0.9,
      );
    } else {
      const hornMat = kind === "buffalo" ? this.m.cowHorn : this.m.cowHorn;
      batchCone(
        batch,
        hornMat,
        0.055 * s,
        0.28 * s,
        x - 0.14 * s,
        1.26 * s,
        z + 0.66 * s,
        0,
        0.42,
      );
      batchCone(
        batch,
        hornMat,
        0.055 * s,
        0.28 * s,
        x + 0.14 * s,
        1.26 * s,
        z + 0.66 * s,
        0,
        -0.42,
      );
      batchCyl(
        batch,
        bodyMat,
        0.03 * s,
        0.5 * s,
        x,
        0.85 * s,
        z - 0.78 * s,
        0.55,
      );
      batchSphere(
        batch,
        this.m.cowSpot,
        0.08 * s,
        0.08 * s,
        0.08 * s,
        x,
        0.66 * s,
        z - 0.94 * s,
      );
      if (kind !== "goat") {
        batchSphere(
          batch,
          this.m.brass,
          0.08 * s,
          0.1 * s,
          0.06 * s,
          x,
          0.8 * s,
          z + 0.7 * s,
        );
        batchCyl(batch, this.m.cowHorn, 0.006, 0.25 * s, x + side * 0.17, 0.55 * s, z + 0.78 * s);
      }
    }

    if (kind === "cow" || kind === "buffalo") {
      batchSphere(
        batch,
        this.m.cowSpot,
        0.16 * s,
        0.12 * s,
        0.25 * s,
        x + 0.18 * s,
        0.92 * s,
        z - 0.18 * s,
      );
    }
    if (kind === "goat") {
      batchSphere(batch, this.m.cowSpot, 0.14, 0.1, 0.18, x - 0.15, 0.62, z - 0.12);
    }

    batchShadow(batch, this.m.contact, x, z, 1.7 * s, 2.4 * s);
  }

  private addPole(
    batch: Batch,
    group: THREE.Group,
    side: number,
    z: number,
  ): void {
    const x = side * 6.48;
    batchCyl(batch, this.m.concrete, 0.13, 6.7, x, 3.35, z);
    batchCyl(batch, this.m.concrete, 0.21, 0.22, x, 0.11, z);
    batchBox(
      batch,
      this.m.concrete,
      1.3,
      0.09,
      0.14,
      x - side * 0.1,
      6.35,
      z,
    );
    for (const dx of [-0.5, 0.5]) {
      batchCyl(batch, this.m.darkMetal, 0.05, 0.16, x + dx, 6.46, z);
    }
    batchBox(
      batch,
      this.m.concrete,
      0.9,
      0.07,
      0.11,
      x - side * 0.05,
      5.95,
      z,
    );
    if (side > 0) {
      batchCyl(batch, this.m.metal, 0.24, 0.7, x - 0.22, 5.3, z);
      batchCyl(batch, this.m.darkMetal, 0.27, 0.07, x - 0.22, 5.66, z);
    }
    batchCyl(batch, this.m.metal, 0.035, 0.75, x - side * 0.42, 5.25, z);
    batchBox(
      batch,
      this.m.darkMetal,
      0.62,
      0.05,
      0.1,
      x - side * 0.72,
      5.64,
      z,
    );
    const lampX = x - side * 0.96;
    batchSphere(batch, this.m.bulb, 0.08, 0.05, 0.08, lampX, 5.58, z);
    const halo = new THREE.Sprite(this.lampGlowMat);
    halo.position.set(lampX, 5.55, z);
    halo.scale.set(2.4, 2.4, 1);
    group.add(halo);
  }

  private addWires(group: THREE.Group): void {
    const points: number[] = [];
    const wire = (
      x1: number,
      y1: number,
      z1: number,
      x2: number,
      y2: number,
      z2: number,
      sag: number,
    ): void => {
      let px = x1;
      let py = y1;
      let pz = z1;
      const steps = 11;
      for (let i = 1; i <= steps; i++) {
        const t = i / steps;
        const x = x1 + (x2 - x1) * t;
        const y = y1 + (y2 - y1) * t - Math.sin(Math.PI * t) * sag;
        const z = z1 + (z2 - z1) * t;
        points.push(px, py, pz, x, y, z);
        px = x;
        py = y;
        pz = z;
      }
    };

    for (const side of [-1, 1]) {
      const poleX = side * 6.48;
      for (const [dx, y, sag] of [
        [-0.5, 6.42, 0.5],
        [0.5, 6.38, 0.56],
        [0, 6.08, 0.62],
      ] as const) {
        wire(poleX + dx, y, 0, poleX + dx, y, -SEGMENT_LENGTH, sag);
      }
    }

    wire(-6.98, 6.32, 0, 6.98, 6.32, 0, 0.7);
    wire(-5.98, 6.02, -0.15, 5.98, 6.02, -0.15, 0.92);
    wire(-6.48, 5.9, -6.5, -7.05, 4.1, -7.1, 0.12);
    wire(6.48, 5.9, -17.5, 7.05, 4.0, -17.9, 0.12);
    wire(-6.48, 5.9, -21, -7.05, 4.4, -21.4, 0.1);

    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.Float32BufferAttribute(points, 3));
    const lines = new THREE.LineSegments(geo, this.m.wire);
    group.add(lines);
  }
}
