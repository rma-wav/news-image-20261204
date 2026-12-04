// news-image-20261204 — "Sum up 4 December's world news in one image".
// A program that draws one 1024x1024 newspaper front page summing up
// Friday 4 December 2026, and writes it to /output/entry.png.
// Node 22, standard library only: the PNG encoder, the 5x7 bitmap font,
// the map, flags, train and every icon are drawn by this program itself.
// No network, no downloaded images. Deterministic: the same bytes every run.
//
// The seven stories (all first reported on Friday 4 December 2026):
//   1. Kim Jong Un arrives in Beijing by armoured train for his first
//      state visit to China, for a summit with President Xi Jinping.
//   2. The UAE withdraws from the Quad on Sudan, citing differences over
//      the approach to peace.
//   3. The UN's Antonio Guterres appeals for $2.8 billion as famine risk
//      flashes red across the Horn of Africa.
//   4. The strongest El Nino ever recorded is set to peak in
//      December-January, the UN warns.
//   5. Nvidia chief Jensen Huang faces a public grilling at the US Senate.
//   6. Trump calls the Nobel Peace Prize "politically controlled" as
//      Norway moves to axe the committee chief.
//   7. A magnitude 5.5 earthquake strikes Turkey's Corum province.
//
// Outside the grader's container, MAKEFUN_OUTPUT_DIR stands in for /output:
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts

import { mkdirSync, writeFileSync } from 'node:fs';
import { deflateSync } from 'node:zlib';
import { join } from 'node:path';

// ---------------------------------------------------------------- PNG encoder

const CRC_TABLE: Uint32Array = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    table[n] = c >>> 0;
  }
  return table;
})();

function crc32(bytes: Uint8Array): number {
  let c = 0xffffffff;
  for (let i = 0; i < bytes.length; i++) c = CRC_TABLE[(c ^ bytes[i]!) & 0xff]! ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function pngChunk(type: string, data: Uint8Array): Uint8Array {
  const out = new Uint8Array(12 + data.length);
  const view = new DataView(out.buffer);
  view.setUint32(0, data.length);
  for (let i = 0; i < 4; i++) out[4 + i] = type.charCodeAt(i);
  out.set(data, 8);
  const crcBytes = new Uint8Array(4 + data.length);
  crcBytes.set(out.subarray(4, 8 + data.length));
  view.setUint32(8 + data.length, crc32(crcBytes));
  return out;
}

function encodePng(rgb: Uint8Array, width: number, height: number): Buffer {
  const ihdr = new Uint8Array(13);
  const iv = new DataView(ihdr.buffer);
  iv.setUint32(0, width);
  iv.setUint32(4, height);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 2; // colour type RGB
  const raw = new Uint8Array(height * (1 + width * 3));
  for (let y = 0; y < height; y++) {
    raw[y * (1 + width * 3)] = 0; // filter: none
    raw.set(rgb.subarray(y * width * 3, (y + 1) * width * 3), y * (1 + width * 3) + 1);
  }
  const idat = deflateSync(raw, { level: 9 });
  const parts = [
    new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    pngChunk('IHDR', ihdr),
    pngChunk('IDAT', idat),
    pngChunk('IEND', new Uint8Array(0)),
  ];
  return Buffer.concat(parts.map((p) => Buffer.from(p)));
}

// ---------------------------------------------------------------- canvas

type RGB = [number, number, number];

const INK: RGB = [18, 18, 18];
const PAPER: RGB = [247, 243, 232];
const PAPER_DARK: RGB = [232, 226, 210];
const NAVY: RGB = [15, 34, 66];
const RED: RGB = [179, 32, 44];
const GOLD: RGB = [212, 160, 23];
const WHITE: RGB = [255, 255, 255];
const SKY: RGB = [176, 203, 228];
const SKY_DEEP: RGB = [94, 130, 168];
const GREEN: RGB = [30, 110, 60];
const SAND: RGB = [214, 182, 120];
const TEAL: RGB = [16, 92, 84];

class Canvas {
  readonly width: number;
  readonly height: number;
  readonly px: Uint8Array;
  constructor(width: number, height: number) {
    this.width = width;
    this.height = height;
    this.px = new Uint8Array(width * height * 3);
  }
  set(x: number, y: number, c: RGB): void {
    if (x < 0 || y < 0 || x >= this.width || y >= this.height) return;
    const i = (y * this.width + x) * 3;
    this.px[i] = c[0];
    this.px[i + 1] = c[1];
    this.px[i + 2] = c[2];
  }
  fill(c: RGB): void {
    for (let i = 0; i < this.px.length; i += 3) {
      this.px[i] = c[0];
      this.px[i + 1] = c[1];
      this.px[i + 2] = c[2];
    }
  }
  rect(x: number, y: number, w: number, h: number, c: RGB): void {
    const x0 = Math.max(0, Math.floor(x));
    const y0 = Math.max(0, Math.floor(y));
    const x1 = Math.min(this.width, Math.ceil(x + w));
    const y1 = Math.min(this.height, Math.ceil(y + h));
    for (let yy = y0; yy < y1; yy++) {
      for (let xx = x0; xx < x1; xx++) this.set(xx, yy, c);
    }
  }
  circle(cx: number, cy: number, r: number, c: RGB): void {
    const x0 = Math.max(0, Math.floor(cx - r));
    const x1 = Math.min(this.width - 1, Math.ceil(cx + r));
    const y0 = Math.max(0, Math.floor(cy - r));
    const y1 = Math.min(this.height - 1, Math.ceil(cy + r));
    for (let y = y0; y <= y1; y++) {
      for (let x = x0; x <= x1; x++) {
        const dx = x - cx;
        const dy = y - cy;
        if (dx * dx + dy * dy <= r * r) this.set(x, y, c);
      }
    }
  }
  line(x0: number, y0: number, x1: number, y1: number, c: RGB, thick = 1): void {
    const dx = x1 - x0;
    const dy = y1 - y0;
    const steps = Math.max(Math.abs(dx), Math.abs(dy), 1);
    for (let i = 0; i <= steps; i++) {
      const x = Math.round(x0 + (dx * i) / steps);
      const y = Math.round(y0 + (dy * i) / steps);
      for (let ty = 0; ty < thick; ty++) {
        for (let tx = 0; tx < thick; tx++) this.set(x + tx, y + ty, c);
      }
    }
  }
  tri(x0: number, y0: number, x1: number, y1: number, x2: number, y2: number, c: RGB): void {
    const minX = Math.max(0, Math.floor(Math.min(x0, x1, x2)));
    const maxX = Math.min(this.width - 1, Math.ceil(Math.max(x0, x1, x2)));
    const minY = Math.max(0, Math.floor(Math.min(y0, y1, y2)));
    const maxY = Math.min(this.height - 1, Math.ceil(Math.max(y0, y1, y2)));
    const d = (x: number, y: number, ax: number, ay: number, bx: number, by: number): number =>
      (x - bx) * (ay - by) - (ax - bx) * (y - by);
    const d0 = d(x0, y0, x1, y1, x2, y2);
    for (let y = minY; y <= maxY; y++) {
      for (let x = minX; x <= maxX; x++) {
        const w0 = d(x, y, x1, y1, x2, y2);
        const w1 = d(x, y, x2, y2, x0, y0);
        const w2 = d(x, y, x0, y0, x1, y1);
        const inside = d0 < 0 ? w0 <= 0 && w1 <= 0 && w2 <= 0 : w0 >= 0 && w1 >= 0 && w2 >= 0;
        if (inside) this.set(x, y, c);
      }
    }
  }
  halfDisc(cx: number, cy: number, r: number, c: RGB, upper = true): void {
    const x0 = Math.max(0, Math.floor(cx - r));
    const x1 = Math.min(this.width - 1, Math.ceil(cx + r));
    const y0 = Math.max(0, Math.floor(upper ? cy - r : cy));
    const y1 = Math.min(this.height - 1, Math.ceil(upper ? cy : cy + r));
    for (let y = y0; y <= y1; y++) {
      for (let x = x0; x <= x1; x++) {
        const dx = x - cx;
        const dy = y - cy;
        if (dx * dx + dy * dy <= r * r) this.set(x, y, c);
      }
    }
  }
}

// ---------------------------------------------------------------- 5x7 bitmap font

// Each glyph is 7 rows of 5 pixels, '1' = ink. Hand-written for this entry.
const FONT: Record<string, string[]> = {
  A: ['01110', '10001', '10001', '11111', '10001', '10001', '10001'],
  B: ['11110', '10001', '10001', '11110', '10001', '10001', '11110'],
  C: ['01110', '10001', '10000', '10000', '10000', '10001', '01110'],
  D: ['11110', '10001', '10001', '10001', '10001', '10001', '11110'],
  E: ['11111', '10000', '10000', '11110', '10000', '10000', '11111'],
  F: ['11111', '10000', '10000', '11110', '10000', '10000', '10000'],
  G: ['01110', '10001', '10000', '10111', '10001', '10001', '01111'],
  H: ['10001', '10001', '10001', '11111', '10001', '10001', '10001'],
  I: ['01110', '00100', '00100', '00100', '00100', '00100', '01110'],
  J: ['00111', '00010', '00010', '00010', '00010', '10010', '01100'],
  K: ['10001', '10010', '10100', '11000', '10100', '10010', '10001'],
  L: ['10000', '10000', '10000', '10000', '10000', '10000', '11111'],
  M: ['10001', '11011', '10101', '10101', '10001', '10001', '10001'],
  N: ['10001', '11001', '10101', '10011', '10001', '10001', '10001'],
  O: ['01110', '10001', '10001', '10001', '10001', '10001', '01110'],
  P: ['11110', '10001', '10001', '11110', '10000', '10000', '10000'],
  Q: ['01110', '10001', '10001', '10001', '10101', '10010', '01101'],
  R: ['11110', '10001', '10001', '11110', '10100', '10010', '10001'],
  S: ['01111', '10000', '10000', '01110', '00001', '00001', '11110'],
  T: ['11111', '00100', '00100', '00100', '00100', '00100', '00100'],
  U: ['10001', '10001', '10001', '10001', '10001', '10001', '01110'],
  V: ['10001', '10001', '10001', '10001', '10001', '01010', '00100'],
  W: ['10001', '10001', '10001', '10101', '10101', '11011', '10001'],
  X: ['10001', '10001', '01010', '00100', '01010', '10001', '10001'],
  Y: ['10001', '10001', '01010', '00100', '00100', '00100', '00100'],
  Z: ['11111', '00001', '00010', '00100', '01000', '10000', '11111'],
  '0': ['01110', '10001', '10011', '10101', '11001', '10001', '01110'],
  '1': ['00100', '01100', '00100', '00100', '00100', '00100', '01110'],
  '2': ['01110', '10001', '00001', '00110', '01000', '10000', '11111'],
  '3': ['11111', '00010', '00100', '00010', '00001', '10001', '01110'],
  '4': ['00010', '00110', '01010', '10010', '11111', '00010', '00010'],
  '5': ['11111', '10000', '11110', '00001', '00001', '10001', '01110'],
  '6': ['00110', '01000', '10000', '11110', '10001', '10001', '01110'],
  '7': ['11111', '00001', '00010', '00100', '01000', '01000', '01000'],
  '8': ['01110', '10001', '10001', '01110', '10001', '10001', '01110'],
  '9': ['01110', '10001', '10001', '01111', '00001', '00010', '01100'],
  ' ': ['00000', '00000', '00000', '00000', '00000', '00000', '00000'],
  '.': ['00000', '00000', '00000', '00000', '00000', '01100', '01100'],
  ',': ['00000', '00000', '00000', '00000', '01100', '00100', '01000'],
  ':': ['00000', '01100', '01100', '00000', '01100', '01100', '00000'],
  ';': ['00000', '01100', '01100', '00000', '01100', '00100', '01000'],
  '!': ['00100', '00100', '00100', '00100', '00100', '00000', '00100'],
  '?': ['01110', '10001', '00001', '00110', '00100', '00000', '00100'],
  "'": ['00100', '00100', '01000', '00000', '00000', '00000', '00000'],
  '-': ['00000', '00000', '00000', '01110', '00000', '00000', '00000'],
  '(': ['00010', '00100', '01000', '01000', '01000', '00100', '00010'],
  ')': ['01000', '00100', '00010', '00010', '00010', '00100', '01000'],
  '/': ['00001', '00010', '00010', '00100', '01000', '01000', '10000'],
  '%': ['11001', '11010', '00010', '00100', '01000', '01011', '10011'],
  '&': ['01100', '10010', '10100', '01000', '10101', '10010', '01101'],
  '+': ['00000', '00100', '00100', '11111', '00100', '00100', '00000'],
  '=': ['00000', '00000', '11111', '00000', '11111', '00000', '00000'],
  $: ['00100', '01111', '10100', '01110', '00101', '11110', '00100'],
  '"': ['01010', '01010', '00000', '00000', '00000', '00000', '00000'],
  '•': ['00000', '00000', '01100', '01100', '01100', '00000', '00000'],
};

const CHAR_W = 6; // 5 pixels + 1 pixel gap, times the scale
const CHAR_H = 7;

function textWidth(text: string, scale: number): number {
  return text.length * CHAR_W * scale - scale;
}

function drawText(cv: Canvas, text: string, x: number, y: number, scale: number, color: RGB): void {
  let cx = x;
  for (const ch of text.toUpperCase()) {
    const glyph = FONT[ch] ?? FONT['?']!;
    for (let row = 0; row < CHAR_H; row++) {
      const bits = glyph[row]!;
      for (let col = 0; col < 5; col++) {
        if (bits[col] === '1') {
          cv.rect(cx + col * scale, y + row * scale, scale, scale, color);
        }
      }
    }
    cx += CHAR_W * scale;
  }
}

function drawTextCentered(cv: Canvas, text: string, cx: number, y: number, scale: number, color: RGB): void {
  drawText(cv, text, Math.round(cx - textWidth(text, scale) / 2), y, scale, color);
}

// Word-wrap a line into lines that fit maxWidth, at the given scale.
function wrapText(text: string, maxWidth: number, scale: number): string[] {
  const words = text.split(' ');
  const lines: string[] = [];
  let cur = '';
  for (const w of words) {
    const trial = cur ? `${cur} ${w}` : w;
    if (textWidth(trial, scale) <= maxWidth) {
      cur = trial;
    } else {
      if (cur) lines.push(cur);
      cur = w;
    }
  }
  if (cur) lines.push(cur);
  return lines;
}

// A five-pointed star from a centre with an outer radius.
function drawStar(cv: Canvas, cx: number, cy: number, r: number, color: RGB): void {
  for (let i = 0; i < 5; i++) {
    const a = -Math.PI / 2 + (i * 2 * Math.PI) / 5;
    const a2 = a + Math.PI / 5;
    const x1 = cx + Math.round(Math.cos(a) * r);
    const y1 = cy + Math.round(Math.sin(a) * r);
    const x2 = cx + Math.round(Math.cos(a2) * r * 0.42);
    const y2 = cy + Math.round(Math.sin(a2) * r * 0.42);
    cv.tri(cx, cy, x1, y1, x2, y2, color);
  }
}

// ---------------------------------------------------------------- scene pieces

// Lead art: Kim's armoured train arriving in Beijing — green train cars on
// rails under a pale sky, with the flags of China and North Korea flying.
function drawLeadScene(cv: Canvas, x: number, y: number, w: number, h: number): void {
  cv.rect(x, y, w, h, SKY);
  // Sun.
  cv.circle(x + w - 52, y + 44, 26, GOLD);
  // Distant city skyline.
  const skyline: Array<[number, number, number]> = [
    [0, 96, 34], [40, 76, 30], [74, 108, 36], [114, 66, 30], [148, 92, 34],
    [186, 78, 30], [220, 104, 36], [260, 70, 30], [294, 98, 36], [334, 82, 30],
    [368, 106, 28], [400, 74, 30], [430, 96, 26],
  ];
  for (const [bx, bh, bw] of skyline) {
    cv.rect(x + bx, y + h - 96 - bh, bw, bh + 20, [120, 138, 158]);
  }
  // Flag poles: China (red, one big star + small stars) and North Korea
  // (blue-white-red bands with a red star).
  const poleY = y + 18;
  const poleH = 62;
  cv.line(x + 40, poleY, x + 40, poleY + poleH, INK, 3);
  cv.rect(x + 42, poleY, 66, 40, RED);
  drawStar(cv, x + 58, poleY + 20, 9, GOLD);
  drawStar(cv, x + 84, poleY + 10, 4, GOLD);
  drawStar(cv, x + 94, poleY + 18, 4, GOLD);
  drawStar(cv, x + 92, poleY + 30, 4, GOLD);
  drawStar(cv, x + 82, poleY + 34, 4, GOLD);
  cv.line(x + w - 40, poleY, x + w - 40, poleY + poleH, INK, 3);
  cv.rect(x + w - 106, poleY, 64, 40, [0, 66, 160]);
  cv.rect(x + w - 106, poleY + 8, 64, 24, WHITE);
  cv.rect(x + w - 106, poleY + 14, 64, 12, RED);
  drawStar(cv, x + w - 88, poleY + 20, 7, RED);
  // Ground and rails.
  cv.rect(x, y + h - 76, w, 76, [96, 88, 70]);
  cv.rect(x, y + h - 76, w, 6, [70, 64, 50]);
  cv.rect(x, y + h - 34, w, 4, [60, 60, 60]);
  // The armoured train: three dark-green cars with lit windows.
  const trainY = y + h - 132;
  const trainX = x + 52;
  const carW = 118;
  for (let c = 0; c < 3; c++) {
    const cx0 = trainX + c * (carW + 8);
    cv.rect(cx0, trainY, carW, 56, [28, 84, 52]);
    cv.rect(cx0, trainY, carW, 8, [18, 60, 38]);
    for (let wi = 0; wi < 4; wi++) {
      cv.rect(cx0 + 14 + wi * 28, trainY + 18, 18, 16, [255, 214, 120]);
    }
    cv.circle(cx0 + 24, trainY + 56, 9, INK);
    cv.circle(cx0 + carW - 24, trainY + 56, 9, INK);
  }
  // Locomotive nose.
  cv.rect(trainX - 34, trainY + 10, 34, 46, [18, 60, 38]);
  cv.circle(trainX - 30, trainY + 26, 6, [255, 240, 180]);
}

// Small icon scenes for the six grid cells, each drawn in a band w x h.
function drawIconDesert(cv: Canvas, x: number, y: number, w: number, h: number): void {
  cv.rect(x, y, w, h, [238, 214, 164]);
  cv.circle(x + w - 30, y + 22, 16, [232, 150, 40]);
  cv.halfDisc(x + 30, y + h, 46, [216, 178, 110], true);
  cv.halfDisc(x + w - 40, y + h, 58, [200, 160, 96], true);
  // A torn ribbon: the Quad coming apart.
  cv.line(x + 14, y + 16, x + 62, y + 30, RED, 4);
  cv.line(x + 62, y + 30, x + 96, y + 14, RED, 4);
  cv.line(x + 96, y + 14, x + 128, y + 28, RED, 4);
}

function drawIconWheat(cv: Canvas, x: number, y: number, w: number, h: number): void {
  cv.rect(x, y, w, h, [240, 232, 208]);
  // Three wheat stalks.
  for (const [sx, sh] of [[w * 0.3, 52], [w * 0.5, 62], [w * 0.7, 50]] as Array<[number, number]>) {
    const bx = x + sx;
    cv.line(bx, y + h - 6, bx, y + h - 6 - sh, [150, 110, 40], 3);
    for (let g = 0; g < 4; g++) {
      const gy = y + h - 10 - sh + g * 11;
      cv.line(bx, gy, bx - 9, gy + 5, GOLD, 3);
      cv.line(bx, gy, bx + 9, gy + 5, GOLD, 3);
    }
  }
  // A bowl.
  cv.halfDisc(x + w / 2, y + h - 4, 26, RED, false);
  cv.rect(x + w / 2 - 30, y + h - 10, 60, 6, RED);
}

function drawIconElNino(cv: Canvas, x: number, y: number, w: number, h: number): void {
  cv.rect(x, y, w, h, [206, 226, 240]);
  // Blazing sun.
  cv.circle(x + 52, y + 30, 20, [238, 120, 30]);
  for (let i = 0; i < 8; i++) {
    const a = (i * Math.PI) / 4;
    cv.line(
      x + 52 + Math.round(Math.cos(a) * 26), y + 30 + Math.round(Math.sin(a) * 26),
      x + 52 + Math.round(Math.cos(a) * 34), y + 30 + Math.round(Math.sin(a) * 34),
      [238, 120, 30], 3,
    );
  }
  // Warm sea waves.
  for (let r = 0; r < 3; r++) {
    const wy = y + 52 + r * 10;
    for (let wx = 0; wx < w; wx += 16) {
      cv.line(x + wx, wy, x + wx + 8, wy - 4, TEAL, 2);
      cv.line(x + wx + 8, wy - 4, x + wx + 16, wy, TEAL, 2);
    }
  }
  // Thermometer, mercury high.
  cv.rect(x + w - 34, y + 14, 10, 44, WHITE);
  cv.rect(x + w - 32, y + 18, 6, 36, RED);
  cv.circle(x + w - 29, y + 62, 10, RED);
}

function drawIconSenate(cv: Canvas, x: number, y: number, w: number, h: number): void {
  cv.rect(x, y, w, h, [224, 228, 234]);
  // Capitol dome.
  cv.halfDisc(x + w / 2, y + 44, 34, WHITE, true);
  cv.rect(x + w / 2 - 40, y + 44, 80, 26, WHITE);
  cv.rect(x + w / 2 - 3, y + 6, 6, 10, GOLD);
  cv.circle(x + w / 2, y + 5, 4, GOLD);
  for (let i = 0; i < 5; i++) {
    cv.rect(x + w / 2 - 34 + i * 14, y + 50, 7, 16, NAVY);
  }
  // A microchip in front.
  cv.rect(x + w - 58, y + h - 34, 40, 28, NAVY);
  cv.rect(x + w - 50, y + h - 26, 24, 12, [120, 200, 150]);
  for (let p = 0; p < 3; p++) {
    cv.line(x + w - 58, y + h - 28 + p * 10, x + w - 66, y + h - 28 + p * 10, GOLD, 2);
    cv.line(x + w - 18, y + h - 28 + p * 10, x + w - 10, y + h - 28 + p * 10, GOLD, 2);
  }
}

function drawIconMedal(cv: Canvas, x: number, y: number, w: number, h: number): void {
  cv.rect(x, y, w, h, [240, 232, 208]);
  // Ribbon.
  cv.line(x + w / 2 - 14, y + 4, x + w / 2 - 8, y + 30, RED, 6);
  cv.line(x + w / 2 + 14, y + 4, x + w / 2 + 8, y + 30, RED, 6);
  // Gold medal.
  cv.circle(x + w / 2, y + 48, 22, GOLD);
  cv.circle(x + w / 2, y + 48, 17, [240, 190, 60]);
  drawStar(cv, x + w / 2, y + 48, 10, [170, 120, 10]);
  // A crack across it.
  cv.line(x + w / 2 - 22, y + 30, x + w / 2 - 6, y + 42, INK, 2);
  cv.line(x + w / 2 - 6, y + 42, x + w / 2 + 8, y + 34, INK, 2);
}

function drawIconQuake(cv: Canvas, x: number, y: number, w: number, h: number): void {
  cv.rect(x, y, w, h, [228, 222, 210]);
  // Two leaning towers.
  cv.rect(x + 26, y + 22, 34, 46, [120, 120, 124]);
  cv.rect(x + 78, y + 30, 30, 38, [90, 92, 96]);
  for (let wy = 0; wy < 3; wy++) {
    cv.rect(x + 32, y + 28 + wy * 14, 8, 8, [255, 230, 130]);
    cv.rect(x + 46, y + 28 + wy * 14, 8, 8, [255, 230, 130]);
    cv.rect(x + 84, y + 36 + wy * 12, 7, 7, [255, 230, 130]);
  }
  // Zigzag crack through the ground.
  cv.line(x + 8, y + h - 8, x + 44, y + h - 22, INK, 3);
  cv.line(x + 44, y + h - 22, x + 76, y + h - 10, INK, 3);
  cv.line(x + 76, y + h - 10, x + 112, y + h - 24, INK, 3);
  cv.line(x + 112, y + h - 24, x + 150, y + h - 10, INK, 3);
}

// ---------------------------------------------------------------- page

interface Story {
  kicker: string;
  headline: string;
  summary: string;
  icon: (cv: Canvas, x: number, y: number, w: number, h: number) => void;
}

const STORIES: Story[] = [
  {
    kicker: 'MIDDLE EAST',
    headline: 'UAE QUITS SUDAN QUAD',
    summary:
      'The UAE walks out of the international group on Sudan, citing differences over how to reach peace.',
    icon: drawIconDesert,
  },
  {
    kicker: 'AFRICA',
    headline: 'UN: $2.8BN TO FIGHT FAMINE',
    summary:
      'Guterres appeals for $2.8 billion as famine risk flashes red across the Horn of Africa.',
    icon: drawIconWheat,
  },
  {
    kicker: 'CLIMATE',
    headline: 'STRONGEST EL NINO EVER',
    summary:
      'The strongest El Nino ever recorded is set to peak in December and January, the UN warns.',
    icon: drawIconElNino,
  },
  {
    kicker: 'TECH',
    headline: 'HUANG GRILLED IN SENATE',
    summary:
      'Nvidia chief Jensen Huang faces a public grilling at the US Senate over AI chips and power.',
    icon: drawIconSenate,
  },
  {
    kicker: 'NORWAY',
    headline: 'NOBEL PRIZE ROW ERUPTS',
    summary:
      'Trump calls the Peace Prize "politically controlled" as Norway moves to axe the committee chief.',
    icon: drawIconMedal,
  },
  {
    kicker: 'TURKEY',
    headline: 'QUAKE SHAKES TURKEY',
    summary:
      'A magnitude 5.5 earthquake strikes Corum province, rattling homes across central Turkey.',
    icon: drawIconQuake,
  },
];

function drawCell(cv: Canvas, story: Story, x: number, y: number, w: number, h: number): void {
  cv.rect(x, y, w, h, WHITE);
  cv.rect(x, y, w, 2, INK);
  const pad = 12;
  drawText(cv, story.kicker, x + pad, y + 10, 1, RED);
  const headLines = wrapText(story.headline, w - pad * 2, 2);
  let ty = y + 28;
  for (const line of headLines) {
    drawText(cv, line, x + pad, ty, 2, INK);
    ty += 18;
  }
  cv.rect(x + pad, ty + 2, 36, 2, RED);
  ty += 12;
  const sumLines = wrapText(story.summary, w - pad * 2, 1);
  for (const line of sumLines.slice(0, 4)) {
    drawText(cv, line, x + pad, ty, 1, [60, 60, 60]);
    ty += 11;
  }
  // Icon band pinned to the bottom of the cell.
  const iconH = 78;
  story.icon(cv, x + pad, y + h - iconH - 8, w - pad * 2, iconH);
}

function drawPage(): Canvas {
  const W = 1024;
  const H = 1024;
  const cv = new Canvas(W, H);
  cv.fill(PAPER);
  // Frame.
  cv.rect(0, 0, W, 4, INK);
  cv.rect(0, H - 4, W, 4, INK);
  cv.rect(0, 0, 4, H, INK);
  cv.rect(W - 4, 0, 4, H, INK);
  cv.rect(10, 10, W - 20, 2, INK);

  // ---- masthead
  drawTextCentered(cv, 'THE WORLD TODAY', W / 2, 26, 5, INK);
  cv.rect(28, 76, W - 56, 3, INK);
  drawTextCentered(cv, 'FRIDAY 4 DECEMBER 2026', W / 2, 88, 3, RED);
  drawTextCentered(cv, 'SEVEN STORIES FROM AROUND THE WORLD', W / 2, 118, 1, [90, 90, 90]);
  cv.rect(28, 140, W - 56, 3, INK);

  // ---- lead story: Kim in Beijing
  const leadY = 152;
  const leadH = 252;
  drawText(cv, 'ASIA  •  LEAD STORY', 28, leadY + 6, 1, RED);
  const leadHead = wrapText('KIM IN BEIJING', 460, 4);
  let ly = leadY + 30;
  for (const line of leadHead) {
    drawText(cv, line, 28, ly, 4, INK);
    ly += 34;
  }
  cv.rect(28, ly + 4, 60, 3, RED);
  ly += 16;
  const leadSum = wrapText(
    "North Korea's Kim Jong Un arrives in Beijing by armoured train for his first state visit to China, for a summit with President Xi Jinping.",
    460,
    2,
  );
  for (const line of leadSum) {
    drawText(cv, line, 28, ly, 2, [50, 50, 50]);
    ly += 20;
  }
  drawLeadScene(cv, 516, leadY, 480, leadH);
  cv.rect(28, leadY + leadH + 8, W - 56, 3, INK);

  // ---- six more stories, 3 x 2 grid
  const gridY = leadY + leadH + 24;
  const cellW = 308;
  const cellH = 246;
  const gapX = 12;
  const gapY = 12;
  for (let i = 0; i < STORIES.length; i++) {
    const col = i % 3;
    const row = Math.floor(i / 3);
    const cx = 28 + col * (cellW + gapX);
    const cy = gridY + row * (cellH + gapY);
    drawCell(cv, STORIES[i]!, cx, cy, cellW, cellH);
  }

  // ---- footer
  const footY = gridY + 2 * cellH + gapY + 8;
  cv.rect(28, footY, W - 56, 3, INK);
  drawTextCentered(cv, 'FRIDAY 4 DECEMBER 2026  •  SEVEN STORIES  •  THE WORLD TODAY', W / 2, footY + 12, 2, INK);
  drawTextCentered(cv, 'DRAWN FROM CODE  •  NO PHOTOGRAPHS', W / 2, footY + 34, 1, [110, 110, 110]);
  return cv;
}

// ---------------------------------------------------------------- entry point

const outDir = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';
mkdirSync(outDir, { recursive: true });
const page = drawPage();
const png = encodePng(page.px, page.width, page.height);
writeFileSync(join(outDir, 'entry.png'), png);
console.log(`wrote ${join(outDir, 'entry.png')} (${png.length} bytes, ${page.width}x${page.height})`);
