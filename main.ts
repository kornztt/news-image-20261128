// THE WORLD TODAY — news image for Saturday 28 November 2026.
// Draws a 1024x1024 newspaper front page in code (own PNG encoder, own
// 5x7 bitmap font, stdlib only, no network) and writes /output/entry.png.
// Stories verified against Reuters on 28 Nov 2026:
//   - Spain votes 29 Nov; 14 found dead on a migrant boat off the Canary
//     Islands; Sanchez seeks a majority, the right leads in the polls.
//   - Black Friday: US shoppers turn to AI to find deals as the holiday
//     season opens.
//   - France: marches shrink — 44,500 protest nationwide, 12,500 in Paris.
//   - Eight nations urge the Palestinian Authority to hold elections by
//     early 2027; Abbas postponed the 28 Nov legislative poll.
//   - Alaska pilot asks the US Supreme Court for his seaplane back,
//     seized over beer found in a passenger's cargo.
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { deflateSync } from 'node:zlib';
import { createHash } from 'node:crypto';

const W = 1024;
const H = 1024;

// ---- palette ----
const PAPER: RGB = [246, 241, 229];
const INK: RGB = [28, 28, 28];
const NAVY: RGB = [22, 35, 63];
const RED: RGB = [179, 32, 44];
const BLUE: RGB = [46, 111, 142];
const DEEPBLUE: RGB = [31, 76, 110];
const TEAL: RGB = [42, 140, 130];
const GOLD: RGB = [198, 148, 52];
const GREY: RGB = [107, 117, 110];
const LIGHTGREY: RGB = [227, 220, 201];
const WHITE: RGB = [255, 255, 255];
const SKY: RGB = [214, 231, 240];

type RGB = [number, number, number];

// ---- raster canvas ----
const px = new Uint8Array(W * H * 3);
function setPixel(x: number, y: number, c: RGB): void {
  if (x < 0 || y < 0 || x >= W || y >= H) return;
  const i = (y * W + x) * 3;
  px[i] = c[0]; px[i + 1] = c[1]; px[i + 2] = c[2];
}
function fillRect(x: number, y: number, w: number, h: number, c: RGB): void {
  const x0 = Math.max(0, x), y0 = Math.max(0, y);
  const x1 = Math.min(W, x + w), y1 = Math.min(H, y + h);
  for (let yy = y0; yy < y1; yy++) {
    for (let xx = x0; xx < x1; xx++) {
      const i = (yy * W + xx) * 3;
      px[i] = c[0]; px[i + 1] = c[1]; px[i + 2] = c[2];
    }
  }
}
function hline(x: number, y: number, w: number, c: RGB): void { fillRect(x, y, w, 1, c); }
function vline(x: number, y: number, h: number, c: RGB): void { fillRect(x, y, 1, h, c); }
function rect(x: number, y: number, w: number, h: number, c: RGB): void {
  hline(x, y, w, c); hline(x, y + h - 1, w, c);
  vline(x, y, h, c); vline(x + w - 1, y, h, c);
}
function line(x0: number, y0: number, x1: number, y1: number, c: RGB): void {
  const dx = Math.abs(x1 - x0), dy = Math.abs(y1 - y0);
  const sx = x0 < x1 ? 1 : -1, sy = y0 < y1 ? 1 : -1;
  let err = dx - dy;
  let x = x0, y = y0;
  for (let n = 0; n < 4000; n++) {
    setPixel(x, y, c);
    if (x === x1 && y === y1) break;
    const e2 = 2 * err;
    if (e2 > -dy) { err -= dy; x += sx; }
    if (e2 < dx) { err += dx; y += sy; }
  }
}
function fillCircle(cx: number, cy: number, r: number, c: RGB): void {
  for (let y = -r; y <= r; y++) {
    const half = Math.floor(Math.sqrt(r * r - y * y));
    for (let x = -half; x <= half; x++) setPixel(cx + x, cy + y, c);
  }
}
function circle(cx: number, cy: number, r: number, c: RGB): void {
  for (let a = 0; a < 360; a += 2) {
    const t = (a * Math.PI) / 180;
    setPixel(Math.round(cx + r * Math.cos(t)), Math.round(cy + r * Math.sin(t)), c);
  }
}
function fillTriangle(x0: number, y0: number, x1: number, y1: number, x2: number, y2: number, c: RGB): void {
  const minX = Math.max(0, Math.min(x0, x1, x2)), maxX = Math.min(W - 1, Math.max(x0, x1, x2));
  const minY = Math.max(0, Math.min(y0, y1, y2)), maxY = Math.min(H - 1, Math.max(y0, y1, y2));
  const d = (y1 - y2) * (x0 - x2) + (x2 - x1) * (y0 - y2);
  if (d === 0) return;
  for (let y = minY; y <= maxY; y++) {
    for (let x = minX; x <= maxX; x++) {
      const a = ((y1 - y2) * (x - x2) + (x2 - x1) * (y - y2)) / d;
      const b = ((y2 - y0) * (x - x2) + (x0 - x2) * (y - y2)) / d;
      const cc = 1 - a - b;
      if (a >= 0 && b >= 0 && cc >= 0) setPixel(x, y, c);
    }
  }
}

// ---- 5x7 bitmap font (own glyphs, rows as 5-bit numbers, bit 4 = left) ----
const FONT: Record<string, number[]> = {
  A: [14, 17, 17, 31, 17, 17, 17], B: [30, 17, 17, 30, 17, 17, 30],
  C: [14, 17, 16, 16, 16, 17, 14], D: [30, 17, 17, 17, 17, 17, 30],
  E: [31, 16, 16, 30, 16, 16, 31], F: [31, 16, 16, 30, 16, 16, 16],
  G: [14, 17, 16, 23, 17, 17, 15], H: [17, 17, 17, 31, 17, 17, 17],
  I: [14, 4, 4, 4, 4, 4, 14], J: [7, 2, 2, 2, 2, 18, 12],
  K: [17, 18, 20, 24, 20, 18, 17], L: [16, 16, 16, 16, 16, 16, 31],
  M: [17, 27, 21, 21, 17, 17, 17], N: [17, 25, 21, 19, 17, 17, 17],
  O: [14, 17, 17, 17, 17, 17, 14], P: [30, 17, 17, 30, 16, 16, 16],
  Q: [14, 17, 17, 17, 21, 18, 13], R: [30, 17, 17, 30, 20, 18, 17],
  S: [15, 16, 16, 14, 1, 1, 30], T: [31, 4, 4, 4, 4, 4, 4],
  U: [17, 17, 17, 17, 17, 17, 14], V: [17, 17, 17, 17, 17, 10, 4],
  W: [17, 17, 17, 21, 21, 27, 17], X: [17, 17, 10, 4, 10, 17, 17],
  Y: [17, 17, 10, 4, 4, 4, 4], Z: [31, 1, 2, 4, 8, 16, 31],
  '0': [14, 17, 19, 21, 25, 17, 14], '1': [4, 12, 4, 4, 4, 4, 14],
  '2': [14, 17, 1, 6, 8, 16, 31], '3': [30, 1, 1, 14, 1, 1, 30],
  '4': [2, 6, 10, 18, 31, 2, 2], '5': [31, 16, 30, 1, 1, 17, 14],
  '6': [14, 16, 16, 30, 17, 17, 14], '7': [31, 1, 2, 4, 8, 8, 8],
  '8': [14, 17, 17, 14, 17, 17, 14], '9': [14, 17, 17, 15, 1, 1, 14],
  '.': [0, 0, 0, 0, 0, 0, 12], ',': [0, 0, 0, 0, 0, 12, 4],
  ':': [0, 12, 0, 0, 0, 12, 0], ';': [0, 12, 0, 0, 12, 4, 8],
  '!': [4, 4, 4, 4, 4, 0, 4], '?': [14, 17, 1, 2, 4, 0, 4],
  "'": [4, 4, 8, 0, 0, 0, 0], '"': [10, 10, 0, 0, 0, 0, 0],
  '-': [0, 0, 0, 14, 0, 0, 0], '/': [1, 1, 2, 4, 8, 16, 16],
  '(': [2, 4, 8, 8, 8, 4, 2], ')': [8, 4, 2, 2, 2, 4, 8],
  '%': [25, 25, 2, 4, 8, 19, 19], '&': [12, 18, 20, 8, 21, 18, 13],
  '+': [0, 4, 4, 14, 4, 4, 0], '=': [0, 0, 31, 0, 31, 0, 0],
  '•': [0, 0, 0, 12, 12, 0, 0], '×': [0, 17, 10, 4, 10, 17, 0],
  '$': [4, 15, 20, 14, 5, 30, 4], '_': [0, 0, 0, 0, 0, 0, 31],
  '>': [8, 4, 2, 1, 2, 4, 8], '<': [2, 4, 8, 16, 8, 4, 2],
  ' ': [0, 0, 0, 0, 0, 0, 0],
};
function charWidth(scale: number): number { return 6 * scale; }
function textWidth(s: string, scale: number): number {
  return s.length * charWidth(scale) - scale;
}
function drawChar(ch: string, x: number, y: number, scale: number, c: RGB): void {
  const g = FONT[ch] || FONT['?'];
  for (let row = 0; row < 7; row++) {
    for (let col = 0; col < 5; col++) {
      if (g[row] & (1 << (4 - col))) {
        fillRect(x + col * scale, y + row * scale, scale, scale, c);
      }
    }
  }
}
function drawText(s: string, x: number, y: number, scale: number, c: RGB): void {
  const up = s.toUpperCase();
  for (let i = 0; i < up.length; i++) {
    drawChar(up[i], x + i * charWidth(scale), y, scale, c);
  }
}
function drawTextCentered(s: string, cx: number, y: number, scale: number, c: RGB): void {
  drawText(s, cx - Math.floor(textWidth(s, scale) / 2), y, scale, c);
}
// Word-wrap a string to lines no wider than maxW (in px) at the given scale.
function wrapText(s: string, scale: number, maxW: number): string[] {
  const words = s.split(' ');
  const lines: string[] = [];
  let cur = '';
  for (const w of words) {
    const trial = cur ? cur + ' ' + w : w;
    if (textWidth(trial, scale) <= maxW || !cur) cur = trial;
    else { lines.push(cur); cur = w; }
  }
  if (cur) lines.push(cur);
  return lines;
}
function drawLines(lines: string[], x: number, y: number, scale: number, c: RGB, gap: number): void {
  lines.forEach((ln, i) => drawText(ln, x, y + i * (7 * scale + gap), scale, c));
}

// ---- PNG encoder (own CRC32 + zlib deflate, deterministic) ----
const CRC_TABLE: number[] = (() => {
  const t: number[] = [];
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t.push(c >>> 0);
  }
  return t;
})();
function crc32(buf: Buffer): number {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}
function pngChunk(type: string, data: Buffer): Buffer {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const body = Buffer.concat([Buffer.from(type, 'ascii'), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(body), 0);
  return Buffer.concat([len, body, crc]);
}
function encodePNG(): Buffer {
  const raw = Buffer.alloc(H * (1 + W * 3));
  for (let y = 0; y < H; y++) {
    raw[y * (1 + W * 3)] = 0; // filter: none
    raw.set(px.subarray(y * W * 3, (y + 1) * W * 3), y * (1 + W * 3) + 1);
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(W, 0); ihdr.writeUInt32BE(H, 4);
  ihdr[8] = 8; ihdr[9] = 2; ihdr[10] = 0; ihdr[11] = 0; ihdr[12] = 0;
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    pngChunk('IHDR', ihdr),
    pngChunk('IDAT', deflateSync(raw, { level: 9 })),
    pngChunk('IEND', Buffer.alloc(0)),
  ]);
}

// ---- illustrations (all drawn in code) ----

// Ballot box + sea with a small boat, for the Spain lead story.
function drawBallotScene(x: number, y: number, w: number, h: number): void {
  fillRect(x, y, w, h, SKY);
  rect(x, y, w, h, GREY);
  // ballot paper sliding into the slot, with a red check
  fillRect(x + 197, y + 30, 60, 66, WHITE);
  rect(x + 197, y + 30, 60, 66, INK);
  line(x + 205, y + 64, x + 217, y + 78, RED);
  line(x + 217, y + 78, x + 245, y + 42, RED);
  line(x + 206, y + 66, x + 218, y + 80, RED);
  line(x + 218, y + 80, x + 246, y + 44, RED);
  // slot + box (box front covers the ballot's bottom edge)
  fillRect(x + 122, y + 78, 210, 10, INK);
  fillRect(x + 122, y + 88, 210, 110, NAVY);
  drawText('VOTE', x + 202, y + 128, 2, WHITE);
  // waves at the bottom of the panel
  for (let row = 0; row < 3; row++) {
    const base = y + h - 34 + row * 11;
    for (let xx = x + 4; xx < x + w - 8; xx += 8) {
      const yA = base + Math.round(Math.sin(xx / 38) * 5);
      const yB = base + Math.round(Math.sin((xx + 8) / 38) * 5);
      line(xx, yA, xx + 8, yB, row === 1 ? DEEPBLUE : BLUE);
    }
  }
  // small boat on the waves, right side
  const bx = x + w - 150, by = y + h - 44;
  line(bx, by - 34, bx, by, INK);
  fillTriangle(bx, by - 34, bx, by - 2, bx + 30, by - 2, WHITE);
  fillRect(bx - 34, by, 76, 12, INK);
  fillTriangle(bx + 42, by, bx + 52, by, bx + 42, by + 12, INK);
  fillCircle(bx - 12, by - 6, 4, INK);
  fillCircle(bx + 8, by - 6, 4, INK);
}

// Shopping bag + AI mark, for the Black Friday story.
function drawBagScene(x: number, y: number, w: number, h: number): void {
  fillRect(x, y, w, h, SKY);
  rect(x, y, w, h, GREY);
  drawText('AI', x + 26, y + 44, 4, BLUE);
  // spark above the bag
  const sx = x + w - 70, sy = y + 26;
  line(sx, sy - 12, sx, sy + 12, GOLD);
  line(sx - 12, sy, sx + 12, sy, GOLD);
  line(sx - 8, sy - 8, sx + 8, sy + 8, GOLD);
  line(sx + 8, sy - 8, sx - 8, sy + 8, GOLD);
  // bag
  const bx = x + 118, by = y + 38;
  line(bx + 16, by, bx + 16, by - 18, INK);
  line(bx + 64, by, bx + 64, by - 18, INK);
  line(bx + 16, by - 18, bx + 64, by - 18, INK);
  fillRect(bx, by, 80, 62, RED);
  // price tag with %
  fillRect(bx + 56, by + 30, 44, 28, WHITE);
  rect(bx + 56, by + 30, 44, 28, INK);
  drawText('%', bx + 68, by + 36, 2, RED);
}

// Crowd of heads + placard, for the France story.
function drawCrowdScene(x: number, y: number, w: number, h: number): void {
  fillRect(x, y, w, h, SKY);
  rect(x, y, w, h, GREY);
  // placard
  fillRect(x + 118, y + 12, 96, 26, WHITE);
  rect(x + 118, y + 12, 96, 26, INK);
  drawText('44,500', x + 130, y + 19, 1, RED);
  line(x + 166, y + 38, x + 166, y + 62, INK);
  // heads + shoulders
  const heads = [36, 92, 148, 204, 260, 306];
  for (const hx of heads) {
    fillCircle(x + hx, y + 66, 13, NAVY);
    fillRect(x + hx - 18, y + 79, 36, 21, NAVY);
  }
}

// Globe with land blobs, for the Palestine story.
function drawGlobe(cx: number, cy: number, r: number): void {
  fillCircle(cx, cy, r, BLUE);
  circle(cx, cy, r, WHITE);
  circle(cx, cy, Math.floor(r / 2), WHITE);
  hline(cx - r, cy, 2 * r, WHITE);
  hline(cx - Math.floor(r * 0.86), cy - Math.floor(r / 2), Math.floor(r * 1.72), WHITE);
  hline(cx - Math.floor(r * 0.86), cy + Math.floor(r / 2), Math.floor(r * 1.72), WHITE);
  fillCircle(cx - 22, cy - 26, 15, TEAL);
  fillCircle(cx + 24, cy + 22, 12, TEAL);
  fillCircle(cx + 28, cy - 30, 9, TEAL);
}

// ---- page layout ----
function drawPage(): void {
  fillRect(0, 0, W, H, PAPER);
  // outer border
  fillRect(14, 14, 996, 3, INK);
  fillRect(14, 1007, 996, 3, INK);
  fillRect(14, 14, 3, 996, INK);
  fillRect(1007, 14, 3, 996, INK);

  // masthead
  fillRect(17, 17, 990, 90, NAVY);
  drawTextCentered('THE WORLD TODAY', 512, 44, 5, WHITE);
  fillRect(17, 107, 990, 4, RED);

  // date strip
  drawTextCentered('SATURDAY 28 NOVEMBER 2026', 512, 124, 3, RED);
  fillRect(28, 158, 968, 2, INK);

  // ---- lead story: Spain ----
  drawBallotScene(28, 172, 620, 250);
  drawText('SPAIN • ELECTION EVE', 28, 434, 2, RED);
  drawLines(['SPAIN VOTES AFTER', '14 DIE ON MIGRANT BOAT', 'OFF CANARY ISLANDS'], 28, 458, 3, INK, 4);
  drawLines(wrapText('SANCHEZ SEEKS A MAJORITY AS THE RIGHT LEADS IN THE POLLS', 2, 620), 28, 544, 2, GREY, 4);
  // fact chips
  const chips: [number, string][] = [
    [28, '14 DEAD OFF CANARIES'],
    [236, 'VOTE SUNDAY 29 NOV'],
    [444, 'RIGHT AHEAD IN POLLS'],
  ];
  for (const [cx0, label] of chips) {
    fillRect(cx0, 596, 200, 40, LIGHTGREY);
    rect(cx0, 596, 200, 40, GREY);
    drawTextCentered(label, cx0 + 100, 611, 1, INK);
  }

  // column divider
  vline(656, 172, 468, GREY);

  // ---- story 2: Black Friday ----
  drawBagScene(664, 172, 332, 120);
  drawLines(wrapText('SHOPPERS TURN TO AI FOR BLACK FRIDAY DEALS', 2, 332), 664, 304, 2, INK, 4);
  drawLines(wrapText('US BUYERS HUNT DISCOUNTS AS THE HOLIDAY SEASON OPENS', 1, 332), 664, 348, 1, GREY, 3);
  hline(664, 384, 332, GREY);

  // ---- story 3: France ----
  drawCrowdScene(664, 396, 332, 100);
  drawText('FRANCE MARCHES SHRINK', 664, 508, 2, INK);
  drawLines(wrapText("44,500 PROTEST NATIONWIDE • 12,500 IN PARIS OVER LIVING COSTS AND WOMEN'S SAFETY", 1, 332), 664, 532, 1, GREY, 3);
  hline(664, 572, 332, GREY);

  // ---- story 4: Alaska seaplane ----
  drawLines(wrapText('PILOT ASKS TOP COURT FOR SEAPLANE BACK', 2, 332), 664, 584, 2, INK, 4);
  drawText('ALASKA SEIZED IT OVER BEER IN CARGO', 664, 626, 1, GREY);

  // ---- bottom band: Palestine elections ----
  hline(28, 656, 968, INK);
  drawGlobe(95, 812, 70);
  drawText('MIDDLE EAST', 190, 700, 2, RED);
  drawLines(['8 NATIONS URGE PALESTINE', 'VOTE BY EARLY 2027'], 190, 726, 3, INK, 4);
  drawLines(['ABBAS POSTPONED THE 28 NOV LEGISLATIVE POLL', 'ELECTIONS SOUGHT IN THE FIRST QUARTER OF 2027'], 190, 788, 2, GREY, 4);
  hline(190, 842, 806, LIGHTGREY);
  drawText('AUSTRALIA • BELGIUM • CANADA • FRANCE • LUXEMBOURG • NORWAY • POLAND • UK', 190, 858, 1, INK);

  // footer
  hline(28, 912, 968, INK);
  drawTextCentered('SOURCES: REUTERS • 28 NOVEMBER 2026', 512, 926, 1, GREY);
}

function main(): void {
  drawPage();
  const png = encodePNG();
  const outDir = process.env.MAKEFUN_OUTPUT_DIR || 'out';
  mkdirSync(outDir, { recursive: true });
  const outPath = join(outDir, 'entry.png');
  writeFileSync(outPath, png);
  const sha = createHash('sha256').update(png).digest('hex');
  console.log(`wrote ${outPath} ${png.length} bytes sha256=${sha}`);
}

main();
