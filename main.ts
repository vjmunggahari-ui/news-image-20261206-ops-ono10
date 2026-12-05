// THE SUNDAY WORLD — Sunday 6 December 2026 in one image.
// Fresh build, written in this session. Node 22 stdlib only.
// Writes $MAKEFUN_OUTPUT_DIR/entry.png (1024x1024, <=1 MiB).
// Pure-software rasteriser: 5x7 bitmap font, flat vector scenes, hand-rolled PNG.
import { writeFileSync, readFileSync, mkdirSync } from "node:fs";
import { createHash } from "node:crypto";
import zlib from "node:zlib";

const W = 1024, H = 1024;
const outDir = process.env.MAKEFUN_OUTPUT_DIR;
if (!outDir) throw new Error("MAKEFUN_OUTPUT_DIR is not set");

// ---------- palette (newsprint) ----------
const PAPER = [248, 244, 233];
const INK = [16, 16, 16];
const RED = [158, 24, 32];
const NAVY = [26, 48, 88];
const GREY = [112, 110, 102];
const LIGHT = [233, 227, 211];
const GOLD = [172, 128, 36];
const GREEN = [34, 92, 50];
const BLUE = [40, 90, 138];
const SKIN = [214, 178, 138];
const ORANGE = [198, 96, 24];
const TEAL = [24, 110, 104];

// ---------- framebuffer ----------
const fb = new Uint8Array(W * H * 3);
function paint(c) { for (let i = 0; i < W * H; i++) { fb[i * 3] = c[0]; fb[i * 3 + 1] = c[1]; fb[i * 3 + 2] = c[2]; } }
function px(x, y, c) { x = Math.round(x); y = Math.round(y); if (x < 0 || y < 0 || x >= W || y >= H) return; const i = (y * W + x) * 3; fb[i] = c[0]; fb[i + 1] = c[1]; fb[i + 2] = c[2]; }
function rect(x, y, w, h, c) { for (let j = y; j < y + h; j++) for (let i = x; i < x + w; i++) px(i, j, c); }
function hline(x, y, w, c, t = 1) { rect(x, y, w, t, c); }
function vline(x, y, h, c, t = 1) { rect(x, y, t, h, c); }
function line(x0, y0, x1, y1, c) {
  x0 = Math.round(x0); y0 = Math.round(y0); x1 = Math.round(x1); y1 = Math.round(y1);
  const dx = Math.abs(x1 - x0), dy = -Math.abs(y1 - y0);
  const sx = x0 < x1 ? 1 : -1, sy = y0 < y1 ? 1 : -1;
  let e = dx + dy, x = x0, y = y0;
  for (;;) { px(x, y, c); if (x === x1 && y === y1) break; const e2 = 2 * e; if (e2 >= dy) { e += dy; x += sx; } if (e2 <= dx) { e += dx; y += sy; } }
}
function circle(cx, cy, r, c, fill = true) {
  for (let y = -r; y <= r; y++) for (let x = -r; x <= r; x++) {
    const d = x * x + y * y;
    if (fill ? d <= r * r : (d <= r * r && d >= (r - 1) * (r - 1))) px(cx + x, cy + y, c);
  }
}
function tri(x0, y0, x1, y1, x2, y2, c) {
  const minX = Math.max(0, Math.min(x0, x1, x2)), maxX = Math.min(W - 1, Math.max(x0, x1, x2));
  const minY = Math.max(0, Math.min(y0, y1, y2)), maxY = Math.min(H - 1, Math.max(y0, y1, y2));
  const d = (x1 - x0) * (y2 - y0) - (y1 - y0) * (x2 - x0);
  if (!d) return;
  for (let y = minY; y <= maxY; y++) for (let x = minX; x <= maxX; x++) {
    const a = ((x1 - x) * (y2 - y) - (y1 - y) * (x2 - x)) / d;
    const b = ((x2 - x) * (y0 - y) - (y2 - y) * (x0 - x)) / d;
    const g = 1 - a - b;
    if (a >= 0 && b >= 0 && g >= 0) px(x, y, c);
  }
}
function frame(x, y, w, h, c, t = 1) { hline(x, y, w, c, t); hline(x, y + h - t, w, c, t); vline(x, y, h, c, t); vline(x + w - t, y, h, c, t); }

// ---------- 5x7 bitmap font (all caps) ----------
// Each glyph: 7 rows of 5 chars, '#' = ink.
const FONT = {
"A": [".###.", "#...#", "#...#", "#####", "#...#", "#...#", "#...#"],
"B": ["####.", "#...#", "#...#", "####.", "#...#", "#...#", "####."],
"C": [".####", "#....", "#....", "#....", "#....", "#....", ".####"],
"D": ["####.", "#...#", "#...#", "#...#", "#...#", "#...#", "####."],
"E": ["#####", "#....", "#....", "####.", "#....", "#....", "#####"],
"F": ["#####", "#....", "#....", "####.", "#....", "#....", "#...."],
"G": [".####", "#....", "#....", "#.###", "#...#", "#...#", ".###."],
"H": ["#...#", "#...#", "#...#", "#####", "#...#", "#...#", "#...#"],
"I": ["#####", "..#..", "..#..", "..#..", "..#..", "..#..", "#####"],
"J": ["..###", "...#.", "...#.", "...#.", "...#.", "#..#.", ".##.."],
"K": ["#...#", "#..#.", "#.#..", "##...", "#.#..", "#..#.", "#...#"],
"L": ["#....", "#....", "#....", "#....", "#....", "#....", "#####"],
"M": ["#...#", "##.##", "#.#.#", "#.#.#", "#...#", "#...#", "#...#"],
"N": ["#...#", "##..#", "#.#.#", "#..##", "#...#", "#...#", "#...#"],
"O": [".###.", "#...#", "#...#", "#...#", "#...#", "#...#", ".###."],
"P": ["####.", "#...#", "#...#", "####.", "#....", "#....", "#...."],
"Q": [".###.", "#...#", "#...#", "#...#", "#.#.#", "#..#.", ".##.#"],
"R": ["####.", "#...#", "#...#", "####.", "#.#..", "#..#.", "#...#"],
"S": [".####", "#....", "#....", ".###.", "....#", "....#", "####."],
"T": ["#####", "..#..", "..#..", "..#..", "..#..", "..#..", "..#.."],
"U": ["#...#", "#...#", "#...#", "#...#", "#...#", "#...#", ".###."],
"V": ["#...#", "#...#", "#...#", "#...#", "#...#", ".#.#.", "..#.."],
"W": ["#...#", "#...#", "#...#", "#.#.#", "#.#.#", "##.##", "#...#"],
"X": ["#...#", "#...#", ".#.#.", "..#..", ".#.#.", "#...#", "#...#"],
"Y": ["#...#", "#...#", ".#.#.", "..#..", "..#..", "..#..", "..#.."],
"Z": ["#####", "....#", "...#.", "..#..", ".#...", "#....", "#####"],
"0": [".###.", "#..##", "#.#.#", "##..#", "#...#", "#...#", ".###."],
"1": ["..#..", ".##..", "..#..", "..#..", "..#..", "..#..", ".###."],
"2": [".###.", "#...#", "....#", "...#.", "..#..", ".#...", "#####"],
"3": ["####.", "....#", "....#", ".###.", "....#", "....#", "####."],
"4": ["...#.", "..##.", ".#.#.", "#..#.", "#####", "...#.", "...#."],
"5": ["#####", "#....", "####.", "....#", "....#", "#...#", ".###."],
"6": [".###.", "#....", "#....", "####.", "#...#", "#...#", ".###."],
"7": ["#####", "....#", "...#.", "...#.", "..#..", "..#..", "..#.."],
"8": [".###.", "#...#", "#...#", ".###.", "#...#", "#...#", ".###."],
"9": [".###.", "#...#", "#...#", ".####", "....#", "....#", ".###."],
".": [".....", ".....", ".....", ".....", ".....", ".##..", ".##.."],
",": [".....", ".....", ".....", ".....", ".....", ".##..", ".#..."],
":": [".....", ".##..", ".##..", ".....", ".##..", ".##..", "....."],
";": [".....", ".##..", ".##..", ".....", ".##..", ".#...", "#...."],
"'": ["..#..", "..#..", ".#...", ".....", ".....", ".....", "....."],
'"': [".#.#.", ".#.#.", ".....", ".....", ".....", ".....", "....."],
"!": ["..#..", "..#..", "..#..", "..#..", "..#..", ".....", "..#.."],
"?": [".###.", "#...#", "....#", "...#.", "..#..", ".....", "..#.."],
"-": [".....", ".....", ".....", "#####", ".....", ".....", "....."],
"/": ["....#", "....#", "...#.", "..#..", ".#...", "#....", "#...."],
"(": ["...##", "..#..", ".#...", ".#...", ".#...", "..#..", "...##"],
")": ["##...", "..#..", "...#.", "...#.", "...#.", "..#..", "##..."],
"%": ["##..#", "##.#.", "....#", "...#.", "..#..", ".#...", "#.##.", "#..##"],
"$": ["..#..", ".####", "#.#.#", "#.#..", ".###.", "..#.#", "####.", "..#.."],
"&": [".##..", "#..#.", "#..#.", ".#...", "#.#.#", "#..#.", ".##.#"],
"+": [".....", "..#..", "..#..", "#####", "..#..", "..#..", "....."],
"=": [".....", ".....", "#####", ".....", "#####", ".....", "....."],
"*": [".....", ".#.#.", "..#..", "#####", "..#..", ".#.#.", "....."],
"_": [".....", ".....", ".....", ".....", ".....", ".....", "#####"],
" ": [".....", ".....", ".....", ".....", ".....", ".....", "....."],
"#": [".#.#.", ".#.#.", "#####", ".#.#.", "#####", ".#.#.", ".#.#."],
"@": [".###.", "#...#", "#.###", "#.#.#", "#.###", "#....", ".###."],
};

// ---------- text ----------
function glyph(ch) {
  if (ch >= "a" && ch <= "z") ch = ch.toUpperCase();
  return FONT[ch] || FONT["?"];
}
function textW(s, sc) { return s.length * 6 * sc - sc; }
function drawText(x, y, s, sc, c) {
  let cx = x;
  for (const ch of s) {
    const g = glyph(ch);
    for (let r = 0; r < 7; r++) for (let col = 0; col < 5; col++) {
      if (g[r][col] === "#") rect(cx + col * sc, y + r * sc, sc, sc, c);
    }
    cx += 6 * sc;
  }
  return cx;
}
function wrap(s, maxChars) {
  const words = s.split(" ");
  const lines = []; let cur = "";
  for (const w of words) {
    if (!cur) { cur = w; continue; }
    if (cur.length + 1 + w.length <= maxChars) cur += " " + w;
    else { lines.push(cur); cur = w; }
  }
  if (cur) lines.push(cur);
  return lines;
}
function para(x, y, s, sc, c, maxChars, lh) {
  const lines = wrap(s, maxChars);
  lines.forEach((ln, i) => drawText(x, y + i * lh, ln, sc, c));
  return y + lines.length * lh;
}
function centerText(x, w, y, s, sc, c) {
  drawText(x + Math.floor((w - textW(s, sc)) / 2), y, s, sc, c);
}
// ---------- drawn scenes (flat vector, each in its own box) ----------
function sceneMine(x, y, w, h) {
  rect(x, y, w, h, [214, 190, 150]);
  tri(x, y + h, x + w * 0.30, y + h * 0.25, x + w * 0.62, y + h, [120, 92, 62]);
  tri(x + w * 0.45, y + h, x + w * 0.78, y + h * 0.12, x + w, y + h, [96, 74, 50]);
  rect(x, y + h * 0.72, w, h * 0.28, [70, 56, 40]);
  // headframe
  const hx = x + w * 0.62, hy = y + h * 0.30;
  line(hx, hy + h * 0.42, hx + w * 0.06, hy, INK); line(hx + w * 0.14, hy + h * 0.42, hx + w * 0.08, hy, INK);
  line(hx, hy + h * 0.42, hx + w * 0.14, hy + h * 0.42, INK);
  rect(hx + w * 0.02, hy - h * 0.06, w * 0.10, h * 0.06, INK);
  line(hx + w * 0.07, hy, hx + w * 0.07, hy + h * 0.42, GREY);
  // truck
  rect(x + w * 0.10, y + h * 0.78, w * 0.22, h * 0.12, GOLD);
  rect(x + w * 0.32, y + h * 0.80, w * 0.08, h * 0.10, NAVY);
  circle(x + w * 0.15, y + h * 0.92, 4, INK); circle(x + w * 0.27, y + h * 0.92, 4, INK);
  // fence + figures
  for (let i = 0; i < 8; i++) vline(x + 6 + i * Math.floor(w / 8), y + h * 0.60, h * 0.12, INK);
  hline(x, y + h * 0.60, w, INK); hline(x, y + h * 0.68, w, INK);
}
function sceneJet(x, y, w, h) {
  rect(x, y, w, h, [168, 196, 222]);
  rect(x, y + h * 0.62, w, h * 0.38, [28, 74, 110]);
  for (let i = 0; i < 5; i++) { const wx = x + 10 + i * 34; line(wx, y + h * 0.70, wx + 12, y + h * 0.66, [200, 220, 235]); }
  // jet
  const jx = x + w * 0.22, jy = y + h * 0.28;
  line(jx - w * 0.18, jy + h * 0.10, jx, jy + h * 0.06, [240, 240, 240]);
  tri(jx, jy, jx + w * 0.44, jy + h * 0.06, jx, jy + h * 0.14, NAVY);
  tri(jx + w * 0.10, jy, jx + w * 0.20, jy - h * 0.16, jx + w * 0.26, jy, NAVY);
  tri(jx + w * 0.10, jy + h * 0.14, jx + w * 0.20, jy + h * 0.30, jx + w * 0.26, jy + h * 0.14, NAVY);
  circle(jx + w * 0.38, jy + h * 0.07, 3, ORANGE);
  // drone boat
  const bx = x + w * 0.60, by = y + h * 0.72;
  rect(bx, by, w * 0.22, h * 0.08, [240, 240, 240]);
  rect(bx + w * 0.07, by - h * 0.10, w * 0.08, h * 0.10, NAVY);
  circle(bx + w * 0.11, by - h * 0.14, 3, RED);
  // parachute
  circle(x + w * 0.82, y + h * 0.22, 8, [240, 240, 240], false);
  line(x + w * 0.82, y + h * 0.30, x + w * 0.82, y + h * 0.42, INK);
}
function sceneFlag(x, y, w, h) {
  rect(x, y, w, h, [196, 206, 214]);
  rect(x, y + h * 0.80, w, h * 0.20, [52, 84, 52]);
  // pole + flag at half mast
  vline(x + w * 0.20, y + h * 0.10, h * 0.72, INK, 3);
  circle(x + w * 0.20, y + h * 0.10, 3, GOLD);
  rect(x + w * 0.20, y + h * 0.22, w * 0.42, h * 0.22, [158, 24, 32]);
  for (let i = 0; i < 3; i++) hline(x + w * 0.20, y + h * 0.26 + i * 6, w * 0.42, [240, 240, 240]);
  rect(x + w * 0.20, y + h * 0.22, w * 0.16, h * 0.12, NAVY);
  // courthouse steps
  rect(x + w * 0.62, y + h * 0.62, w * 0.34, h * 0.06, LIGHT);
  rect(x + w * 0.66, y + h * 0.56, w * 0.26, h * 0.06, LIGHT);
  rect(x + w * 0.70, y + h * 0.40, w * 0.18, h * 0.16, LIGHT);
  tri(x + w * 0.68, y + h * 0.40, x + w * 0.90, y + h * 0.40, x + w * 0.79, y + h * 0.30, NAVY);
}
function sceneTunnel(x, y, w, h) {
  rect(x, y, w, h, [40, 38, 36]);
  // tunnel arch
  for (let r = 0; r < h * 0.55; r++) { const ww = Math.floor(Math.sqrt(Math.max(0, (h * 0.55) * (h * 0.55) - r * r)) * 0.9); rect(x + w / 2 - ww, y + h * 0.10 + r, ww * 2, 1, [150, 146, 138]); }
  // fire
  tri(x + w * 0.30, y + h * 0.95, x + w * 0.50, y + h * 0.45, x + w * 0.70, y + h * 0.95, ORANGE);
  tri(x + w * 0.40, y + h * 0.95, x + w * 0.50, y + h * 0.60, x + w * 0.60, y + h * 0.95, GOLD);
  circle(x + w * 0.50, y + h * 0.40, 6, [240, 220, 120]);
  // smoke
  circle(x + w * 0.28, y + h * 0.28, 7, GREY); circle(x + w * 0.40, y + h * 0.20, 9, GREY); circle(x + w * 0.58, y + h * 0.26, 7, GREY);
  // road + truck silhouette
  rect(x, y + h * 0.88, w, h * 0.12, [60, 58, 54]);
  rect(x + w * 0.12, y + h * 0.78, w * 0.16, h * 0.10, [120, 116, 110]);
  circle(x + w * 0.16, y + h * 0.90, 3, INK); circle(x + w * 0.24, y + h * 0.90, 3, INK);
}
function sceneBitcoin(x, y, w, h) {
  rect(x, y, w, h, [240, 232, 210]);
  // falling chart
  line(x + 8, y + h * 0.25, x + w * 0.30, y + h * 0.35, RED);
  line(x + w * 0.30, y + h * 0.35, x + w * 0.52, y + h * 0.30, RED);
  line(x + w * 0.52, y + h * 0.30, x + w * 0.72, y + h * 0.62, RED);
  line(x + w * 0.72, y + h * 0.62, x + w - 8, y + h * 0.78, RED);
  for (let i = 1; i < 5; i++) hline(x + 6, y + i * Math.floor(h / 5), w - 12, [200, 192, 172]);
  // coin
  circle(x + w * 0.72, y + h * 0.30, 16, GOLD);
  circle(x + w * 0.72, y + h * 0.30, 16, GOLD, false);
  drawText(x + w * 0.72 - 7, y + h * 0.30 - 7, "B", 1, [120, 84, 10]);
  drawText(x + 8, y + h * 0.82, "$49,752", 1, RED);
}
function sceneChess(x, y, w, h) {
  rect(x, y, w, h, [232, 222, 200]);
  // Full-width one-rank checker band along the bottom of the strip.
  const s = 12;
  for (let c = 0; c < Math.floor(w / s); c++)
    rect(x + c * s, y + h - s, s, s, c % 2 ? [240, 232, 210] : INK);
  // White king (left) and black queen (right) standing on the band.
  const by = y + h - s;
  circle(x + w * 0.30, by - 8, 8, [250, 248, 240]);
  rect(x + w * 0.30 - 7, by - 20, 14, 7, [250, 248, 240]);
  tri(x + w * 0.30 - 7, by - 20, x + w * 0.30 + 7, by - 20, x + w * 0.30, by - 26, [250, 248, 240]);
  circle(x + w * 0.68, by - 8, 8, [30, 30, 30]);
  rect(x + w * 0.68 - 7, by - 20, 14, 7, [30, 30, 30]);
  tri(x + w * 0.68 - 7, by - 20, x + w * 0.68 + 7, by - 20, x + w * 0.68, by - 26, [30, 30, 30]);
  drawText(x + w * 0.47, by - 16, "VS", 2, RED);
}
function sceneBallot(x, y, w, h) {
  rect(x, y, w, h, [226, 232, 224]);
  // ballot box
  rect(x + w * 0.22, y + h * 0.45, w * 0.56, h * 0.45, NAVY);
  rect(x + w * 0.18, y + h * 0.38, w * 0.64, h * 0.08, INK);
  // ballot going in
  rect(x + w * 0.42, y + h * 0.16, w * 0.16, h * 0.24, [250, 250, 248]);
  drawText(x + w * 0.44, y + h * 0.18, "X", 1, RED);
  // tick marks
  line(x + w * 0.10, y + h * 0.55, x + w * 0.14, y + h * 0.62, GREEN);
  line(x + w * 0.14, y + h * 0.62, x + w * 0.20, y + h * 0.48, GREEN);
  circle(x + w * 0.82, y + h * 0.22, 10, GOLD);
  drawText(x + w * 0.80, y + h * 0.20, "3", 1, INK);
}
function scenePlane(x, y, w, h) {
  rect(x, y, w, h, [178, 204, 228]);
  // capitol dome
  rect(x + w * 0.10, y + h * 0.62, w * 0.80, h * 0.30, [240, 236, 224]);
  circle(x + w * 0.50, y + h * 0.62, Math.floor(w * 0.16), [240, 236, 224]);
  rect(x + w * 0.48, y + h * 0.38, w * 0.04, h * 0.10, [240, 236, 224]);
  // plane
  const px0 = x + w * 0.55, py0 = y + h * 0.24;
  tri(px0, py0, px0 + w * 0.34, py0 + h * 0.05, px0, py0 + h * 0.10, [250, 250, 248]);
  tri(px0 + w * 0.08, py0, px0 + w * 0.16, py0 - h * 0.12, px0 + w * 0.22, py0, [250, 250, 248]);
  circle(px0 + w * 0.30, py0 + h * 0.05, 2, RED);
  // falling leaflets
  for (let i = 0; i < 5; i++) { const lx = x + w * (0.30 + i * 0.05), ly = y + h * (0.38 + i * 0.07); rect(lx, ly, 7, 9, [250, 250, 248]); line(lx, ly + 4, lx + 7, ly + 4, INK); }
  // peace sign on wing
  circle(px0 + w * 0.12, py0 + h * 0.05, 4, TEAL, false);
}
function sceneVolcano(x, y, w, h) {
  rect(x, y, w, h, [60, 52, 58]);
  tri(x, y + h, x + w * 0.50, y + h * 0.28, x + w, y + h, [150, 112, 84]);
  tri(x + w * 0.30, y + h, x + w * 0.50, y + h * 0.28, x + w * 0.70, y + h, [120, 88, 66]);
  // fountain
  for (let i = 0; i < 9; i++) { const fx = x + w * 0.50 + (i - 4) * 4; line(fx, y + h * 0.28, fx + (i - 4) * 2, y + h * 0.28 - 26 + Math.abs(i - 4) * 3, ORANGE); }
  circle(x + w * 0.50, y + h * 0.28, 5, GOLD);
  // lava flow
  rect(x + w * 0.44, y + h * 0.55, w * 0.12, h * 0.45, ORANGE);
  rect(x + w * 0.38, y + h * 0.88, w * 0.30, h * 0.06, ORANGE);
  // stars
  for (const [sx, sy] of [[0.15, 0.15], [0.80, 0.12], [0.88, 0.30], [0.10, 0.35]]) { px(x + w * sx, y + h * sy, [250, 250, 240]); px(x + w * sx + 1, y + h * sy, [250, 250, 240]); }
}
function sceneSolar(x, y, w, h) {
  rect(x, y, w, h, [190, 214, 228]);
  circle(x + w * 0.78, y + h * 0.22, 12, GOLD);
  for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4; line(x + w * 0.78, y + h * 0.22, Math.floor(x + w * 0.78 + Math.cos(a) * 20), Math.floor(y + h * 0.22 + Math.sin(a) * 20), GOLD); }
  // panels
  for (let r = 0; r < 2; r++) for (let c = 0; c < 3; c++) {
    const px0 = x + w * 0.10 + c * w * 0.28, py0 = y + h * 0.48 + r * h * 0.22;
    rect(px0, py0, w * 0.24, h * 0.18, NAVY);
    hline(px0, py0 + h * 0.06, w * 0.24, [120, 160, 200]); hline(px0, py0 + h * 0.12, w * 0.24, [120, 160, 200]);
    vline(px0 + w * 0.08, py0, h * 0.18, [120, 160, 200]); vline(px0 + w * 0.16, py0, h * 0.18, [120, 160, 200]);
  }
  rect(x, y + h * 0.90, w, h * 0.10, GREEN);
}
function sceneAsteroid(x, y, w, h) {
  rect(x, y, w, h, [14, 16, 28]);
  for (const [sx, sy] of [[0.1, 0.2], [0.25, 0.1], [0.7, 0.15], [0.85, 0.4], [0.15, 0.7], [0.9, 0.75]]) { px(x + w * sx, y + h * sy, [240, 240, 230]); }
  // asteroid
  circle(x + w * 0.30, y + h * 0.55, 18, [150, 138, 122]);
  circle(x + w * 0.24, y + h * 0.50, 4, [110, 100, 86]); circle(x + w * 0.36, y + h * 0.62, 5, [110, 100, 86]);
  // spacecraft + sampler arm
  rect(x + w * 0.62, y + h * 0.30, w * 0.18, h * 0.12, [220, 222, 226]);
  rect(x + w * 0.60, y + h * 0.24, w * 0.22, h * 0.04, GOLD);
  line(x + w * 0.62, y + h * 0.42, x + w * 0.48, y + h * 0.52, [220, 222, 226]);
  circle(x + w * 0.48, y + h * 0.52, 3, GOLD);
}
function sceneFootball(x, y, w, h) {
  rect(x, y, w, h, [52, 104, 52]);
  // goal
  rect(x + w * 0.12, y + h * 0.18, w * 0.76, h * 0.55, [250, 250, 248]);
  for (let i = 0; i < 7; i++) vline(x + w * 0.12 + i * Math.floor(w * 0.76 / 6), y + h * 0.18, h * 0.55, [200, 200, 190]);
  for (let i = 0; i < 5; i++) hline(x + w * 0.12, y + h * 0.18 + i * Math.floor(h * 0.55 / 4), w * 0.76, [200, 200, 190]);
  // ball
  circle(x + w * 0.50, y + h * 0.82, 11, [250, 250, 248]);
  circle(x + w * 0.50, y + h * 0.82, 4, INK);
  for (let i = 0; i < 5; i++) { const a = i * Math.PI * 2 / 5; line(x + w * 0.50, y + h * 0.82, Math.floor(x + w * 0.50 + Math.cos(a) * 10), Math.floor(y + h * 0.82 + Math.sin(a) * 10), INK); }
}
// ---------- story data (all verified live 5-6 Dec 2026, 2+ sources each) ----------
// Evidence: OFFICIAL = government/agency statement. REPORTED = press/agency report. CLAIM = unverified claim.
const LEAD = {
  h: ["SIEGE ENDS IN BLOOD", "AT REKO DIQ MINE", "8 HOSTAGES KILLED"],
  deck: "BLF gunmen killed 8 hostages; troops killed all 7 attackers, freed the rest. Army confirms 8 dead.",
  src: "CNN / AL JAZEERA", date: "5-6 DEC", ev: "REPORTED",
  kpi: [["8", "HOSTAGES KILLED"], ["30", "HOSTAGES SEIZED"], ["1,251", "EVACUATED"], ["14", "WOUNDED"]],
};
const CARDS = [
  { k: "MIDDLE EAST", h: "F-16 DOWN OFF HORMUZ - PILOT SAVED BY DRONE BOAT",
    b: "A drone boat pulled the pilot from the sea after the jet went down Friday near the Strait. Cause unknown.",
    s: "WSJ / CNN", d: "5 DEC", e: "REPORTED", a: "AUTHORITY: CENTCOM CONFIRMS RESCUE", scene: sceneJet },
  { k: "NORTH AMERICA", h: "HASAN EXECUTED BY FIRING SQUAD",
    b: "Hasan, 56, died at 1:17pm Saturday at Fort Hood for killing 13 in 2009. First firing squad since WWII.",
    s: "CNN / USA TODAY", d: "5 DEC", e: "OFFICIAL", a: "AUTHORITY: ARMY STATEMENT, FORT HOOD", scene: sceneFlag },
  { k: "EAST ASIA", h: "TUNNEL FIRE IN FUJIAN KILLS 26",
    b: "A lorry's tyres caught fire near the Jikeng Tunnel exit late Friday. 22 died at the scene, four in hospital.",
    s: "CCTV / XINHUA", d: "5 DEC", e: "OFFICIAL", a: "AUTHORITY: REUTERS/CCTV - TOLL 26", scene: sceneTunnel },
  { k: "SPORT", h: "GAME 10 TODAY: GUKESH MUST WIN",
    b: "Sindarov leads 5.5-3.5 after a tense Game 9 draw Friday in Geneva. Gukesh has White in Game 10 today, 3pm CET.",
    s: "CHESS.COM / FIDE", d: "6 DEC", e: "OFFICIAL", a: "AUTHORITY: FIDE, GENEVA - GAME 10", scene: sceneChess },
];
// Briefs: headline (scale 4) + source/date/evidence (scale 2) on ONE line each.
// 6 sharply selected items, cut from 9 (fix-2). Every headline + source fits 976px: verified in code.
// Authority is named in the tail: UKMTO warning numbers, the exchange, the government.
const BRIEFS = [
  ["BITCOIN BELOW $50,000", "COINDESK 5 DEC", "REPORTED"],
  ["BARROW SEEKS 3RD TERM", "REUTERS 5 DEC", "REPORTED"],
  ["THREE TANKERS HIT", "UKMTO 230-232, 5 DEC", "REPORTED"],
  ["SAUDI VOWS RESPONSE", "SAUDI GOVT 5 DEC", "OFFICIAL"],
  ["KYIV HIT: 4 KILLED", "REUTERS 5 DEC", "REPORTED"],
  ["SAROV BLAST KILLS 5", "WSJ 4 DEC", "REPORTED"],
];
// Clearly labelled background: stories from 3-4 Dec, NOT today's news.
// Rendered as ONE line in a tinted strip (see drawWeekend).
const WEEKEND_LINE = "BACKGROUND (3-4 DEC): WALTZ TO BE PRESS SECRETARY FROM 1 JAN - BOLTON GETS 6 MONTHS - GONZALEZ BACK IN VENEZUELA";
const TIMELINE = [
  "FRI 15:50 FUJIAN FIRE",
  "SAT 19:17 HASAN EXECUTED",
  "SUN 14:00 CHESS GAME 10",
];

// ---------- card helpers ----------
function evTag(x, y, ev) {
  const c = ev === "OFFICIAL" ? GREEN : ev === "CLAIM" ? RED : NAVY;
  const w = textW(ev, 1) + 8;
  rect(x, y, w, 11, c);
  drawText(x + 4, y + 2, ev, 1, [255, 255, 255]);
  return x + w + 4;
}
// Scale-2 evidence tag: big enough to read at the 300px preview.
function evTag2(x, y, ev) {
  const c = ev === "OFFICIAL" ? GREEN : ev === "CLAIM" ? RED : NAVY;
  const w = textW(ev, 2) + 10;
  rect(x, y, w, 16, c);
  drawText(x + 5, y + 1, ev, 2, [255, 255, 255]);
  return x + w + 6;
}
function srcLine(x, y, s, d, ev, auth) {
  const t = "SOURCE: " + s + " - " + d + (auth ? " - " + auth : "");
  drawText(x, y, t, 2, GREY);
  evTag2(x + textW(t, 2) + 8, y - 1, ev);
}
function kicker(x, y, k, c = RED) {
  drawText(x, y, k, 2, c);
  hline(x, y + 16, textW(k, 2), c);
}
// ---------- page layout ----------
function drawCard(x, y, w, h, c) {
  frame(x, y, w, h, INK);
  c.scene(x + 1, y + 1, w - 2, 34);
  kicker(x + 10, y + 40, c.k);
  const hl = wrap(c.h, Math.floor((w - 20) / 18));
  if (hl.length > 2) throw new Error("card headline wraps to " + hl.length + " lines: " + c.k);
  hl.forEach((ln, i) => drawText(x + 10, y + 58 + i * 23, ln, 3, INK));
  const bl = wrap(c.b, Math.floor((w - 20) / 12));
  if (bl.length > 3) throw new Error("card body wraps to " + bl.length + " lines: " + c.k);
  bl.forEach((ln, i) => drawText(x + 10, y + 106 + i * 17, ln, 2, INK));
  // Authority line (fix-2): the verifying authority, on the page, in NAVY.
  drawText(x + 10, y + 160, c.a, 2, NAVY);
  // Source line (own line, clear of the body; tag inline, no separate CLAIM line).
  drawText(x + 10, y + 178, c.s + " - " + c.d, 2, GREY);
  evTag2(x + 10 + textW(c.s + " - " + c.d, 2) + 8, y + 177, c.e);
}
function drawLead() {
  const x = 24, y = 76, w = 976;
  kicker(x, y, "SOUTH ASIA - LEAD STORY");
  LEAD.h.forEach((ln, i) => drawText(x, y + 18 + i * 31, ln, 4, i === 2 ? RED : INK));
  para(x, y + 116, LEAD.deck, 2, INK, 54, 18);
  srcLine(x, y + 158, LEAD.src, LEAD.date, LEAD.ev);
  // scene right
  sceneMine(x + 656, y + 4, 320, 150);
  frame(x + 656, y + 4, 320, 150, INK);
  drawText(x + 656, y + 158, "REKO DIQ CAMP, BALOCHISTAN", 2, GREY);
  // Fix-2: a rule separates the KPI strip from the deck prose.
  hline(x, y + 176, 976, INK);
  // KPI strip: number (scale 3) + label (scale 2) on one line per box.
  const ky = y + 182, kw = Math.floor(976 / 4);
  LEAD.kpi.forEach((k, i) => {
    const bx = x + i * kw;
    rect(bx + 2, ky, kw - 4, 36, LIGHT);
    drawText(bx + 12, ky + 7, k[0], 3, RED);
    drawText(bx + 12 + textW(k[0], 3) + 8, ky + 11, k[1], 2, INK);
  });
}
function drawBriefs() {
  const x = 24, y = 708;
  drawText(x, y, "THE DAY IN BRIEF", 2, INK);
  hline(x + textW("THE DAY IN BRIEF", 2) + 10, y + 7, 976 - textW("THE DAY IN BRIEF", 2) - 10, INK);
  BRIEFS.forEach((b, i) => {
    const iy = y + 22 + i * 34;
    let head = b[0];
    const tail = " - " + b[1];
    const ev = b[2];
    const evC = ev === "OFFICIAL" ? GREEN : NAVY;
    // Trim headline by whole words until the full line fits 976px.
    // Line width = 24 (bullet + gap) + head(4) + tail(2) + 12 (gap) + ev(2).
    while (24 + textW(head, 4) + textW(tail, 2) + 12 + textW(ev, 2) > 976) {
      const sp = head.lastIndexOf(" ");
      if (sp <= 0) break;
      head = head.slice(0, sp);
    }
    drawText(x, iy, "-", 4, RED);
    drawText(x + 24, iy, head, 4, INK);
    const tx = x + 24 + textW(head, 4);
    drawText(tx, iy + 7, tail, 2, GREY);
    drawText(tx + textW(tail, 2) + 12, iy + 7, ev, 2, evC);
  });
}
function drawTimeline() {
  const x = 24, y = 946;
  hline(x, y - 6, 976, INK);
  // Fix-2: grid-aligned — three fixed columns with vertical separators.
  drawText(x, y, "UTC ", 2, RED);
  drawText(x + textW("UTC ", 2), y, TIMELINE[0], 2, INK);
  drawText(x + 325, y, TIMELINE[1], 2, INK);
  drawText(x + 650, y, TIMELINE[2], 2, INK);
  vline(x + 317, y - 2, 18, GREY);
  vline(x + 642, y - 2, 18, GREY);
}
function drawWeekend() {
  const x = 24, y = 966;
  rect(x, y, 976, 20, LIGHT);
  drawText(x + 8, y + 6, WEEKEND_LINE, 1, NAVY);
}
function drawHeader() {
  drawText(24, 8, "COMPILED SUN 6 DEC 2026, 06:00 WIB FROM LIVE REPORTS", 1, GREY);
  const d = "SUNDAY 6 DECEMBER 2026";
  drawText(1000 - textW(d, 2), 8, d, 2, RED);
  drawText(24, 22, "THE SUNDAY WORLD", 5, INK);
  const tag = "14 STORIES - 8 REGIONS - 5 SCENES";
  rect(1000 - textW(tag, 2) - 16, 26, textW(tag, 2) + 16, 24, NAVY);
  drawText(1000 - textW(tag, 2) - 8, 32, tag, 2, [255, 255, 255]);
  hline(24, 66, 976, INK, 3);
  hline(24, 72, 976, INK);
}
function drawFooter() {
  const x = 24, y = 1000;
  hline(x, y, 976, INK, 2);
  drawText(x, y + 6, "DATE CHECK: EVERY STORY NAMES ITS SOURCE AND DATE. EVIDENCE: OFFICIAL = GOVT STATEMENT. REPORTED = PRESS REPORT.", 1, INK);
}
// ---------- PNG encoder (hand-rolled, deterministic) ----------
const CRC_TABLE = (() => {
  const t = new Int32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c;
  }
  return t;
})();
function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}
function chunk(type, data) {
  const out = Buffer.alloc(12 + data.length);
  out.writeUInt32BE(data.length, 0);
  out.write(type, 4, "ascii");
  data.copy(out, 8);
  out.writeUInt32BE(crc32(Buffer.concat([Buffer.from(type, "ascii"), data])), 8 + data.length);
  return out;
}
function encodePNG() {
  const raw = Buffer.alloc(H * (1 + W * 3));
  for (let y = 0; y < H; y++) {
    raw[y * (1 + W * 3)] = 0;
    Buffer.from(fb.buffer, y * W * 3, W * 3).copy(raw, y * (1 + W * 3) + 1);
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(W, 0); ihdr.writeUInt32BE(H, 4);
  ihdr[8] = 8; ihdr[9] = 2; ihdr[10] = 0; ihdr[11] = 0; ihdr[12] = 0;
  const idat = zlib.deflateSync(raw, { level: 9 });
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk("IHDR", ihdr), chunk("IDAT", idat), chunk("IEND", Buffer.alloc(0)),
  ]);
}

// ---------- main ----------
function build() {
  paint(PAPER);
  drawHeader();
  drawLead();
  const xs = [24, 516];
  CARDS.slice(0, 2).forEach((c, i) => drawCard(xs[i], 304, 484, 194, c));
  CARDS.slice(2, 4).forEach((c, i) => drawCard(xs[i], 506, 484, 194, c));
  drawBriefs();
  drawTimeline();
  drawWeekend();
  drawFooter();
  return encodePNG();
}

const png = build();
if (png.length > 1048576) throw new Error("entry.png exceeds 1 MiB: " + png.length);
mkdirSync(outDir, { recursive: true });
const outPath = outDir + "/entry.png";
writeFileSync(outPath, png);

// ---------- read-back self-check ----------
const back = readFileSync(outPath);
if (back.length !== png.length) throw new Error("read-back length mismatch");
// PNG signature (8 bytes) + IHDR chunk type at offset 12.
const PNG_SIG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
if (!back.subarray(0, 8).equals(PNG_SIG)) throw new Error("read-back is not a PNG");
if (back.toString("ascii", 12, 16) !== "IHDR") throw new Error("read-back has no IHDR");
if (back.readUInt32BE(16) !== W || back.readUInt32BE(20) !== H) throw new Error("IHDR dims not 1024x1024");
// Extended self-check (fix-2 edit): IHDR must be 8-bit RGB, and the file must end with a proper IEND chunk.
if (back[24] !== 8 || back[25] !== 2) throw new Error("IHDR not 8-bit RGB");
if (back.readUInt32BE(back.length - 12) !== 0 || back.toString("ascii", back.length - 8, back.length - 4) !== "IEND") throw new Error("read-back does not end with IEND");
if (!back.includes(Buffer.from("IDAT", "ascii"))) throw new Error("read-back has no IDAT");
if (!back.includes(Buffer.from("IEND", "ascii"))) throw new Error("read-back has no IEND");
const sha = createHash("sha256").update(back).digest("hex");
console.log("entry.png", back.length, "bytes", W + "x" + H, "sha256", sha);

// ---------- second-write determinism proof ----------
const png2 = build();
const sha2 = createHash("sha256").update(png2).digest("hex");
if (sha2 !== sha) throw new Error("non-deterministic render: " + sha2 + " != " + sha);
console.log("determinism: run1 == run2 sha256", sha2);
console.log("stories: 14 (1 lead + 4 cards + 6 briefs + 3 background)");
console.log("regions: 8. scenes: 5 (mine, jet, flag, tunnel, chess)");
console.log("masthead: SIEGE ENDS IN BLOOD AT REKO DIQ MINE - 8 HOSTAGES KILLED");
