// SINGLE BIG TAIL — "hand swipe = slice" (NO mouse)
// - One huge TAIL at a time
// - Swipe your index fingertip across it slices (even slow)
// - Two complementary pieces, both fall off-screen (no fade)
// - If uncut TAIL falls off-screen, it also respawns
// - After everything gone, wait 0.8s then next spawns

let WORD = "TAIL";

// ---- ml5 handPose ----
let video;
let handPose;
let hands = [];
let MIRROR_VIDEO = true; // true = mirror camera view (selfie-like)

// fingertip trail (index fingertip)
let tip = null;          // current fingertip (screen coords)
let prevTip = null;      // previous fingertip (screen coords)
let trail = [];
const TRAIL_MAX = 14;

// ---- slicing state ----
let active = null;
let halves = [];
const RESPAWN_MS = 800;

const SWIPE_MIN = 0;          // 0이면 그냥 지나가기만 해도 OK
const BLADE_THICKNESS = 52;   // 지나간 선이 닿는 판정 두께
const COOLDOWN_FR = 6;        // 연속 프레임 중복 컷 방지

const BIG_H_RATIO = 0.50;
const BIG_TEXT_RATIO = 0.72;

const JUMP_VY_MIN = -40;
const JUMP_VY_MAX = -32;

const GRAV_MIN = 0.75;
const GRAV_MAX = 1.05;

let cooldown = 0;
let nextSpawnAt = 0;

function preload() {
  // ml5 build에 따라 handPose() / handpose()
  handPose = ml5.handPose();
}

function setup() {
  createCanvas(900, 600);
  pixelDensity(1);
  textFont("sans-serif");
  textAlign(CENTER, CENTER);

  video = createCapture(VIDEO);
  video.size(width, height);
  video.hide();

  handPose.detectStart(video, gotHands);

  spawnOne();
}

function draw() {
  background(0);

  // --- draw camera (optional) ---
  push();
  if (MIRROR_VIDEO) {
    translate(width, 0);
    scale(-1, 1);
  }
  image(video, 0, 0, width, height);
  pop();

  // --- update fingertip (screen coords) ---
  updateFingertip();

  // cooldown
  if (cooldown > 0) cooldown--;

  // active (uncut)
  if (active) {
    stepBody(active);

    // soft horizontal bounds
    if (active.x < 120) { active.x = 120; active.vx *= -0.25; }
    if (active.x > width - 120) { active.x = width - 120; active.vx *= -0.25; }

    drawGfx(active.gfx, active.x, active.y, active.a);

    // ✅ hand swipe segment slices
    if (prevTip && tip) {
      sliceByHandSegment(prevTip.x, prevTip.y, tip.x, tip.y);
    }

    // ✅ FIX: if uncut active falls off-screen, clear it so respawn can happen
    if (active && (active.y > height + 300 || active.x < -600 || active.x > width + 600)) {
      active = null;
    }
  }

  // halves
  for (let i = halves.length - 1; i >= 0; i--) {
    let h = halves[i];
    stepBody(h);
    drawGfx(h.gfx, h.x, h.y, h.a);

    if (h.y > height + 300 || h.x < -600 || h.x > width + 600) {
      halves.splice(i, 1);
    }
  }

  // respawn
  if (!active && halves.length === 0) {
    if (nextSpawnAt === 0) nextSpawnAt = millis() + RESPAWN_MS;
    if (millis() >= nextSpawnAt) {
      nextSpawnAt = 0;
      spawnOne();
    }
  } else {
    nextSpawnAt = 0;
  }

  // draw fingertip trail
  drawTrail();

  // UI hint
  fill(255, 170);
  noStroke();
  textSize(12);
  textAlign(LEFT, CENTER);
  text("Swipe your index fingertip over the word to slice. Respawn after 0.8s. Space: reset", 18, 20);

  // store prev tip at end of frame
  prevTip = tip ? { x: tip.x, y: tip.y } : null;
}

function gotHands(results) {
  hands = results;
}

function updateFingertip() {
  const p = getIndexTipModel(); // model coords
  if (!p) {
    tip = null;
    if (trail.length > 0) trail.shift();
    return;
  }

  tip = modelToScreen(p.x, p.y);

  trail.push({ x: tip.x, y: tip.y });
  if (trail.length > TRAIL_MAX) trail.shift();
}

function getIndexTipModel() {
  if (!hands || hands.length === 0) return null;
  const hand = hands[0];

  // MediaPipe Hands: index fingertip = 8
  if (hand.keypoints && hand.keypoints.length > 8) {
    return { x: hand.keypoints[8].x, y: hand.keypoints[8].y };
  }
  if (hand.landmarks && hand.landmarks.length > 8) {
    const lm = hand.landmarks[8];
    return { x: lm[0], y: lm[1] };
  }
  return null;
}

function modelToScreen(x, y) {
  return {
    x: MIRROR_VIDEO ? width - x : x,
    y: y
  };
}

function drawTrail() {
  if (trail.length >= 2) {
    noFill();
    stroke(255, 70);
    strokeWeight(2);
    for (let i = 1; i < trail.length; i++) {
      line(trail[i - 1].x, trail[i - 1].y, trail[i].x, trail[i].y);
    }
    noStroke();
  }

  if (tip) {
    fill(255, 140);
    noStroke();
    circle(tip.x, tip.y, 10);
  }
}

function stepBody(b) {
  b.vy += b.g;
  b.x += b.vx;
  b.y += b.vy;
  b.a += b.va;
}

function keyPressed() {
  if (key === ' ') {
    active = null;
    halves = [];
    nextSpawnAt = 0;
    spawnOne();
  }
}

// ---------- spawn ----------
function spawnOne() {
  halves = [];
  nextSpawnAt = 0; // ✅ timer reset

  let hh = height * BIG_H_RATIO;
  let sz = constrain(hh * BIG_TEXT_RATIO, 170, 340);

  push();
  textSize(sz);
  let tw = textWidth(WORD);
  pop();

  let gw = ceil(tw + 60);
  let gh = ceil(sz + 40);

  let x = width * 0.5 + random(-80, 80);
  let y = height + gh * 0.70;

  let vx = random(-2.0, 2.0);
  let vy = random(JUMP_VY_MIN, JUMP_VY_MAX);
  let g = random(GRAV_MIN, GRAV_MAX);

  let gfx = makeTextGfx(gw, gh, WORD, sz);

  active = {
    x, y, vx, vy,
    a: random(-0.18, 0.18),
    va: random(-0.012, 0.012),
    g,
    w: gw,
    h: gh,
    gfx
  };
}

function makeTextGfx(w, h, txt, sz) {
  let g = createGraphics(w, h);
  g.pixelDensity(1);
  g.clear();
  g.fill(255);
  g.noStroke();
  g.textAlign(CENTER, CENTER);
  g.textFont("sans-serif");
  g.textSize(sz);
  g.text(txt, w / 2, h / 2);
  return g;
}

function drawGfx(gfx, x, y, a) {
  push();
  translate(x, y);
  rotate(a);
  imageMode(CENTER);
  image(gfx, 0, 0);
  pop();
}

// ---------- “hand swipe = slice” ----------
function sliceByHandSegment(x1, y1, x2, y2) {
  if (!active || cooldown > 0) return;

  if (dist(x1, y1, x2, y2) < SWIPE_MIN) return;

  let d = pointToSegmentDistance(active.x, active.y, x1, y1, x2, y2);
  if (d > BLADE_THICKNESS) return;

  let thetaWorld = atan2(y2 - y1, x2 - x1);
  let cp = closestPointOnSegment(active.x, active.y, x1, y1, x2, y2);

  splitActiveAt(active, thetaWorld, cp.x, cp.y);
  cooldown = COOLDOWN_FR;
}

function splitActiveAt(p, thetaWorld, cutX, cutY) {
  // world -> local
  let dx = cutX - p.x;
  let dy = cutY - p.y;

  let ca = cos(-p.a), sa = sin(-p.a);
  let lx = dx * ca - dy * sa + p.w / 2;
  let ly = dx * sa + dy * ca + p.h / 2;

  let thetaLocal = thetaWorld - p.a;

  let out = buildMaskedHalvesHalfPlane(p.gfx, p.w, p.h, lx, ly, thetaLocal);

  // separation + falling
  let nx = -sin(thetaWorld), ny = cos(thetaWorld);
  let sep = createVector(nx, ny).mult(18.0);
  let tang = createVector(cos(thetaWorld), sin(thetaWorld)).mult(2.6);

  active = null;
  halves = [];
  halves.push(makeHalf(p, out.A, -sep.x + tang.x, -sep.y + tang.y));
  halves.push(makeHalf(p, out.B,  sep.x + tang.x,  sep.y + tang.y));
}

function makeHalf(p, gfxHalf, addVX, addVY) {
  return {
    x: p.x,
    y: p.y,
    vx: p.vx * 0.55 + addVX,
    vy: p.vy * 0.55 + addVY,
    a: p.a + random(-0.12, 0.12),
    va: p.va + random(-0.02, 0.02),
    g: p.g,
    gfx: gfxHalf
  };
}

// ---------- half-plane masks (complementary) ----------
function buildMaskedHalvesHalfPlane(srcGfx, w, h, cutLX, cutLY, thetaLocal) {
  const L = max(w, h) * 3;

  let maskA = createGraphics(w, h);
  maskA.pixelDensity(1);
  maskA.clear();
  maskA.noStroke();
  maskA.fill(255);
  maskA.push();
  maskA.translate(cutLX, cutLY);
  maskA.rotate(thetaLocal);
  maskA.rect(-L, 0, 2 * L, 2 * L);      // y >= 0
  maskA.pop();

  let maskB = createGraphics(w, h);
  maskB.pixelDensity(1);
  maskB.clear();
  maskB.noStroke();
  maskB.fill(255);
  maskB.push();
  maskB.translate(cutLX, cutLY);
  maskB.rotate(thetaLocal);
  maskB.rect(-L, -2 * L, 2 * L, 2 * L); // y <= 0
  maskB.pop();

  let A = createGraphics(w, h);
  let B = createGraphics(w, h);
  A.pixelDensity(1); B.pixelDensity(1);
  A.clear(); B.clear();
  A.image(srcGfx, 0, 0);
  B.image(srcGfx, 0, 0);

  let imgA = A.get();
  let imgB = B.get();
  imgA.mask(maskA.get());
  imgB.mask(maskB.get());

  let gA = createGraphics(w, h);
  let gB = createGraphics(w, h);
  gA.pixelDensity(1); gB.pixelDensity(1);
  gA.clear(); gB.clear();
  gA.image(imgA, 0, 0);
  gB.image(imgB, 0, 0);

  return { A: gA, B: gB };
}

// ---------- geometry helpers ----------
function pointToSegmentDistance(px, py, x1, y1, x2, y2) {
  let vx = x2 - x1, vy = y2 - y1;
  let wx = px - x1, wy = py - y1;
  let c1 = vx * wx + vy * wy;
  if (c1 <= 0) return dist(px, py, x1, y1);
  let c2 = vx * vx + vy * vy;
  if (c2 <= c1) return dist(px, py, x2, y2);
  let b = c1 / c2;
  let bx = x1 + b * vx;
  let by = y1 + b * vy;
  return dist(px, py, bx, by);
}

function closestPointOnSegment(px, py, x1, y1, x2, y2) {
  let vx = x2 - x1, vy = y2 - y1;
  let wx = px - x1, wy = py - y1;
  let c2 = vx * vx + vy * vy;
  if (c2 < 0.0001) return { x: x1, y: y1 };
  let t = (vx * wx + vy * wy) / c2;
  t = constrain(t, 0, 1);
  return { x: x1 + t * vx, y: y1 + t * vy };
}