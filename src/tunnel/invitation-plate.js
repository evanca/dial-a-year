// The shared-link plate: on a shared link there
// is no S05 frame, so the invitation card the player just pressed becomes
// the plate and folds into the tunnel like the room does. Painted once, in
// 2D, where the card stood (`rect`, CSS px) over the dimmed room frame:
// the cream card with its mourning-card rules, the handwritten lead, the
// door vignette, the year, the question and the wax seal the player just
// pressed (dark, as if pushed in). The pencil link is left off: the choice
// is made.
import { COPY } from '../share/copy.js';

const INK = '#2b1f17';
// door.svg has a viewBox and no size, so its image may report none.
const DOOR_ASPECT = 210 / 300;
const TILT = (-2 * Math.PI) / 180;

// The card's own size from its on-screen bounds, which its tilt enlarges.
export function untilted({ width, height }, a = Math.abs(TILT)) {
  const c = Math.cos(a);
  const s = Math.sin(a);
  const d = c * c - s * s;
  return { width: (width * c - height * s) / d, height: (height * c - width * s) / d };
}

function paintSeal(ctx, cx, cy, year) {
  ctx.save();
  ctx.translate(cx, cy);
  const wax = ctx.createRadialGradient(-14, -14, 4, 0, 0, 56);
  wax.addColorStop(0, '#8e2a1e');
  wax.addColorStop(0.55, '#5e0c09');
  wax.addColorStop(1, '#2e0504');
  ctx.fillStyle = wax;
  ctx.beginPath();
  ctx.ellipse(0, 0, 54, 51, 0.2, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255, 196, 170, 0.18)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.ellipse(0, 0, 43, 40, 0.2, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = '#e9dcc0';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = '15px "IM Fell English SC", Georgia, serif';
  ctx.fillText(COPY.enterWord, 0, -12);
  ctx.font = '600 28px "Cormorant Infant", "Cormorant Garamond", Georgia, serif';
  ctx.fillText(String(year), 0, 12);
  ctx.restore();
}

function wrap(ctx, text, max) {
  const lines = [];
  let line = '';
  for (const word of text.split(' ')) {
    const next = line ? `${line} ${word}` : word;
    if (line && ctx.measureText(next).width > max) {
      lines.push(line);
      line = word;
    } else line = next;
  }
  return line ? [...lines, line] : lines;
}

function paintRoom(ctx, w, h, room) {
  ctx.fillStyle = '#0c0814';
  ctx.fillRect(0, 0, w, h);
  if (room?.width) {
    const s = Math.max(w / room.width, h / room.height);
    ctx.drawImage(room, (w - room.width * s) / 2, (h - room.height * s) / 2, room.width * s, room.height * s);
  }
  // The dialog's veil: the room dimmed toward violet black.
  ctx.fillStyle = 'rgba(8, 3, 14, 0.8)';
  ctx.fillRect(0, 0, w, h);
}

function paintCard(ctx, { width, height }, year, door, birthday) {
  const paper = ctx.createLinearGradient(0, 0, width * 0.07, height);
  paper.addColorStop(0, '#f1e8d3');
  paper.addColorStop(1, '#e4d4b2');
  ctx.fillStyle = paper;
  ctx.fillRect(0, 0, width, height);
  // Foxed edges: the paper browns toward its border.
  for (const [x0, y0, x1, y1] of [[0, 0, 0, 40], [0, height, 0, height - 40], [0, 0, 40, 0], [width, 0, width - 40, 0]]) {
    const g = ctx.createLinearGradient(x0, y0, x1, y1);
    g.addColorStop(0, 'rgba(84, 46, 18, 0.28)');
    g.addColorStop(1, 'rgba(84, 46, 18, 0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, width, height);
  }
  ctx.strokeStyle = INK;
  ctx.lineWidth = 3;
  ctx.strokeRect(10.5, 10.5, width - 21, height - 21);
  ctx.strokeStyle = 'rgba(43, 31, 23, 0.45)';
  ctx.lineWidth = 1;
  ctx.strokeRect(16.5, 16.5, width - 33, height - 33);

  ctx.textAlign = 'center';
  ctx.textBaseline = 'top';
  ctx.fillStyle = INK;
  const hand = Math.max(15, Math.min(19, width / 21));
  ctx.font = `${hand}px "Rock Salt", "Marker Felt", cursive`;
  let y = 32;
  const lead = birthday ? COPY.inviteBirthday(birthday.name) : COPY.inviteLead;
  for (const line of wrap(ctx, lead, width - 80)) {
    ctx.fillText(line, width / 2, y);
    y += hand * 1.35;
  }
  if (door) {
    const dw = width - 68;
    const dh = dw * (door.width && door.height ? door.height / door.width : 1 / DOOR_ASPECT);
    ctx.drawImage(door, 34, y + 6, dw, dh);
    y += dh + 10;
  }
  const big = Math.min(86, width / 4.6);
  ctx.font = `600 ${big}px "Cormorant Infant", "Cormorant Garamond", Georgia, serif`;
  ctx.fillStyle = 'rgba(74, 42, 122, 0.22)';
  ctx.fillText(String(year), width / 2 + 3, y + 2);
  ctx.fillStyle = INK;
  ctx.fillText(String(year), width / 2, y);
  y += big;
  if (!birthday) {
    ctx.font = `${hand}px "Rock Salt", "Marker Felt", cursive`;
    ctx.fillText(COPY.inviteTail, width / 2, y);
    y += hand * 1.35;
  }
  y += 10;
  ctx.font = `${Math.min(25, width / 16)}px "IM Fell English SC", Georgia, serif`;
  ctx.fillText(COPY.inviteAsk, width / 2, y);
  y += 46;
  paintSeal(ctx, width / 2, Math.min(y + 54, height - 70), year);
}

// `rect` is where the card stood; without it, the card is centred.
// `birthday` ({ name }, src/share/birthday.js) paints the birthday card.
export function invitationPlate({ width, height, room = null, rect = null, year, door = null, birthday = null, dpr = 1, doc = globalThis.document }) {
  const canvas = doc.createElement('canvas');
  canvas.width = Math.round(width * dpr);
  canvas.height = Math.round(height * dpr);
  const ctx = canvas.getContext('2d');
  ctx.scale(dpr, dpr);
  paintRoom(ctx, width, height, room);
  const card = rect ? untilted(rect) : null;
  const w = card?.width ?? Math.min(410, width * 0.9);
  const h = card?.height ?? w * 1.6;
  const cx = rect ? rect.left + rect.width / 2 : width / 2;
  const cy = rect ? rect.top + rect.height / 2 : height / 2;
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate((-2 * Math.PI) / 180);
  ctx.translate(-w / 2, -h / 2);
  paintCard(ctx, { width: w, height: h }, year, door, birthday);
  ctx.restore();
  return canvas;
}
