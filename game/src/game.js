// Golden Hour Angler — a complete sunset fishing game.
// Loop: aim and cast into a zone (shallows / midwater / the deep, each
// gating its own species table), watch the bobber for the telegraphed
// bite, hook inside the reaction window, then win the reel fight by
// managing line tension against the fish's stamina. Every catch is
// counted in the HUD and written into the day log with its value;
// coins buy line, lure and rod upgrades in the shop. Reach the day
// target before the light runs out to win the day.

import { ZONES, SPECIES, rollSpecies, rollCatch, UPGRADES, DAY_SECONDS, DAY_TARGET } from './species.js';
import { W, H, HORIZON, rr, drawSky, drawWater, drawDockAndAngler, drawFish, drawSplash, drawBobber } from './art.js';
import { initAudio, sfx, setMuted, isMuted, setVolume, getVolume } from './audio.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const params = new URLSearchParams(location.search);
const SHOT = params.get('shot');
const SPEED = Math.max(1, Math.min(40, Number(params.get('speed')) || 1));

// Deterministic RNG so screenshots and bot runs are reproducible.
let rngState = (Number(params.get('seed')) || 20261213) >>> 0;
function rng() {
  rngState |= 0; rngState = (rngState + 0x6d2b79f5) | 0;
  let x = Math.imul(rngState ^ (rngState >>> 15), 1 | rngState);
  x = (x + Math.imul(x ^ (x >>> 7), 61 | x)) ^ x;
  return ((x ^ (x >>> 14)) >>> 0) / 4294967296;
}

const G = {
  mode: 'menu',           // menu | aim | casting | waiting | bite | fight | reveal | shop | dayend
  paused: false, settings: false,
  t: 0, dayLeft: DAY_SECONDS, target: DAY_TARGET,
  catches: [], coins: 0, dayValue: 0, won: false, keepFishing: false,
  upgrades: { line: 0, lure: 0, rod: 0 },
  aimX: 700, charging: false, power: 0, powerDir: 1,
  castT: 0, castFrom: null, castTo: null, zone: null,
  bobber: { x: 700, y: 520 }, biteIn: 0, biteWindow: 0, biteTotal: 0, pendingSpecies: null,
  fight: null, reveal: null, message: '', messageT: 0,
  particles: [], reelSpin: 0, rodBend: 0.12, shopFrom: 'aim',
  stats: { casts: 0, hooks: 0, snapped: 0, escaped: 0, missed: 0 },
};

const lineStrength = () => 100 + G.upgrades.line * 35;
const reelPower = () => 1 + G.upgrades.rod * 0.3;
const rodTipBase = () => ({ x: 468, y: 318 });

function say(msg, secs = 2.6) { G.message = msg; G.messageT = secs; }

function resetDay() {
  G.dayLeft = DAY_SECONDS; G.catches = []; G.coins = 0; G.dayValue = 0;
  G.won = false; G.keepFishing = false;
  G.upgrades = { line: 0, lure: 0, rod: 0 };
  G.fight = null; G.reveal = null; G.mode = 'aim'; G.paused = false;
  G.stats = { casts: 0, hooks: 0, snapped: 0, escaped: 0, missed: 0 };
  say('Cast into a zone! Hold SPACE or mouse to charge, release to cast.', 4);
}

// ---------- cast / bite / fight ----------

function zoneAt(x) { return ZONES.find(z => x >= z.x0 && x < z.x1) || ZONES[ZONES.length - 1]; }

function startCharge() {
  if (G.mode !== 'aim' || G.paused) return;
  G.charging = true; G.power = 0; G.powerDir = 1;
}

function releaseCast() {
  if (!G.charging || G.mode !== 'aim') return;
  G.charging = false;
  const tip = rodTipBase();
  const landX = 350 + G.power * 880;                 // power picks the zone
  const landY = 486 + G.power * 130 + (rng() - 0.5) * 26;
  G.castFrom = { x: tip.x, y: tip.y };
  G.castTo = { x: Math.min(1240, landX), y: landY };
  G.zone = zoneAt(G.castTo.x);
  G.castT = 0; G.mode = 'casting'; G.stats.casts++;
  sfx.castWhoosh();
}

function landCast() {
  G.bobber = { x: G.castTo.x, y: G.castTo.y };
  G.pendingSpecies = rollSpecies(G.zone.id, rng, G.upgrades.lure);
  const lureCut = 1 - G.upgrades.lure * 0.16;
  G.biteIn = (1.6 + rng() * 3.4) * lureCut;
  G.mode = 'waiting';
  splashAt(G.bobber.x, G.bobber.y, 0.8);
  sfx.splash(false);
  say(`Landed in ${G.zone.name}. Watch the bobber…`, 2.2);
}

function startBite() {
  const s = SPECIES[G.pendingSpecies];
  G.biteTotal = s.biteMs / 1000;
  G.biteWindow = G.biteTotal;
  G.mode = 'bite';
  sfx.bitePlip();
}

function hookAttempt() {
  if (G.mode === 'bite') {
    const s = SPECIES[G.pendingSpecies];
    G.stats.hooks++;
    G.fight = {
      species: G.pendingSpecies, stamina: s.stamina, staminaMax: s.stamina,
      tension: 34, overT: 0, slackT: 0, dist: 1, time: 0,
      surgeIn: 2.4 + rng() * 2.6, surgeWarn: 0, surging: 0, surgeDir: 1,
      fishX: G.bobber.x, fishY: G.bobber.y, leap: 0,
    };
    G.mode = 'fight';
    sfx.hookSet(); sfx.splash(true);
    splashAt(G.bobber.x, G.bobber.y, 1.3);
    say(`Hooked! HOLD to reel, RELEASE to rest the line.`, 2.6);
  } else if (G.mode === 'waiting') {
    G.stats.missed++;
    G.mode = 'aim';
    say('Too soon — you yanked the lure away. Cast again!', 2.4);
    sfx.escape();
  }
}

function endFight(result) {
  const f = G.fight;
  if (result === 'caught') {
    const c = rollCatch(f.species, rng);
    G.catches.push(c);
    G.coins += c.value; G.dayValue += c.value;
    G.reveal = { ...c, t: 0 };
    G.mode = 'reveal';
    sfx.catchJingle(c.rarity === 'EPIC' || c.rarity === 'LEGENDARY');
    splashAt(430, 560, 1.5);
    if (!G.won && G.dayValue >= G.target) G.won = true;
  } else if (result === 'snapped') {
    G.stats.snapped++; G.mode = 'aim';
    sfx.lineSnap();
    say('SNAP! The line broke — rest during surges, or buy braided line.', 3.2);
  } else {
    G.stats.escaped++; G.mode = 'aim';
    sfx.escape();
    say('It spat the hook — slack line lets fish escape. Keep gentle tension!', 3.2);
  }
  G.fight = null; G.rodBend = 0.12;
}

function updateFight(dt, reeling) {
  const f = G.fight, s = SPECIES[f.species];
  f.time += dt;
  // Telegraphed surges: a warning splash + direction, then the spike.
  if (f.surging > 0) {
    f.surging -= dt;
    f.tension += (26 + s.power * 3.4) * dt;
    f.fishX += f.surgeDir * 90 * dt;
  } else if (f.surgeWarn > 0) {
    f.surgeWarn -= dt;
    if (f.surgeWarn <= 0) { f.surging = 0.85; splashAt(f.fishX, f.fishY, 1.2); sfx.splash(true); }
  } else {
    f.surgeIn -= dt;
    if (f.surgeIn <= 0) {
      f.surgeWarn = 0.75; f.surgeDir = rng() < 0.5 ? -1 : 1;
      f.surgeIn = 3 + rng() * 3.2;
      sfx.surgeWarn();
    }
  }
  if (reeling) {
    f.tension += (10 + s.power * 1.5) * dt;
    const drain = (6.8 + 4.6 * reelPower()) * (f.tension > 18 ? 1 : 0.45);
    f.stamina -= drain * dt;
    f.dist = Math.max(0.12, f.dist - 0.055 * reelPower() * dt);
    G.reelSpin += dt * 16;
    if (Math.random() < dt * 9) sfx.reelClick();
  } else {
    f.tension -= 30 * dt;
    f.dist = Math.min(1.15, f.dist + 0.03 * dt);
    f.stamina = Math.min(f.staminaMax, f.stamina + 1.1 * dt);
  }
  // Fatigue guarantees every fight resolves: a long fight tires any fish.
  if (f.time > 18) f.stamina -= (f.time - 18) * 0.55 * dt;
  f.tension = Math.max(0, f.tension);
  f.fishX += (G.bobber.x + Math.sin(f.time * 1.9) * 130 * f.dist - f.fishX) * Math.min(1, dt * 2.2);
  f.fishX = Math.max(430, Math.min(1210, f.fishX));
  f.fishY = G.bobber.y + Math.sin(f.time * 2.6) * 16;
  f.leap = Math.max(0, Math.sin(f.time * 1.35)) ** 3;
  G.rodBend = 0.25 + Math.min(0.75, f.tension / lineStrength());

  if (f.tension > lineStrength()) { f.overT += dt; } else f.overT = Math.max(0, f.overT - dt * 2);
  if (f.tension < 7) { f.slackT += dt; } else f.slackT = 0;
  if (f.stamina <= 0) endFight('caught');
  else if (f.overT > 0.6) endFight('snapped');
  else if (f.slackT > 3.2) endFight('escaped');
}

function splashAt(x, y, scale) {
  for (let i = 0; i < 26; i++) {
    G.particles.push({
      x, y, vx: (rng() - 0.5) * 260 * scale, vy: -(90 + rng() * 240) * scale,
      life: 0.55 + rng() * 0.5, r: 2 + rng() * 3.4,
    });
  }
}

// ---------- shop ----------

function buyUpgrade(id) {
  const up = UPGRADES.find(u => u.id === id);
  const lvl = G.upgrades[id];
  if (lvl >= up.max) { sfx.denied(); return; }
  const cost = up.costs[lvl];
  if (G.coins < cost) { sfx.denied(); say(`Need ${cost} coins for ${up.name}.`, 2); return; }
  G.coins -= cost; G.upgrades[id]++;
  sfx.buy();
  say(`${up.name} upgraded to level ${G.upgrades[id]}!`, 2.4);
}

// ---------- update ----------

let reeling = false;
function update(dt) {
  G.t += dt;
  if (G.messageT > 0) G.messageT -= dt;
  for (const p of G.particles) { p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 640 * dt; p.life -= dt; }
  G.particles = G.particles.filter(p => p.life > 0);
  if (G.paused || G.mode === 'menu' || G.mode === 'shop' || SHOT) return;

  if (G.mode !== 'dayend') {
    G.dayLeft -= dt;
    if (G.dayLeft <= 0) {
      G.dayLeft = 0;
      if (G.mode !== 'fight' && G.mode !== 'reveal') finishDay();
    }
  }

  if (G.mode === 'aim' && G.charging) {
    G.power += G.powerDir * dt * 0.85;
    if (G.power >= 1) { G.power = 1; G.powerDir = -1; }
    if (G.power <= 0) { G.power = 0; G.powerDir = 1; }
    G.rodBend = 0.12 + G.power * 0.4;
  }
  if (G.mode === 'casting') {
    G.castT += dt / 0.85;
    if (G.castT >= 1) landCast();
  }
  if (G.mode === 'waiting') {
    G.biteIn -= dt;
    if (G.biteIn <= 0) startBite();
  }
  if (G.mode === 'bite') {
    G.biteWindow -= dt;
    if (G.biteWindow <= 0) {
      G.stats.missed++; G.mode = 'aim';
      say('It nibbled and left. Hook the instant the bobber dives!', 2.6);
      sfx.escape();
    }
  }
  if (G.mode === 'fight') updateFight(dt, reeling);
  if (G.mode === 'reveal' && G.reveal) G.reveal.t += dt;
}

function finishDay() {
  G.mode = 'dayend'; G.fight = null;
  if (G.dayValue >= G.target) { G.won = true; sfx.winFanfare(); }
  else sfx.loseSting();
}

// ---------- drawing: HUD, log, overlays ----------

function text(str, x, y, size, color = '#fff', align = 'left', weight = 800) {
  ctx.font = `${weight} ${size}px system-ui, sans-serif`;
  ctx.textAlign = align; ctx.textBaseline = 'middle';
  ctx.fillStyle = 'rgba(10,18,40,0.55)';
  ctx.fillText(str, x + 2, y + 2);
  ctx.fillStyle = color;
  ctx.fillText(str, x, y);
}

function panel(x, y, w, h, fill = 'rgba(13,22,48,0.82)') {
  ctx.fillStyle = 'rgba(0,0,0,0.35)'; rr(ctx, x + 4, y + 6, w, h, 16); ctx.fill();
  ctx.fillStyle = fill; rr(ctx, x, y, w, h, 16); ctx.fill();
  ctx.strokeStyle = 'rgba(255,209,102,0.65)'; ctx.lineWidth = 2.4;
  rr(ctx, x, y, w, h, 16); ctx.stroke();
}

function drawHUD() {
  // Top bar: title, catch counter, day value vs target, clock, coins.
  panel(14, 12, 1252, 64, 'rgba(16,20,52,0.78)');
  text('GOLDEN HOUR ANGLER', 34, 45, 27, '#ffd76e');
  // Catch counter — always visible, big enough for a thumbnail.
  ctx.fillStyle = '#ff7a1a'; rr(ctx, 386, 20, 236, 48, 24); ctx.fill();
  ctx.save(); ctx.translate(416, 44); drawFish(ctx, 'perch', 44, G.t); ctx.restore();
  text(`CATCHES  ${G.catches.length}`, 524, 45, 27, '#ffffff', 'center');
  text(`DAY VALUE  ${G.dayValue} / ${G.target}`, 660, 45, 25, G.dayValue >= G.target ? '#7dff9a' : '#ffffff');
  const mins = Math.floor(G.dayLeft / 60), secs = Math.floor(G.dayLeft % 60);
  text(`☀ ${mins}:${String(secs).padStart(2, '0')}`, 928, 45, 26, G.dayLeft < 30 ? '#ff8f8f' : '#ffe9a8');
  ctx.fillStyle = '#ffd23e'; ctx.beginPath(); ctx.arc(1048, 44, 13, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#b97a08'; ctx.beginPath(); ctx.arc(1048, 44, 8.5, 0, Math.PI * 2); ctx.fill();
  text(`${G.coins}`, 1070, 45, 26, '#ffd76e');
  // Shop + pause buttons.
  button(1152, 20, 100, 48, 'SHOP', '#0e7c86');
}

const buttons = [];
function button(x, y, w, h, label, color, action) {
  ctx.fillStyle = 'rgba(0,0,0,0.3)'; rr(ctx, x + 3, y + 4, w, h, 14); ctx.fill();
  ctx.fillStyle = color; rr(ctx, x, y, w, h, 14); ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.55)'; ctx.lineWidth = 2; rr(ctx, x, y, w, h, 14); ctx.stroke();
  text(label, x + w / 2, y + h / 2 + 1, Math.min(26, h * 0.52), '#ffffff', 'center');
  if (action) buttons.push({ x, y, w, h, action });
}

function drawLog() {
  // The day log: what the day was worth, row by row. Always on screen.
  const x = 978, y = 92, w = 288;
  const rows = G.catches.slice(-7);
  const h = 64 + Math.max(rows.length, 1) * 31 + 46;
  panel(x, y, w, h);
  text('DAY LOG', x + 18, y + 27, 24, '#ffd76e');
  text(`${G.catches.length} fish`, x + w - 16, y + 27, 19, '#bfe9ff', 'right', 700);
  ctx.strokeStyle = 'rgba(255,209,102,0.4)'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(x + 16, y + 48); ctx.lineTo(x + w - 16, y + 48); ctx.stroke();
  if (!rows.length) text('No catches yet — cast!', x + 18, y + 74, 18, '#cfe3ff', 'left', 600);
  rows.forEach((c, i) => {
    const ry = y + 72 + i * 31;
    ctx.save(); ctx.translate(x + 30, ry); drawFish(ctx, c.species, 40, G.t + i); ctx.restore();
    const short = { perch: 'Amber Perch', snapper: 'Coral Snapper', dart: 'Silver Dart', pike: 'Emerald Pike', eel: 'Violet Eel', koi: 'Crimson Koi', leviathan: 'Gold Leviathan' }[c.species];
    text(short, x + 58, ry, 16.5, '#ffffff', 'left', 700);
    text(`${c.kg}kg`, x + w - 58, ry, 15.5, '#bfe9ff', 'right', 600);
    text(`+${c.value}`, x + w - 14, ry, 18, '#ffd76e', 'right');
  });
  const ty = y + h - 24;
  ctx.strokeStyle = 'rgba(255,209,102,0.4)';
  ctx.beginPath(); ctx.moveTo(x + 16, ty - 22); ctx.lineTo(x + w - 16, ty - 22); ctx.stroke();
  text('TOTAL', x + 18, ty, 21, '#ffffff');
  text(`${G.dayValue} coins`, x + w - 16, ty, 22, '#ffd76e', 'right');
}

function bar(x, y, w, h, frac, color, label, dangerAt = null) {
  ctx.fillStyle = 'rgba(8,14,36,0.78)'; rr(ctx, x - 6, y - 6, w + 12, h + 12, 12); ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.16)'; rr(ctx, x, y, w, h, h / 2); ctx.fill();
  ctx.fillStyle = color;
  if (frac > 0.01) { rr(ctx, x, y, Math.max(h, w * Math.min(1, frac)), h, h / 2); ctx.fill(); }
  if (dangerAt !== null) {
    ctx.fillStyle = '#ff4757';
    ctx.fillRect(x + w * dangerAt - 2.5, y - 5, 5, h + 10);
  }
  text(label, x + 12, y + h / 2 + 1, 19, '#ffffff');
}

function drawFightBars() {
  const f = G.fight, s = SPECIES[f.species];
  const frac = f.tension / (lineStrength() * 1.25);
  const danger = f.tension > lineStrength() * 0.82;
  bar(330, 700, 620, 34, frac, danger ? '#ff4757' : '#ffb02e',
    `LINE TENSION ${Math.round(f.tension)} / ${lineStrength()}`, lineStrength() / (lineStrength() * 1.25));
  bar(330, 748, 620, 30, f.stamina / f.staminaMax, '#2ee66b',
    `${s.name.toUpperCase()} STAMINA`);
  if (f.surgeWarn > 0) {
    const arrow = f.surgeDir < 0 ? '◀◀ SURGE INCOMING — RELEASE!' : 'SURGE INCOMING — RELEASE! ▶▶';
    ctx.fillStyle = `rgba(200,30,40,${0.75 + Math.sin(G.t * 18) * 0.25})`;
    rr(ctx, 400, 636, 480, 48, 14); ctx.fill();
    text(arrow, 640, 661, 25, '#ffffff', 'center');
  } else if (f.slackT > 0.7) {
    ctx.fillStyle = 'rgba(30,90,200,0.85)'; rr(ctx, 430, 636, 420, 48, 14); ctx.fill();
    text('SLACK LINE — REEL GENTLY!', 640, 661, 25, '#ffffff', 'center');
  }
}

function drawPowerMeter() {
  const x = 330, y = 712, w = 620, h = 36;
  bar(x, y, w, h, G.charging ? G.power : 0, '#ff7a1a', 'CAST POWER');
  // Zone markers on the meter so power choice is a readable skill.
  const marks = [[0.27, 'SHALLOWS'], [0.58, 'MIDWATER'], [0.9, 'DEEP']];
  for (const [frac, label] of marks) {
    ctx.fillStyle = '#ffffff'; ctx.fillRect(x + w * frac - 2, y - 8, 4, h + 16);
    text(label, x + w * frac, y - 26, 18, '#ffffff', 'center');
  }
  // Target ring preview where the cast would land.
  if (G.charging) {
    const lx = 350 + G.power * 880, ly = 486 + G.power * 130;
    ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 3.4;
    ctx.beginPath(); ctx.ellipse(lx, ly, 44 + Math.sin(G.t * 8) * 5, 15, 0, 0, Math.PI * 2); ctx.stroke();
    ctx.strokeStyle = '#ffd23e';
    ctx.beginPath(); ctx.ellipse(lx, ly, 26, 9, 0, 0, Math.PI * 2); ctx.stroke();
    text(zoneAt(lx).name, lx, ly - 40, 24, '#ffd76e', 'center');
  }
}

function drawLineAndFish() {
  const tip = rodTipBase();
  const tipNow = { x: tip.x + G.rodBend * 46, y: tip.y + G.rodBend * 66 };
  let end = null;
  if (G.mode === 'casting') {
    const u = G.castT;
    end = {
      x: G.castFrom.x + (G.castTo.x - G.castFrom.x) * u,
      y: G.castFrom.y + (G.castTo.y - G.castFrom.y) * u - Math.sin(u * Math.PI) * 190,
    };
    ctx.fillStyle = '#e8452c'; ctx.beginPath(); ctx.arc(end.x, end.y, 9, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(end.x, end.y + 4, 9, 0, Math.PI); ctx.fill();
  } else if (G.mode === 'waiting' || G.mode === 'bite') {
    const dipped = G.mode === 'bite' ? 1 : Math.max(0, Math.sin(G.t * 1.8)) * 0.25;
    const topY = drawBobber(ctx, G.bobber.x, G.bobber.y, G.t, dipped);
    end = { x: G.bobber.x, y: topY };
    if (G.mode === 'bite') {
      // Shrinking ring = the reaction window, readable at a glance.
      const frac = G.biteWindow / G.biteTotal;
      ctx.strokeStyle = '#ff4757'; ctx.lineWidth = 7;
      ctx.beginPath(); ctx.arc(G.bobber.x, G.bobber.y - 6, 30 + frac * 64, 0, Math.PI * 2); ctx.stroke();
      ctx.fillStyle = '#ff4757'; ctx.beginPath(); ctx.arc(G.bobber.x, G.bobber.y - 96, 30, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = '#fff'; ctx.lineWidth = 3.4;
      ctx.beginPath(); ctx.arc(G.bobber.x, G.bobber.y - 96, 30, 0, Math.PI * 2); ctx.stroke();
      text('!', G.bobber.x, G.bobber.y - 94, 42, '#ffffff', 'center');
      drawSplash(ctx, G.bobber.x, G.bobber.y + 8, G.t, 0.9);
    }
  } else if (G.mode === 'fight' && G.fight) {
    const f = G.fight, s = SPECIES[f.species];
    const leapY = f.fishY - f.leap * 118;
    drawSplash(ctx, f.fishX, f.fishY + 14, G.t, 1.15 + f.leap * 0.5);
    ctx.save();
    ctx.translate(f.fishX, leapY);
    ctx.rotate(-0.5 + f.leap * 0.9 + Math.sin(G.t * 7) * 0.08);
    if (f.surgeDir < 0 && f.surging > 0) ctx.scale(-1, 1);
    drawFish(ctx, f.species, 128 + s.power * 14, G.t, f.time);
    ctx.restore();
    end = { x: f.fishX + 44, y: leapY - 26 };
    text(`${s.name}  ·  ${s.rarity}`, f.fishX, leapY - 104, 26,
      s.rarity === 'LEGENDARY' ? '#ffd23e' : s.rarity === 'EPIC' ? '#ff9db0' : '#ffffff', 'center');
  } else if (G.mode === 'aim') {
    end = { x: tipNow.x + 26, y: tipNow.y + 96 + Math.sin(G.t * 2.4) * 6 };
    ctx.fillStyle = '#e8452c'; ctx.beginPath(); ctx.arc(end.x, end.y, 8, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(end.x, end.y + 3.5, 8, 0, Math.PI); ctx.fill();
  }
  if (end) {
    const sag = G.mode === 'fight' ? 8 : 90;
    ctx.strokeStyle = G.mode === 'fight' && G.fight.tension > lineStrength() * 0.82
      ? 'rgba(255,90,90,0.95)' : 'rgba(255,255,255,0.92)';
    ctx.lineWidth = G.mode === 'fight' ? 3.2 : 2.4;
    ctx.beginPath();
    ctx.moveTo(tipNow.x, tipNow.y);
    ctx.quadraticCurveTo((tipNow.x + end.x) / 2, Math.max(tipNow.y, end.y) + sag * 0.4, end.x, end.y);
    ctx.stroke();
  }
  return tipNow;
}

function drawReveal() {
  const r = G.reveal;
  const pop = Math.min(1, r.t * 3.2);
  const scale = 0.7 + 0.3 * (1 - (1 - pop) ** 3);
  ctx.fillStyle = 'rgba(10,8,36,0.42)'; ctx.fillRect(0, 0, W, H);
  ctx.save(); ctx.translate(560, 392); ctx.scale(scale, scale);
  panel(-300, -218, 600, 436, 'rgba(18,26,60,0.94)');
  const rareColor = { COMMON: '#bfe9ff', UNCOMMON: '#7dff9a', RARE: '#c4a1ff', EPIC: '#ff9db0', LEGENDARY: '#ffd23e' }[r.rarity];
  text(r.rarity + ' CATCH!', 0, -172, 30, rareColor, 'center');
  // Sunburst behind the fish.
  ctx.save(); ctx.rotate(G.t * 0.25);
  ctx.fillStyle = 'rgba(255,210,62,0.16)';
  for (let i = 0; i < 12; i++) {
    ctx.rotate(Math.PI / 6);
    ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(230, -26); ctx.lineTo(230, 26); ctx.closePath(); ctx.fill();
  }
  ctx.restore();
  ctx.save(); ctx.translate(0, -34); ctx.rotate(Math.sin(G.t * 5) * 0.07);
  drawFish(ctx, r.species, 296, G.t); ctx.restore();
  text(r.name, 0, 74, 44, '#ffffff', 'center');
  text(`${r.kg} kg`, -150, 130, 30, '#bfe9ff', 'center');
  text(`+${r.value} coins`, 130, 130, 32, '#ffd76e', 'center');
  text(`Catch #${G.catches.length}  ·  Day value ${G.dayValue} / ${G.target}`, 0, 172, 22, '#d7e6ff', 'center', 700);
  ctx.restore();
  button(430, 646, 260, 62, 'KEEP FISHING', '#e85d04', () => { G.mode = 'aim'; G.reveal = null; });
  button(712, 646, 200, 62, 'SHOP', '#0e7c86', () => openShop('aim'));
}

function openShop(from) { G.shopFrom = from || G.mode; G.mode = 'shop'; sfx.uiClick(); }

function drawShop() {
  ctx.fillStyle = 'rgba(10,8,36,0.55)'; ctx.fillRect(0, 0, W, H);
  panel(238, 118, 804, 540, 'rgba(18,26,60,0.96)');
  text('TACKLE SHOP', 640, 168, 44, '#ffd76e', 'center');
  text(`Coins: ${G.coins}   ·   Day value ${G.dayValue} / ${G.target}   ·   Catches ${G.catches.length}`,
    640, 212, 23, '#d7e6ff', 'center', 700);
  UPGRADES.forEach((up, i) => {
    const y = 248 + i * 118;
    const lvl = G.upgrades[up.id];
    ctx.fillStyle = 'rgba(255,255,255,0.07)'; rr(ctx, 278, y, 724, 100, 16); ctx.fill();
    // Icon.
    ctx.save(); ctx.translate(338, y + 50);
    if (up.icon === 'line') {
      ctx.strokeStyle = '#7dff9a'; ctx.lineWidth = 5;
      ctx.beginPath(); ctx.arc(0, 0, 26, 0, Math.PI * 2); ctx.stroke();
      ctx.beginPath(); ctx.arc(0, 0, 15, 0, Math.PI * 2); ctx.stroke();
    } else if (up.icon === 'lure') {
      ctx.save(); ctx.rotate(-0.5); drawFish(ctx, 'dart', 84, G.t); ctx.restore();
      ctx.fillStyle = '#ffe66e'; ctx.beginPath(); ctx.arc(24, -24, 7, 0, Math.PI * 2); ctx.fill();
    } else {
      ctx.strokeStyle = '#ffb02e'; ctx.lineWidth = 6; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(-30, 30); ctx.quadraticCurveTo(6, -34, 34, -30); ctx.stroke();
      ctx.fillStyle = '#22304d'; ctx.beginPath(); ctx.arc(-20, 22, 11, 0, Math.PI * 2); ctx.fill();
    }
    ctx.restore();
    text(up.name, 396, y + 30, 28, '#ffffff');
    text(up.desc, 396, y + 64, 19, '#cfe3ff', 'left', 600);
    for (let p = 0; p < up.max; p++) {
      ctx.fillStyle = p < lvl ? '#ffd23e' : 'rgba(255,255,255,0.22)';
      ctx.beginPath(); ctx.arc(400 + p * 30, y + 86, 9, 0, Math.PI * 2); ctx.fill();
    }
    if (lvl >= up.max) button(826, y + 22, 150, 56, 'MAXED', '#5b6b8c');
    else {
      const cost = up.costs[lvl];
      button(826, y + 22, 150, 56, `BUY ${cost}`, G.coins >= cost ? '#e85d04' : '#7a4a3a',
        () => buyUpgrade(up.id));
    }
  });
  button(520, 592, 240, 56, 'BACK TO FISHING', '#0e7c86', () => { G.mode = 'aim'; });
}

function drawMenu() {
  ctx.fillStyle = 'rgba(16,8,44,0.34)'; ctx.fillRect(0, 0, W, H);
  text('GOLDEN HOUR', 640, 150, 92, '#ffd76e', 'center');
  text('A N G L E R', 640, 232, 64, '#ffffff', 'center');
  text('One sunset. Three zones. A logbook to fill.', 640, 292, 27, '#ffe9c9', 'center', 700);
  panel(330, 330, 620, 196, 'rgba(16,22,54,0.86)');
  const lines = [
    'HOLD SPACE / mouse — charge the cast, release to throw',
    'Power picks the zone: shallows, midwater or the deep',
    'CLICK the instant the bobber dives to hook the fish',
    'HOLD to reel, RELEASE to rest — mind the tension!',
    `Earn ${DAY_TARGET} coins of fish before the light fades`,
  ];
  lines.forEach((l, i) => text(l, 640, 366 + i * 34, 21.5, '#eaf3ff', 'center', 650));
  button(490, 556, 300, 78, '▶  PLAY', '#e85d04', () => startGame());
  button(516, 650, 248, 54, 'SETTINGS', '#0e7c86', () => { G.settings = true; });
  text('Keyboard + mouse · sound on for the splash', 640, 742, 19, 'rgba(255,255,255,0.85)', 'center', 600);
}

function drawSettings() {
  ctx.fillStyle = 'rgba(10,8,36,0.6)'; ctx.fillRect(0, 0, W, H);
  panel(390, 210, 500, 380, 'rgba(18,26,60,0.97)');
  text('SETTINGS', 640, 262, 40, '#ffd76e', 'center');
  text(`Sound: ${isMuted() ? 'OFF' : 'ON'}`, 470, 340, 26, '#ffffff');
  button(720, 314, 130, 52, isMuted() ? 'UNMUTE' : 'MUTE', '#0e7c86',
    () => { initAudio(); setMuted(!isMuted()); });
  text(`Volume: ${Math.round(getVolume() * 100)}%`, 470, 420, 26, '#ffffff');
  button(700, 394, 70, 52, '−', '#5b6b8c', () => { initAudio(); setVolume(getVolume() - 0.1); });
  button(782, 394, 70, 52, '+', '#5b6b8c', () => { initAudio(); setVolume(getVolume() + 0.1); });
  text('M mute · P pause · S shop · R restart', 640, 492, 20, '#cfe3ff', 'center', 600);
  button(530, 524, 220, 54, 'DONE', '#e85d04', () => { G.settings = false; });
}

function drawDayEnd() {
  const won = G.dayValue >= G.target;
  ctx.fillStyle = 'rgba(12,6,38,0.52)'; ctx.fillRect(0, 0, W, H);
  panel(300, 128, 680, 520, 'rgba(18,26,60,0.96)');
  text(won ? '★ A GOLDEN DAY! ★' : 'THE LIGHT FADES…', 640, 190, 46, won ? '#ffd23e' : '#bfe9ff', 'center');
  text(won ? `You beat the ${G.target}-coin target!` : `You needed ${G.target} coins — the deep pays best.`,
    640, 240, 24, '#eaf3ff', 'center', 700);
  const best = G.catches.reduce((a, c) => (c.value > (a?.value || 0) ? c : a), null);
  const rows = [
    ['Fish caught', `${G.catches.length}`],
    ['Day value', `${G.dayValue} coins`],
    ['Best catch', best ? `${best.name} · ${best.kg}kg · ${best.value}` : '—'],
    ['Lines snapped', `${G.stats.snapped}`],
    ['Fish escaped', `${G.stats.escaped + G.stats.missed}`],
  ];
  rows.forEach(([k, v], i) => {
    text(k, 420, 306 + i * 52, 26, '#cfe3ff', 'left', 700);
    text(v, 860, 306 + i * 52, 26, '#ffffff', 'right');
  });
  if (best) { ctx.save(); ctx.translate(640, 548); drawFish(ctx, best.species, 190, G.t); ctx.restore(); }
  button(440, 592, 400, 66, 'FISH ANOTHER DAY', '#e85d04', () => resetDay());
}

function drawPause() {
  ctx.fillStyle = 'rgba(10,8,36,0.55)'; ctx.fillRect(0, 0, W, H);
  panel(440, 240, 400, 320, 'rgba(18,26,60,0.97)');
  text('PAUSED', 640, 306, 44, '#ffd76e', 'center');
  button(520, 352, 240, 58, 'RESUME', '#e85d04', () => { G.paused = false; });
  button(520, 426, 240, 58, 'SETTINGS', '#0e7c86', () => { G.settings = true; });
  button(520, 500 - 12, 240, 58, 'RESTART DAY', '#5b6b8c', () => resetDay());
}

function render() {
  buttons.length = 0;
  const mood = G.mode === 'menu' ? 'sunset' : G.dayLeft < 45 ? 'dusk' : G.dayLeft > DAY_SECONDS - 40 ? 'dawn' : 'sunset';
  drawSky(ctx, G.t, mood);
  drawWater(ctx, G.t, mood, G.mode !== 'menu');
  const tipNow = drawLineAndFish();
  drawDockAndAngler(ctx, G.t, G.rodBend, tipNow, G.reelSpin);
  // Splash particles.
  ctx.fillStyle = 'rgba(235,252,255,0.95)';
  for (const p of G.particles) { ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2); ctx.fill(); }

  if (G.mode !== 'menu') { drawHUD(); drawLog(); }
  if (G.mode === 'aim') drawPowerMeter();
  if (G.mode === 'fight' && G.fight) drawFightBars();
  if (G.messageT > 0 && G.mode !== 'menu') {
    ctx.font = '800 25px system-ui, sans-serif';
    const w = ctx.measureText(G.message).width + 44;
    ctx.fillStyle = 'rgba(13,22,48,0.85)'; rr(ctx, 640 - w / 2, 96, w, 50, 25); ctx.fill();
    ctx.strokeStyle = 'rgba(255,209,102,0.6)'; ctx.lineWidth = 2; rr(ctx, 640 - w / 2, 96, w, 50, 25); ctx.stroke();
    text(G.message, 640, 122, 25, '#ffffff', 'center');
  }
  if (G.mode === 'menu') drawMenu();
  if (G.mode === 'reveal' && G.reveal) drawReveal();
  if (G.mode === 'shop') drawShop();
  if (G.mode === 'dayend') drawDayEnd();
  if (G.paused && G.mode !== 'menu') drawPause();
  if (G.settings) drawSettings();
  // Register the HUD shop button action (drawn in drawHUD without one).
  if (G.mode === 'aim' || G.mode === 'waiting') {
    buttons.push({ x: 1152, y: 20, w: 100, h: 48, action: () => { if (G.mode === 'aim') openShop('aim'); } });
  }
}

// ---------- input ----------

function startGame() {
  initAudio();
  resetDay();
  // PLAY goes fullscreen and locks landscape where the browser allows.
  try {
    const el = document.documentElement;
    if (el.requestFullscreen) el.requestFullscreen().catch(() => {});
    if (screen.orientation && screen.orientation.lock) screen.orientation.lock('landscape').catch(() => {});
  } catch { /* fullscreen is a nicety, never a blocker */ }
}

function press() {
  initAudio();
  if (G.settings || G.paused) return;
  if (G.mode === 'menu') return;
  if (G.mode === 'aim') startCharge();
  else if (G.mode === 'waiting' || G.mode === 'bite') hookAttempt();
  else if (G.mode === 'fight') reeling = true;
}
function release() {
  if (G.mode === 'aim' && G.charging) releaseCast();
  reeling = false;
}

function canvasPos(e) {
  const r = canvas.getBoundingClientRect();
  return { x: (e.clientX - r.left) * W / r.width, y: (e.clientY - r.top) * H / r.height };
}
canvas.addEventListener('pointerdown', e => {
  const p = canvasPos(e);
  for (let i = buttons.length - 1; i >= 0; i--) {
    const b = buttons[i];
    if (p.x >= b.x && p.x <= b.x + b.w && p.y >= b.y && p.y <= b.y + b.h) {
      initAudio(); sfx.uiClick(); b.action(); return;
    }
  }
  press();
});
window.addEventListener('pointerup', release);
canvas.addEventListener('pointermove', e => { G.aimX = canvasPos(e).x; });

window.addEventListener('keydown', e => {
  if (e.repeat) return;
  const k = e.key.toLowerCase();
  if (k === ' ' || k === 'enter') {
    e.preventDefault();
    if (G.mode === 'menu' && !G.settings) startGame();
    else if (G.mode === 'reveal') { G.mode = 'aim'; G.reveal = null; }
    else if (G.mode === 'dayend') resetDay();
    else press();
  }
  else if (k === 'p' || k === 'escape') { if (G.mode !== 'menu') G.paused = !G.paused; }
  else if (k === 'm') { initAudio(); setMuted(!isMuted()); }
  else if (k === 's') { if (G.mode === 'aim') openShop('aim'); else if (G.mode === 'shop') G.mode = 'aim'; }
  else if (k === 'r') { if (G.mode !== 'menu') resetDay(); }
});
window.addEventListener('keyup', e => {
  if (e.key === ' ') release();
});

// ---------- staged screenshot states (real game, deterministic) ----------

function stageShot(name) {
  const seedCatches = [
    { species: 'perch', name: 'Amber Perch', kg: 0.7, value: 5, rarity: 'COMMON' },
    { species: 'snapper', name: 'Coral Snapper', kg: 1.4, value: 8, rarity: 'COMMON' },
    { species: 'dart', name: 'Silver Dart', kg: 1.1, value: 14, rarity: 'UNCOMMON' },
    { species: 'pike', name: 'Emerald Pike', kg: 2.9, value: 23, rarity: 'UNCOMMON' },
    { species: 'eel', name: 'Violet Ribbon Eel', kg: 2.2, value: 33, rarity: 'RARE' },
  ];
  G.catches = [...seedCatches];
  G.dayValue = seedCatches.reduce((s, c) => s + c.value, 0);
  G.coins = 64; G.dayLeft = 128; G.t = 7.3;
  if (name === 'cover') {
    // The cover: a Crimson Koi on the line, mid-leap, tension live,
    // catch counter and day log both readable.
    G.mode = 'fight';
    G.bobber = { x: 790, y: 548 };
    G.fight = {
      species: 'koi', stamina: 58, staminaMax: 96, tension: 74, overT: 0, slackT: 0,
      dist: 0.62, time: 3.49, surgeIn: 9, surgeWarn: 0, surging: 0, surgeDir: 1,
      fishX: 762, fishY: 548, leap: 0.92,
    };
    G.rodBend = 0.82;
    say('HOLD to reel — RELEASE when it surges!', 99);
  } else if (name === 'cast') {
    G.mode = 'bite'; G.dayLeft = 186; G.t = 12.6;
    G.bobber = { x: 1046, y: 592 };
    G.pendingSpecies = 'leviathan';
    G.biteTotal = 0.48; G.biteWindow = 0.31;
    G.rodBend = 0.3;
    say('BITE! Click NOW to hook it!', 99);
  } else if (name === 'reveal') {
    G.catches.push({ species: 'koi', name: 'Crimson Koi', kg: 4.1, value: 102, rarity: 'EPIC' });
    G.dayValue += 102; G.coins = 166; G.dayLeft = 74; G.t = 21.4;
    G.mode = 'reveal';
    G.reveal = { species: 'koi', name: 'Crimson Koi', kg: 4.1, value: 102, rarity: 'EPIC', t: 1.2 };
    G.rodBend = 0.16;
  } else if (name === 'shop') {
    G.catches.push({ species: 'koi', name: 'Crimson Koi', kg: 4.1, value: 102, rarity: 'EPIC' });
    G.dayValue += 102; G.coins = 118; G.dayLeft = 96; G.t = 31.8;
    G.upgrades = { line: 1, lure: 1, rod: 0 };
    G.mode = 'shop';
  }
}
if (SHOT) stageShot(SHOT);

// Bot / playtest surface: read state, drive the same inputs a player has.
window.GHA = {
  state: () => ({
    mode: G.mode, paused: G.paused, catches: G.catches.length, coins: G.coins,
    dayValue: G.dayValue, target: G.target, dayLeft: Math.round(G.dayLeft * 10) / 10,
    won: G.won, power: G.power, charging: G.charging,
    fight: G.fight ? {
      species: G.fight.species, tension: Math.round(G.fight.tension),
      lineStrength: lineStrength(), stamina: Math.round(G.fight.stamina),
      surgeWarn: G.fight.surgeWarn > 0, surging: G.fight.surging > 0,
    } : null,
    stats: { ...G.stats }, upgrades: { ...G.upgrades },
  }),
  start: () => startGame(),
  press, release,
  openShop: () => openShop('aim'),
  buy: id => buyUpgrade(id),
  closeShop: () => { if (G.mode === 'shop') G.mode = 'aim'; },
  restart: () => resetDay(),
};

let last = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000) * SPEED;
  last = now;
  update(dt);
  render();
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
