// Isometric clock that floats above the marsh.
// A flat white disc on the iso plane — no thickness, no shadow, nothing filled except
// the face. The detail is all line work, the way a European dial is drawn:
//   · a double hairline bezel just inside the contour
//   · a railway minute track (two rails, sixty ticks, every fifth one darker)
//   · long spade hands — a hairline shaft swelling into a smooth head near the
//     tip — hour, minute, and a hairline seconds hand
const TAU = Math.PI * 2;
const D2R = Math.PI / 180;
const SQ = Math.tan(30 * D2R);          // sin30 / cos30 — the iso squash factor

const LINE = '#C0B49A';                 // outer contour
const HAIR = '#DCD2B8';                 // dial line work
const TICK = '#B3A583';                 // every fifth tick
const INK = '#8E6A00';                  // hour hand (yellow 60)
const GOLD = '#C99700';                 // minute + second hands
const FACE = '#FFFFFF';
const SPIRAL_INK = '#E4D9BE';

// Once the dial comes down onto the marsh its line work has to hold against green,
// so it deepens toward a warm gold — same drawing, heavier ink.
const LAND = { line: '#8A6A1E', hair: '#C2AF80', tick: '#6F5408', spiral: '#B5A06C', hand: '#7A5E12' };

const hex = h => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
function mix(a, b, k) {
  if (k <= 0) return a;
  const A = hex(a), B = hex(b);
  return `rgb(${Math.round(A[0] + (B[0] - A[0]) * k)},${Math.round(A[1] + (B[1] - A[1]) * k)},${Math.round(A[2] + (B[2] - A[2]) * k)})`;
}

// One Archimedean spiral inside the dial — it is what makes the clock's rotation
// visible, and reads as the thing pulling the plumes in. Built once per radius.
let SPIRAL = null, SPIRAL_R = 0;
function spiralPath(R) {
  if (SPIRAL && SPIRAL_R === R) return SPIRAL;
  const p = new Path2D(), turns = 3.1, N = 400;
  for (let i = 0; i <= N; i++) {
    const u = i / N, a = u * turns * TAU, r = (0.09 + 0.59 * u) * R;
    const x = Math.cos(a) * r, y = Math.sin(a) * r;
    if (i) p.lineTo(x, y); else p.moveTo(x, y);
  }
  SPIRAL = p; SPIRAL_R = R;
  return p;
}

// Antique hands. All three share one grammar — a turned collar just off the hub, a
// slender shaft with a bevelled centre line, an ornament near the tip and a round
// counterweight on the tail — the way a European dial is set:
//   hour   · a pierced Louis-XV leaf: two lobes swept back off a long point
//   minute · a Breguet: plain tapered shaft, a ring just short of the tip, then a fine point
//   second · a hairline needle with a regulator ring and a tail weight
function drawHand(c, L, w, ink, hole, kind) {
  const sw = Math.max(0.9, w * 0.22);
  const tail = kind === 'sec' ? 0.20 : kind === 'hour' ? 0.13 : 0.11;

  if (kind === 'sec') {
    c.strokeStyle = ink; c.lineWidth = 1.0; c.lineCap = 'round';
    c.beginPath(); c.moveTo(0, tail * L); c.lineTo(0, -L); c.stroke();
    c.beginPath(); c.arc(0, -0.62 * L, w, 0, TAU); c.fillStyle = ink; c.fill();
    c.beginPath(); c.arc(0, -0.62 * L, w * 0.46, 0, TAU); c.fillStyle = hole; c.fill();
    c.beginPath(); c.arc(0, tail * L, w * 0.82, 0, TAU); c.fillStyle = ink; c.fill();
    return;
  }

  c.fillStyle = ink;
  if (kind === 'hour') {
    c.beginPath();
    c.moveTo(0, -L);                                            // long point
    c.bezierCurveTo(-w * 0.46, -L * 0.95, -w * 1.10, -L * 0.82, -w * 0.76, -L * 0.64);
    c.lineTo(-sw * 1.7, -L * 0.60); c.lineTo(-sw, -L * 0.56);
    c.lineTo(-sw, tail * L);
    c.lineTo(sw, tail * L); c.lineTo(sw, -L * 0.56);
    c.lineTo(sw * 1.7, -L * 0.60); c.lineTo(w * 0.76, -L * 0.64);
    c.bezierCurveTo(w * 1.10, -L * 0.82, w * 0.46, -L * 0.95, 0, -L);
    c.closePath(); c.fill();
    // the slot cut through the leaf
    c.beginPath();
    c.moveTo(0, -L * 0.925);
    c.quadraticCurveTo(-w * 0.42, -L * 0.79, 0, -L * 0.665);
    c.quadraticCurveTo(w * 0.42, -L * 0.79, 0, -L * 0.925);
    c.fillStyle = hole; c.fill();
  } else {
    c.beginPath();
    c.moveTo(0, -L);
    c.lineTo(-sw * 0.55, -L * 0.80);
    c.lineTo(-sw, -L * 0.44); c.lineTo(-sw, tail * L);
    c.lineTo(sw, tail * L); c.lineTo(sw, -L * 0.44);
    c.lineTo(sw * 0.55, -L * 0.80);
    c.closePath(); c.fill();
    // the Breguet ring
    c.beginPath(); c.arc(0, -L * 0.60, w, 0, TAU); c.fillStyle = ink; c.fill();
    c.beginPath(); c.arc(0, -L * 0.60, w * 0.46, 0, TAU); c.fillStyle = hole; c.fill();
  }
  // bevelled line down the shaft
  c.strokeStyle = hole; c.lineWidth = Math.max(0.6, sw * 0.55);
  c.beginPath(); c.moveTo(0, -L * 0.09); c.lineTo(0, -L * 0.44); c.stroke();
  // turned collar near the hub
  c.beginPath(); c.ellipse(0, -L * 0.13, sw * 1.85, sw * 1.30, 0, 0, TAU);
  c.fillStyle = ink; c.fill();
  // counterweight
  c.beginPath(); c.arc(0, tail * L, sw * 1.15, 0, TAU); c.fillStyle = ink; c.fill();
}

/**
 * @param {CanvasRenderingContext2D} c
 * @param {number} cx, cy   screen centre of the face
 * @param {number} R        radius in screen x (the long axis of the ellipse)
 * @param {number} t        seconds, drives the hands
 * @param {number} spin     radians; the whole dial turns about its normal
 * @param {number} face     0 = wireframe (the face has gone), 1 = solid white disc
 */
export function drawClock(c, cx, cy, R, t, spin = 0, face = 1, land = 0) {
  const LINE_C = mix(LINE, LAND.line, land), HAIR_C = mix(HAIR, LAND.hair, land);
  const TICK_C = mix(TICK, LAND.tick, land), SPIRAL_C = mix(SPIRAL_INK, LAND.spiral, land);
  const INK_C = mix(INK, LAND.hand, land), GOLD_C = mix(GOLD, LAND.hand, land);
  c.save();
  c.translate(cx, cy);
  c.scale(1, SQ);
  c.rotate(spin);
  c.lineJoin = 'round';
  c.lineCap = 'round';

  // -- the face: pure white, nothing under it. `face` fades it out, so the dial
  //    can land as bare line work and let the marsh read straight through it.
  if (face > 0.002) {
    c.globalAlpha = face;
    c.beginPath(); c.arc(0, 0, R, 0, TAU);
    c.fillStyle = FACE; c.fill();
    c.globalAlpha = 1;
  }

  // -- bezel: two hairlines close together, the way a metal rim is drawn
  c.strokeStyle = HAIR_C; c.lineWidth = 0.9;
  for (const r of [0.975, 0.952]) { c.beginPath(); c.arc(0, 0, r * R, 0, TAU); c.stroke(); }

  // -- railway minute track
  c.beginPath(); c.arc(0, 0, 0.885 * R, 0, TAU); c.stroke();
  c.beginPath(); c.arc(0, 0, 0.845 * R, 0, TAU); c.stroke();
  for (let i = 0; i < 60; i++) {
    const a = i * TAU / 60 - Math.PI / 2, big = i % 5 === 0;
    c.beginPath();
    c.moveTo(Math.cos(a) * 0.845 * R, Math.sin(a) * 0.845 * R);
    c.lineTo(Math.cos(a) * 0.885 * R, Math.sin(a) * 0.885 * R);
    c.strokeStyle = big ? TICK_C : HAIR_C; c.lineWidth = big ? 1.4 : 0.8; c.stroke();
  }

  // -- a fine circle marking the chapter, and a second one just inside it
  c.strokeStyle = HAIR_C; c.lineWidth = 0.9;
  for (const r of [0.795, 0.788]) { c.beginPath(); c.arc(0, 0, r * R, 0, TAU); c.stroke(); }

  // -- the spiral: the place plumes disappear into. The dot on its tail is what
  //    makes the dial's rotation visible.
  c.strokeStyle = SPIRAL_C; c.lineWidth = 0.9;
  c.stroke(spiralPath(R));
  c.beginPath(); c.arc(0.68 * R * Math.cos(3.1 * TAU), 0.68 * R * Math.sin(3.1 * TAU), 0.012 * R, 0, TAU);
  c.fillStyle = '#C0B49A'; c.fill();

  // -- hands
  // hour 60 s, minute 20 s, second 6 s per turn — a clock at dream speed.
  // The holes read as white through the dial face, and as a pale engraving groove
  // once the face has gone and the dial lies over the marsh.
  const hole = land > 0.3 ? mix(FACE, LAND.hair, 0.55) : FACE;
  c.save(); c.rotate((t / 60) * TAU); drawHand(c, 0.62 * R, 0.054 * R, INK_C, hole, 'hour'); c.restore();
  c.save(); c.rotate((t / 20) * TAU); drawHand(c, 0.82 * R, 0.036 * R, GOLD_C, hole, 'minute'); c.restore();
  c.save(); c.rotate((t / 6) * TAU); drawHand(c, 0.78 * R, 0.019 * R, GOLD_C, hole, 'sec'); c.restore();

  // -- centre boss: a turned hub, open like the rest of the line work
  c.beginPath(); c.arc(0, 0, 0.052 * R, 0, TAU);
  if (face > 0.002) { c.globalAlpha = face; c.fillStyle = FACE; c.fill(); c.globalAlpha = 1; }
  c.lineWidth = 1.1; c.strokeStyle = INK_C; c.stroke();
  c.beginPath(); c.arc(0, 0, 0.016 * R, 0, TAU);
  c.fillStyle = INK_C; c.fill();

  c.restore();

  // -- outer contour, drawn unsquashed so the line stays evenly thin all the way round
  c.beginPath(); c.ellipse(cx, cy, R, R * SQ, 0, 0, TAU);
  c.lineWidth = 1.2; c.strokeStyle = LINE_C; c.stroke();
}

export const CLOCK_SQUASH = SQ;
