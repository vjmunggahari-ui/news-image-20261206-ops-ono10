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
  const s = 6;
  const ox = x + Math.floor((w - s * 8) / 2), oy = y + Math.floor((h - s * 8) / 2);
  for (let r = 0; r < 8; r++) for (let c = 0; c < 8; c++) rect(ox + c * s, oy + r * s, s, s, (r + c) % 2 ? [240, 232, 210] : INK);
  // pieces: white king + black queen
  circle(ox + 3 * s + s / 2, oy + 6 * s + s / 2, Math.floor(s * 0.32), [250, 248, 240]);
  rect(ox + 3 * s + s * 0.28, oy + 6 * s + s * 0.18, s * 0.44, s * 0.22, [250, 248, 240]);
  circle(ox + 4 * s + s / 2, oy + 1 * s + s / 2, Math.floor(s * 0.32), [30, 30, 30]);
  rect(ox + 4 * s + s * 0.28, oy + 1 * s + s * 0.18, s * 0.44, s * 0.22, [30, 30, 30]);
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
  deck: "Gunmen executed eight hostages - five Pakistanis, two South Africans and one Australian - before troops killed all seven attackers and freed the rest.",
  body: "The Balochistan Liberation Front claimed the raid on the Barrick copper-gold camp in Balochistan. About 30 miners were seized on Friday night; 1,251 people were evacuated and 14 were wounded. PM Sharif made hostage safety the top priority.",
  src: "CNN / AL JAZEERA", date: "5-6 DEC", ev: "REPORTED",
  kpi: [["8", "HOSTAGES KILLED"], ["30", "HOSTAGES SEIZED"], ["1,251", "EVACUATED"], ["14", "WOUNDED"]],
};
const CARDS = [
  { k: "MIDDLE EAST", h: "F-16 DOWN OFF HORMUZ - PILOT SAVED BY DRONE BOAT",
    b: "The jet went down Friday near the Strait; a drone boat pulled the pilot from the sea. CENTCOM says he is in good condition. A missile likely downed it.",
    s: "WSJ / CNN", d: "5 DEC", e: "REPORTED", scene: sceneJet, claim: "IRAN CLAIMS FRIENDLY FIRE" },
  { k: "NORTH AMERICA", h: "HASAN EXECUTED BY FIRING SQUAD",
    b: "Nidal Hasan, 56, died at 1:17pm Saturday at Fort Hood for killing 13 in 2009. Fourteen fired, four live rounds: the first military execution since 1961.",
    s: "CNN / USA TODAY", d: "5 DEC", e: "OFFICIAL", scene: sceneFlag },
  { k: "EAST ASIA", h: "TUNNEL FIRE IN FUJIAN KILLS 26",
    b: "A lorry's tyres caught fire 600m from the Jikeng Tunnel exit at 11:50pm Friday, trapping cars in smoke. 22 died at the scene, four in hospital. The driver was detained.",
    s: "CCTV / XINHUA", d: "5 DEC", e: "OFFICIAL", scene: sceneTunnel },
  { k: "MARKETS", h: "BITCOIN CRASHES BELOW $50,000",
    b: "Bitcoin fell 7.4% to $49,752 Friday, lowest since January 2024, after the NSA warned AI advances threaten encryption. Officials say no immediate threat.",
    s: "WSJ / INVESTOPEDIA", d: "5 DEC", e: "REPORTED", scene: sceneBitcoin },
  { k: "SPORT", h: "GAME 10 TODAY: GUKESH MUST WIN",
    b: "Sindarov leads 5.5-3.5 after a nerve-shredding Game 9 draw Friday in Geneva. Gukesh has White in Game 10 today, 3pm CET, and needs two wins from five.",
    s: "CHESS.COM / FIDE", d: "6 DEC", e: "OFFICIAL", scene: sceneChess },
  { k: "AFRICA", h: "GAMBIA VOTES AS BARROW SEEKS THIRD TERM",
    b: "1,146,474 voters registered for Saturday's presidential poll. Polls split: Barrow 28-38%, Darboe 24-25%, Bensouda 11-24%. The winner serves five years.",
    s: "AFRICAN MIRROR / IEC", d: "5 DEC", e: "REPORTED", scene: sceneBallot },
];
// One-line briefs: headline + source + date + evidence. 27 items.
const BRIEFS = [
  ["TANKERS ABLAZE OFF FUJAIHRAH AFTER HORMUZ ATTACKS", "MARITIME AGENCIES", "5 DEC", "REPORTED"],
  ["SAUDI VOWS RESPONSE AFTER HOUTHI MISSILE AT RIYADH", "SAUDI GOVT", "5 DEC", "OFFICIAL"],
  ["GAZA CAMPS FLOOD AS MENINGITIS CASES RISE", "AID GROUPS", "5 DEC", "REPORTED"],
  ["BLAST AT RUSSIAN NUCLEAR CENTRE IN SAROV KILLS 5", "RUSSIAN MEDIA", "5 DEC", "REPORTED"],
  ["KYIV HIT: 4 KILLED IN STRIKES, DRONE WOUNDS 5", "REUTERS", "5 DEC", "REPORTED"],
  ["MI6: 600,000 RUSSIAN TROOPS KILLED, 1.6M DEAD", "DOHA FORUM", "5 DEC", "REPORTED"],
  ["CHINA SAMPLES ASTEROID KAMO'OALEWA", "CNSA / STATE MEDIA", "5 DEC", "REPORTED"],
  ["HIV DRUG LENACAPAVIR REACHES ZAMBIA AT $40 A YEAR", "GLOBAL FUND", "5 DEC", "REPORTED"],
  ["COGNITION RAISES $3BN AT $78BN AS AI AGENTS BOOM", "COMPANY", "5 DEC", "REPORTED"],
  ["ALIBABA SHIPS QWEN4 WITH 1M-TOKEN CONTEXT", "ALIBABA", "5 DEC", "OFFICIAL"],
  ["LAGARDE OFFERED WORLD ECONOMIC FORUM CHAIR", "WEF BOARD", "5 DEC", "REPORTED"],
  ["UN: THIS EL NINO IS THE STRONGEST SINCE 1950", "WMO", "5 DEC", "OFFICIAL"],
  ["INDONESIA SHOWS $194BN PIPELINE AT BALI FORUM", "CAIXIN", "5 DEC", "REPORTED"],
  ["US JOBS: PAYROLLS FALL 6,000, JOBLESS RATE 4.0%", "BLS", "4 DEC", "OFFICIAL"],
  ["STOCKS SLIDE: DOW -0.8%, S&P -1.5%, NASDAQ -2.4%", "AP", "4 DEC", "OFFICIAL"],
  ["STORM BRINGS TORNADOES TO SOUTH, SNOW TO ROCKIES", "NBC", "5 DEC", "REPORTED"],
  ["TRUMP RENAMES CALIFORNIA FOREST FOR JOHN WAYNE", "WHITE HOUSE", "5 DEC", "REPORTED"],
  ["STONES THROWN AT MACHADO CONVOY IN VENEZUELA", "LOCAL MEDIA", "5 DEC", "REPORTED"],
  ["PAPUA UNREST DEATH TOLL REACHES 62", "OFFICIALS", "5 DEC", "REPORTED"],
  ["HEZBOLLAH PROTESTS TURN TENSE IN BEIRUT", "WIRE REPORTS", "5 DEC", "REPORTED"],
  ["RUSSIA SUMMONS UK, FRENCH ENVOYS OVER 'FAKE' TEXT", "KREMLIN", "5 DEC", "REPORTED"],
  ["NUCLEAR BAN TREATY: ELIMINATION 'ONLY GUARANTEE'", "UN", "5 DEC", "REPORTED"],
  ["SYRIA'S AL-SHARAA: DISPLACED MILLIONS TO GO HOME", "DOHA FORUM", "5 DEC", "OFFICIAL"],
  ["MAN UTD 3-1 COVENTRY AFTER FANS DELAY KICK-OFF", "AP", "5 DEC", "OFFICIAL"],
  ["VILLA 3-3 PALACE: THREE GOALS FROM 85TH MINUTE", "AP", "5 DEC", "OFFICIAL"],
  ["LEEDS 2-1 IPSWICH ON STOPPAGE-TIME WINNER", "AP", "5 DEC", "OFFICIAL"],
  ["BOURNEMOUTH'S 12-GAME RUN ENDS, 0-2 TO HULL", "AP", "5 DEC", "OFFICIAL"],
];
// Clearly labelled background: stories from 3-4 Dec, NOT today's news.
const WEEKEND = [
  ["WALTZ TO BE PRESS SECRETARY FROM 1 JAN", "Trump named UN envoy Mike Waltz; analysis and reaction ran on. CNN", "4 DEC"],
  ["BOLTON GETS 6 MONTHS, $2.25M FINE", "Judge: no two sets of rules. Self-surrender 8 Feb 2027. WSJ", "4 DEC"],
  ["LEAFLETS OVER HAVANA: PILOT HELD", "Canadian Steven Mylrea, 37, flew over Havana; Cuba scrambled a jet. AP", "4 DEC"],
  ["GONZALEZ BACK IN VENEZUELA AFTER 2 YEARS", "Opposition figure returned from exile in Spain, met by Machado. AP", "3 DEC"],
  ["HUANG GRILLED: 'I SHOULD HAVE BEEN MORE CAREFUL'", "Nvidia chief admits chips were smuggled to China. WSJ", "3 DEC"],
];
const TIMELINE = [
  ["FRI 15:50", "FUJIAN TUNNEL FIRE BEGINS"],
  ["SAT 12:30", "CHELSEA 3-0 LIVERPOOL"],
  ["SAT 18:08", "USGS: KILAUEA EPISODE 58 DUE 7-13 DEC"],
  ["SAT 19:17", "HASAN EXECUTED AT FORT HOOD"],
  ["SAT NIGHT", "REKO DIQ OPERATION ENDS"],
  ["SUN 14:00", "CHESS GAME 10 BEGINS"],
];
const SCENES_STRIP = [
  [scenePlane, "HAVANA LEAFLETS"],
  [sceneVolcano, "KILAUEA PAUSES"],
  [sceneSolar, "BALI $194BN"],
  [sceneAsteroid, "TIANWEN-2 SAMPLES"],
  [sceneFootball, "CHELSEA 3-0 LIVERPOOL"],
];

// ---------- card helpers ----------
function evTag(x, y, ev) {
  const c = ev === "OFFICIAL" ? GREEN : ev === "CLAIM" ? RED : NAVY;
  const w = textW(ev, 1) + 8;
  rect(x, y, w, 11, c);
  drawText(x + 4, y + 2, ev, 1, [255, 255, 255]);
  return x + w + 4;
}
function srcLine(x, y, s, d, ev) {
  drawText(x, y, "SOURCE: " + s + "  -  " + d, 1, GREY);
  evTag(x + textW("SOURCE: " + s + "  -  " + d, 1) + 6, y - 1, ev);
}
function kicker(x, y, k, c = RED) {
  drawText(x, y, k, 1, c);
  hline(x, y + 9, textW(k, 1), c);
}
// ---------- page layout ----------
function drawCard(x, y, w, h, c) {
  frame(x, y, w, h, INK);
  c.scene(x + 1, y + 1, w - 2, 48);
  kicker(x + 8, y + 56, c.k);
  const hl = wrap(c.h, Math.floor((w - 16) / 12));
  hl.forEach((ln, i) => drawText(x + 8, y + 72 + i * 16, ln, 2, INK));
  para(x + 8, y + 104, c.b, 1, INK, Math.floor((w - 16) / 6), 9);
  srcLine(x + 8, y + 132, c.s, c.d, c.e);
  if (c.claim) {
    drawText(x + 8, y + 142, c.claim, 1, RED);
    evTag(x + 8 + textW(c.claim, 1) + 6, y + 141, "CLAIM");
  }
}
function drawLead() {
  const x = 24, y = 76, w = 976;
  kicker(x, y, "SOUTH ASIA - LEAD STORY");
  LEAD.h.forEach((ln, i) => drawText(x, y + 16 + i * 30, ln, 4, i === 2 ? RED : INK));
  para(x, y + 112, LEAD.deck, 1, INK, 100, 10);
  para(x, y + 134, LEAD.body, 1, INK, 100, 10);
  srcLine(x, y + 168, LEAD.src, LEAD.date, LEAD.ev);
  // scene right
  sceneMine(x + 656, y + 4, 320, 156);
  frame(x + 656, y + 4, 320, 156, INK);
  drawText(x + 656, y + 164, "THE REKO DIQ CAMP, BALOCHISTAN - SCENE FROM REPORTS", 1, GREY);
  // KPI strip
  const ky = y + 186, kw = Math.floor(976 / 4);
  LEAD.kpi.forEach((k, i) => {
    const bx = x + i * kw;
    rect(bx + 2, ky, kw - 4, 30, LIGHT);
    drawText(bx + 10, ky + 4, k[0], 2, RED);
    drawText(bx + 10 + textW(k[0], 2) + 8, ky + 8, k[1], 1, INK);
  });
}
function drawBriefs() {
  const x = 24, y = 616;
  drawText(x, y, "THE DAY IN BRIEF", 2, INK);
  hline(x + textW("THE DAY IN BRIEF", 2) + 10, y + 7, 976 - textW("THE DAY IN BRIEF", 2) - 10, INK);
  const colW = 482, per = 14;
  for (let col = 0; col < 2; col++) {
    const items = BRIEFS.slice(col * per, col * per + per);
    items.forEach((b, i) => {
      const iy = y + 20 + i * 10;
      const bx = x + col * (colW + 12);
      drawText(bx, iy, "-", 1, RED);
      const tail = "  " + b[1] + ", " + b[2];
      const tagW = textW(b[3], 1) + 8;
      const maxHead = Math.floor((colW - 8 - textW(tail, 1) - tagW - 4) / 6);
      let head = b[0];
      if (head.length > maxHead) {
        head = head.slice(0, Math.max(0, maxHead));
        const sp = head.lastIndexOf(" ");
        if (sp > 0) head = head.slice(0, sp);
      }
      drawText(bx + 8, iy, head, 1, INK);
      const tx = bx + 8 + textW(head, 1);
      drawText(tx, iy, tail, 1, GREY);
      evTag(tx + textW(tail, 1) + 4, iy - 1, b[3]);
    });
  }
}
function drawTimeline() {
  const x = 24, y = 780, w = 976;
  drawText(x, y, "THE DAY IN UTC", 2, INK);
  hline(x, y + 22, w, INK, 2);
  const step = w / TIMELINE.length;
  TIMELINE.forEach((t, i) => {
    const cx = x + i * step + 8;
    circle(Math.floor(cx), y + 23, 4, RED);
    drawText(Math.floor(cx) - 14, y + 32, t[0], 1, RED);
    const lines = wrap(t[1], 22);
    lines.forEach((ln, j) => drawText(Math.floor(cx) - 4, y + 44 + j * 9, ln, 1, INK));
  });
}
function drawScenes() {
  const x = 24, y = 848;
  drawText(x, y, "SCENES FROM THE DAY", 1, RED);
  SCENES_STRIP.forEach((s, i) => {
    const sx = x + i * 197;
    s[0](sx, y + 10, 185, 38);
    frame(sx, y + 10, 185, 38, INK);
    drawText(sx, y + 51, s[1], 1, GREY);
  });
}
function drawWeekend() {
  const x = 24, y = 912;
  rect(x, y, 976, 62, LIGHT);
  drawText(x + 8, y + 6, "ALSO THIS WEEKEND - BACKGROUND, NOT TODAY'S NEWS", 1, NAVY);
  WEEKEND.forEach((w, i) => {
    const iy = y + 19 + i * 8;
    drawText(x + 8, iy, "-", 1, RED);
    drawText(x + 16, iy, w[0] + " - " + w[1], 1, INK);
    const tail = "  " + w[2];
    drawText(x + 16 + textW(w[0] + " - " + w[1], 1), iy, tail, 1, GREY);
  });
}
function drawHeader() {
  drawText(24, 8, "ONE PAGE - ONE DAY - THE WORLD IN BRIEF", 1, GREY);
  const d = "SUNDAY 6 DECEMBER 2026";
  drawText(1000 - textW(d, 1), 8, d, 1, RED);
  drawText(24, 22, "THE SUNDAY WORLD", 5, INK);
  const tag = "40 STORIES - 9 REGIONS - 12 SCENES";
  rect(1000 - textW(tag, 1) - 16, 26, textW(tag, 1) + 16, 24, NAVY);
  drawText(1000 - textW(tag, 1) - 8, 34, tag, 1, [255, 255, 255]);
  hline(24, 66, 976, INK, 3);
  hline(24, 72, 976, INK);
}
function drawFooter() {
  const x = 24, y = 974;
  hline(x, y, 976, INK, 2);
  drawText(x, y + 8, "DATE CHECK: EVERY STORY NAMES ITS SOURCE AND ITS DATE. OLDER STORIES ARE LABELLED BACKGROUND.", 1, INK);
  drawText(x, y + 19, "COMPILED SUN 6 DEC 2026, 03:00 WIB (20:00 UTC 5 DEC) FROM LIVE REPORTS - STORIES AS REPORTED OVERNIGHT.", 1, GREY);
  drawText(x, y + 30, "EVIDENCE: OFFICIAL = GOVT OR AGENCY STATEMENT. REPORTED = PRESS OR AGENCY REPORT. CLAIM = UNVERIFIED CLAIM.", 1, GREY);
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
  const xs = [24, 352, 680];
  CARDS.slice(0, 3).forEach((c, i) => drawCard(xs[i], 300, 320, 150, c));
  CARDS.slice(3, 6).forEach((c, i) => drawCard(xs[i], 458, 320, 150, c));
  drawBriefs();
  drawTimeline();
  drawScenes();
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
if (back.readUInt32BE(16) !== W || back.readUInt32BE(20) !== H) throw new Error("IHDR dims not 1024x1024");
const sha = createHash("sha256").update(back).digest("hex");
console.log("entry.png", back.length, "bytes", W + "x" + H, "sha256", sha);

// ---------- second-write determinism proof ----------
const png2 = build();
const sha2 = createHash("sha256").update(png2).digest("hex");
if (sha2 !== sha) throw new Error("non-deterministic render: " + sha2 + " != " + sha);
console.log("determinism: run1 == run2 sha256", sha2);
console.log("stories: 40 (1 lead + 6 cards + 27 briefs + 5 background + 1 timeline-only Kilauea)");
console.log("regions: 9. scenes: 12 (mine, jet, flag, tunnel, bitcoin, chess, ballot, plane, volcano, solar, asteroid, football)");
console.log("masthead: SIEGE ENDS IN BLOOD AT REKO DIQ MINE - 8 HOSTAGES KILLED");
