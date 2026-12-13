// All artwork for Golden Hour Angler is drawn in code on a 2D canvas:
// a cinematic sunset over the water, layered shore, dock and angler in
// the foreground, and seven fish with distinct silhouettes and colours
// that stay readable at thumbnail size. No image files.

import { ZONES, SPECIES } from './species.js';

export const W = 1280, H = 800, HORIZON = 336;

function grad(ctx, x0, y0, x1, y1, stops) {
  const g = ctx.createLinearGradient(x0, y0, x1, y1);
  for (const [o, c] of stops) g.addColorStop(o, c);
  return g;
}

export function rr(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

export function drawSky(ctx, t, mood = 'sunset') {
  const palettes = {
    sunset: [[0, '#2b1055'], [0.34, '#7597de'], [0.58, '#ff7e5f'], [0.82, '#feb47b'], [1, '#ffe29a']],
    dawn:   [[0, '#1d3557'], [0.4, '#457b9d'], [0.68, '#a8dadc'], [0.88, '#ffe8b6'], [1, '#fff3d6']],
    dusk:   [[0, '#12082e'], [0.4, '#3b1663'], [0.66, '#93356e'], [0.86, '#e85d75'], [1, '#ffb26b']],
  };
  ctx.fillStyle = grad(ctx, 0, 0, 0, HORIZON + 30, palettes[mood] || palettes.sunset);
  ctx.fillRect(0, 0, W, HORIZON + 30);

  // Sun with a warm halo, low over the water.
  const sunX = 756, sunY = HORIZON - 78;
  const halo = ctx.createRadialGradient(sunX, sunY, 10, sunX, sunY, 300);
  halo.addColorStop(0, 'rgba(255,214,120,0.85)');
  halo.addColorStop(0.35, 'rgba(255,150,80,0.35)');
  halo.addColorStop(1, 'rgba(255,120,80,0)');
  ctx.fillStyle = halo; ctx.fillRect(sunX - 320, sunY - 320, 640, 640);
  ctx.fillStyle = '#fff3c4';
  ctx.beginPath(); ctx.arc(sunX, sunY, 56, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#ffd76e';
  ctx.beginPath(); ctx.arc(sunX, sunY, 47, 0, Math.PI * 2); ctx.fill();

  // Layered clouds drifting slowly, lit from below.
  const clouds = [[150, 78, 1.15], [430, 52, 0.8], [700, 96, 1.3], [1030, 60, 0.95], [1180, 132, 0.7], [300, 150, 0.62]];
  for (let i = 0; i < clouds.length; i++) {
    const [cx, cy, s] = clouds[i];
    const x = ((cx + t * (4 + i * 1.6)) % (W + 360)) - 180;
    drawCloud(ctx, x, cy, s, mood);
  }

  // Birds heading home.
  ctx.strokeStyle = 'rgba(40,16,64,0.85)'; ctx.lineWidth = 3; ctx.lineCap = 'round';
  for (let i = 0; i < 7; i++) {
    const bx = ((i * 173 + t * 22) % (W + 120)) - 60;
    const by = 92 + (i % 3) * 34 + Math.sin(t * 2 + i) * 5;
    const flap = Math.sin(t * 7 + i * 1.7) * 6;
    ctx.beginPath();
    ctx.moveTo(bx - 13, by + flap); ctx.quadraticCurveTo(bx - 4, by - 5, bx, by);
    ctx.quadraticCurveTo(bx + 4, by - 5, bx + 13, by + flap);
    ctx.stroke();
  }

  // Far mountains, then the near treeline shore.
  ctx.fillStyle = 'rgba(74,44,116,0.75)';
  ctx.beginPath(); ctx.moveTo(0, HORIZON);
  const peaks = [[0, 300], [140, 232], [300, 292], [470, 208], [640, 286], [800, 240], [980, 300], [1120, 252], [1280, 296]];
  for (const [x, y] of peaks) ctx.lineTo(x, y);
  ctx.lineTo(W, HORIZON); ctx.closePath(); ctx.fill();

  ctx.fillStyle = '#1d4d3a';
  ctx.beginPath(); ctx.moveTo(0, HORIZON + 4);
  for (let x = 0; x <= W; x += 32) ctx.lineTo(x, HORIZON - 14 - Math.abs(Math.sin(x * 0.021)) * 26);
  ctx.lineTo(W, HORIZON + 6); ctx.closePath(); ctx.fill();
  // Pine silhouettes on the shore.
  ctx.fillStyle = '#123b2a';
  for (let i = 0; i < 46; i++) {
    const x = (i * 97) % W, hgt = 26 + ((i * 37) % 30), base = HORIZON + 2;
    ctx.beginPath();
    ctx.moveTo(x - 9, base); ctx.lineTo(x, base - hgt); ctx.lineTo(x + 9, base);
    ctx.closePath(); ctx.fill();
  }
  drawLighthouse(ctx, 1216, HORIZON + 2, t);
}

function drawCloud(ctx, x, y, s, mood) {
  const top = mood === 'dawn' ? 'rgba(255,255,255,0.92)' : 'rgba(255,205,190,0.9)';
  const shade = mood === 'dawn' ? 'rgba(190,214,235,0.85)' : 'rgba(196,110,160,0.75)';
  ctx.save(); ctx.translate(x, y); ctx.scale(s, s);
  ctx.fillStyle = shade;
  for (const [cx, cy, r] of [[-58, 12, 34], [-16, 2, 46], [34, 8, 40], [72, 16, 28]]) {
    ctx.beginPath(); ctx.arc(cx, cy + 9, r, 0, Math.PI * 2); ctx.fill();
  }
  ctx.fillStyle = top;
  for (const [cx, cy, r] of [[-58, 8, 34], [-16, -4, 46], [34, 3, 40], [72, 12, 28]]) {
    ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.fill();
  }
  ctx.restore();
}

function drawLighthouse(ctx, x, base, t) {
  ctx.save(); ctx.translate(x, base);
  ctx.fillStyle = '#26324d';
  ctx.beginPath(); ctx.moveTo(-34, 0); ctx.lineTo(-16, -16); ctx.lineTo(20, -14); ctx.lineTo(38, 0); ctx.closePath(); ctx.fill();
  for (let i = 0; i < 5; i++) {
    ctx.fillStyle = i % 2 ? '#e8452c' : '#fff6e8';
    const y0 = -14 - i * 21, w0 = 15 - i * 1.4, w1 = 15 - (i + 1) * 1.4;
    ctx.beginPath();
    ctx.moveTo(-w0, y0); ctx.lineTo(w0, y0); ctx.lineTo(w1, y0 - 21); ctx.lineTo(-w1, y0 - 21);
    ctx.closePath(); ctx.fill();
  }
  ctx.fillStyle = '#1b2440'; ctx.fillRect(-11, -128, 22, 10);
  const lamp = 0.65 + 0.35 * Math.sin(t * 1.6);
  ctx.fillStyle = `rgba(255,230,150,${lamp})`;
  ctx.beginPath(); ctx.arc(0, -112, 8, 0, Math.PI * 2); ctx.fill();
  const beam = ctx.createLinearGradient(0, -112, -190, -86);
  beam.addColorStop(0, `rgba(255,236,170,${0.34 * lamp})`); beam.addColorStop(1, 'rgba(255,236,170,0)');
  ctx.fillStyle = beam;
  ctx.beginPath(); ctx.moveTo(0, -118); ctx.lineTo(-196, -104); ctx.lineTo(-196, -64); ctx.lineTo(0, -106); ctx.closePath(); ctx.fill();
  ctx.restore();
}

export function drawWater(ctx, t, mood = 'sunset', showZones = true) {
  const deep = mood === 'dusk' ? '#0b2a52' : '#0e4d7a';
  ctx.fillStyle = grad(ctx, 0, HORIZON, 0, H, [[0, '#f7a56b'], [0.08, '#2e8fb8'], [0.38, '#1273a8'], [1, deep]]);
  ctx.fillRect(0, HORIZON, W, H - HORIZON);

  // Sun glitter path.
  for (let i = 0; i < 90; i++) {
    const yy = HORIZON + 8 + ((i * 53) % (H - HORIZON - 30));
    const spread = 26 + (yy - HORIZON) * 0.34;
    const xx = 756 + Math.sin(i * 12.9898) * spread + Math.sin(t * 2.2 + i) * 7;
    const wdt = 12 + ((i * 29) % 42) * (0.5 + (yy - HORIZON) / 460);
    ctx.fillStyle = `rgba(255,${190 + (i % 40)},110,${0.16 + 0.3 * Math.abs(Math.sin(t * 1.8 + i * 2.3))})`;
    rr(ctx, xx - wdt / 2, yy, wdt, 3.4, 2); ctx.fill();
  }
  // Rolling wave highlights across the whole surface.
  ctx.lineCap = 'round';
  for (let row = 0; row < 9; row++) {
    const yy = HORIZON + 26 + row * 52;
    ctx.strokeStyle = `rgba(190,240,255,${0.1 + row * 0.016})`;
    ctx.lineWidth = 2.4;
    for (let i = 0; i < 11; i++) {
      const xx = ((i * 137 + row * 61 + t * (14 + row * 4)) % (W + 160)) - 80;
      ctx.beginPath();
      ctx.moveTo(xx, yy + Math.sin(t * 2 + i + row) * 2.5);
      ctx.quadraticCurveTo(xx + 26, yy - 5, xx + 56, yy + Math.sin(t * 2 + i) * 2.5);
      ctx.stroke();
    }
  }
  // Underwater silhouettes: weed beds and cruising shadows.
  ctx.strokeStyle = 'rgba(8,80,60,0.5)'; ctx.lineWidth = 5;
  for (let i = 0; i < 26; i++) {
    const x = 340 + ((i * 173) % 900), sway = Math.sin(t * 1.4 + i * 2.1) * 9;
    ctx.beginPath(); ctx.moveTo(x, H);
    ctx.quadraticCurveTo(x + sway, H - 60, x + sway * 1.7, H - 96 - (i % 4) * 16);
    ctx.stroke();
  }
  ctx.fillStyle = 'rgba(6,40,70,0.35)';
  for (let i = 0; i < 5; i++) {
    const x = ((i * 311 + t * (16 + i * 5)) % (W + 240)) - 120;
    const y = 560 + (i % 3) * 66 + Math.sin(t + i * 2) * 8;
    ctx.beginPath(); ctx.ellipse(x, y, 44, 13, 0, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.moveTo(x - 42, y); ctx.lineTo(x - 66, y - 14); ctx.lineTo(x - 66, y + 14); ctx.closePath(); ctx.fill();
  }

  if (!showZones) return;
  // Cast-zone bands with buoy lines and big readable labels.
  for (const z of ZONES) {
    ctx.fillStyle = z.tint;
    ctx.fillRect(z.x0, HORIZON + 46, z.x1 - z.x0, H - HORIZON - 46);
    ctx.strokeStyle = 'rgba(255,255,255,0.4)'; ctx.lineWidth = 2; ctx.setLineDash([8, 9]);
    ctx.beginPath(); ctx.moveTo(z.x0, HORIZON + 46); ctx.lineTo(z.x0, H - 8); ctx.stroke();
    ctx.setLineDash([]);
    for (let y = HORIZON + 66; y < H - 30; y += 86) {
      ctx.fillStyle = '#ff4757';
      ctx.beginPath(); ctx.arc(z.x0, y + Math.sin(t * 2.4 + y) * 3, 7, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath(); ctx.arc(z.x0, y + Math.sin(t * 2.4 + y) * 3, 3, 0, Math.PI * 2); ctx.fill();
    }
    const cx = (z.x0 + z.x1) / 2;
    ctx.textAlign = 'center';
    ctx.font = '800 25px system-ui, sans-serif';
    ctx.fillStyle = 'rgba(6,30,54,0.55)';
    const labelW = ctx.measureText(z.name).width + 30;
    rr(ctx, cx - labelW / 2, HORIZON + 54, labelW, 40, 12); ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.fillText(z.name, cx, HORIZON + 83);
    ctx.font = '700 16px system-ui, sans-serif';
    ctx.fillStyle = 'rgba(255,240,200,0.95)';
    ctx.fillText(z.label, cx, HORIZON + 116);
  }
}

export function drawDockAndAngler(ctx, t, rodBend, rodTip, reelSpin) {
  // Dock planks sweeping in from the lower-left foreground.
  ctx.save();
  ctx.fillStyle = '#5b3a22';
  ctx.beginPath();
  ctx.moveTo(0, 668); ctx.lineTo(392, 622); ctx.lineTo(430, 676); ctx.lineTo(0, 800);
  ctx.closePath(); ctx.fill();
  for (let i = 0; i < 7; i++) {
    const y = 664 + i * 20;
    ctx.strokeStyle = i % 2 ? 'rgba(30,16,8,0.55)' : 'rgba(255,190,120,0.22)';
    ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(0, y + 18); ctx.lineTo(398 - i * 4, y - 26); ctx.stroke();
  }
  ctx.fillStyle = '#3d2716';
  for (const [x, y] of [[58, 700], [210, 678], [356, 652]]) ctx.fillRect(x, y, 20, 130);
  // Tackle box, bucket of bait, lantern and a coiled rope: lived-in detail.
  ctx.fillStyle = '#c73e2e'; rr(ctx, 44, 616, 96, 52, 8); ctx.fill();
  ctx.fillStyle = '#8f2718'; rr(ctx, 44, 616, 96, 15, 7); ctx.fill();
  ctx.strokeStyle = '#5e1509'; ctx.lineWidth = 5;
  ctx.beginPath(); ctx.arc(92, 618, 24, Math.PI, 0); ctx.stroke();
  ctx.fillStyle = '#ffd23e'; rr(ctx, 82, 640, 20, 14, 3); ctx.fill();
  ctx.fillStyle = '#2e86ab';
  ctx.beginPath(); ctx.moveTo(292, 612); ctx.lineTo(344, 612); ctx.lineTo(336, 660); ctx.lineTo(300, 660); ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#bfe9ff'; ctx.beginPath(); ctx.ellipse(318, 612, 27, 7, 0, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = '#d9a05b'; ctx.lineWidth = 6;
  for (let i = 0; i < 3; i++) { ctx.beginPath(); ctx.ellipse(196, 668 - i * 5, 34 - i * 6, 10, 0, 0, Math.PI * 2); ctx.stroke(); }
  const glow = ctx.createRadialGradient(384, 622, 4, 384, 622, 74);
  glow.addColorStop(0, 'rgba(255,205,110,0.75)'); glow.addColorStop(1, 'rgba(255,205,110,0)');
  ctx.fillStyle = glow; ctx.fillRect(306, 544, 156, 156);
  ctx.fillStyle = '#22304d'; rr(ctx, 368, 598, 32, 46, 6); ctx.fill();
  ctx.fillStyle = '#ffd98a'; rr(ctx, 374, 606, 20, 28, 4); ctx.fill();
  ctx.restore();

  drawAngler(ctx, t, rodBend, rodTip, reelSpin);
}

function drawAngler(ctx, t, rodBend, rodTip, reelSpin) {
  const hipX = 196, hipY = 622;
  const bob = Math.sin(t * 1.7) * 2;
  ctx.save();
  // Soft shadow on the dock.
  ctx.fillStyle = 'rgba(20,10,4,0.35)';
  ctx.beginPath(); ctx.ellipse(hipX + 6, 672, 76, 15, 0, 0, Math.PI * 2); ctx.fill();
  // Legs and boots.
  ctx.strokeStyle = '#274156'; ctx.lineWidth = 25; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(hipX - 8, hipY); ctx.lineTo(hipX - 34, 668); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(hipX + 14, hipY); ctx.lineTo(hipX + 48, 666); ctx.stroke();
  ctx.fillStyle = '#1c1c26';
  rr(ctx, hipX - 62, 660, 44, 17, 7); ctx.fill();
  rr(ctx, hipX + 34, 658, 46, 17, 7); ctx.fill();
  // Jacket torso, leaning into the fight with the rod bend.
  const lean = rodBend * 16;
  ctx.fillStyle = '#ff7a1a';
  ctx.beginPath();
  ctx.moveTo(hipX - 34, hipY + 8);
  ctx.quadraticCurveTo(hipX - 44 + lean * 0.4, hipY - 92 + bob, hipX - 8 + lean, hipY - 118 + bob);
  ctx.quadraticCurveTo(hipX + 42 + lean, hipY - 112 + bob, hipX + 40, hipY + 6);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#e85d04';
  ctx.beginPath();
  ctx.moveTo(hipX + 2 + lean * 0.7, hipY - 116 + bob);
  ctx.quadraticCurveTo(hipX + 42 + lean, hipY - 110 + bob, hipX + 40, hipY + 6);
  ctx.lineTo(hipX + 6, hipY + 8); ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#ffd23e'; ctx.fillRect(hipX - 36, hipY - 6, 78, 13); // belt
  // Head, cap and a determined grin.
  const headX = hipX + 14 + lean, headY = hipY - 152 + bob;
  ctx.fillStyle = '#f2b183';
  ctx.beginPath(); ctx.arc(headX, headY, 31, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#0e7c86';
  ctx.beginPath(); ctx.arc(headX, headY - 8, 32, Math.PI, 0); ctx.fill();
  ctx.beginPath(); ctx.ellipse(headX + 34, headY - 10, 24, 7, 0.12, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#ffd23e'; ctx.beginPath(); ctx.arc(headX + 2, headY - 30, 7, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#22304d';
  ctx.beginPath(); ctx.arc(headX + 15, headY + 1, 3.6, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = '#8a4b21'; ctx.lineWidth = 3.4;
  ctx.beginPath(); ctx.arc(headX + 14, headY + 9, 10, 0.15, Math.PI * 0.62); ctx.stroke();
  ctx.fillStyle = 'rgba(255,120,90,0.55)';
  ctx.beginPath(); ctx.arc(headX + 24, headY + 11, 7, 0, Math.PI * 2); ctx.fill();

  // Rod: a long tapered curve from the hands to rodTip, bending with load.
  const handX = hipX + 62 + lean, handY = hipY - 74 + bob;
  const midX = (handX + rodTip.x) / 2 + 30, midY = Math.min(handY, rodTip.y) - 120 + rodBend * 130;
  ctx.strokeStyle = '#26324d'; ctx.lineWidth = 9; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(hipX + 30, hipY - 44); ctx.lineTo(handX, handY); ctx.stroke();
  ctx.strokeStyle = '#7c4a21'; ctx.lineWidth = 7;
  ctx.beginPath(); ctx.moveTo(handX, handY);
  ctx.quadraticCurveTo(midX, midY, rodTip.x, rodTip.y); ctx.stroke();
  ctx.strokeStyle = '#a86a33'; ctx.lineWidth = 3.4;
  ctx.beginPath(); ctx.moveTo(handX, handY);
  ctx.quadraticCurveTo(midX, midY, rodTip.x, rodTip.y); ctx.stroke();
  // Guides along the rod.
  ctx.fillStyle = '#dfe9f5';
  for (let i = 1; i <= 4; i++) {
    const u = i / 5;
    const gx = (1 - u) * (1 - u) * handX + 2 * (1 - u) * u * midX + u * u * rodTip.x;
    const gy = (1 - u) * (1 - u) * handY + 2 * (1 - u) * u * midY + u * u * rodTip.y;
    ctx.beginPath(); ctx.arc(gx, gy + 5, 4.4, 0, Math.PI * 2); ctx.fill();
  }
  // Arms gripping the rod; front hand works the reel.
  ctx.strokeStyle = '#ff7a1a'; ctx.lineWidth = 21;
  ctx.beginPath(); ctx.moveTo(hipX + 26 + lean, hipY - 96 + bob);
  ctx.quadraticCurveTo(handX - 34, handY - 26, handX - 4, handY - 4); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(hipX + 10 + lean, hipY - 88 + bob);
  ctx.quadraticCurveTo(handX - 56, handY + 34, handX - 22, handY + 24); ctx.stroke();
  ctx.fillStyle = '#f2b183';
  ctx.beginPath(); ctx.arc(handX - 2, handY - 3, 12, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.arc(handX - 24, handY + 26, 11, 0, Math.PI * 2); ctx.fill();
  // Reel with a spinning handle while reeling.
  ctx.fillStyle = '#22304d';
  ctx.beginPath(); ctx.arc(handX - 14, handY + 20, 15, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#ffd23e';
  ctx.beginPath(); ctx.arc(handX - 14, handY + 20, 6, 0, Math.PI * 2); ctx.fill();
  const ha = reelSpin;
  ctx.strokeStyle = '#dfe9f5'; ctx.lineWidth = 4;
  ctx.beginPath(); ctx.moveTo(handX - 14, handY + 20);
  ctx.lineTo(handX - 14 + Math.cos(ha) * 19, handY + 20 + Math.sin(ha) * 19); ctx.stroke();
  ctx.fillStyle = '#e8452c';
  ctx.beginPath(); ctx.arc(handX - 14 + Math.cos(ha) * 21, handY + 20 + Math.sin(ha) * 21, 6, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
  return { handX, handY };
}

// One fish, centred at (0,0) facing right, `len` long. Each species has
// its own silhouette: deep perch, forked snapper, needle dart, long
// pike, ribbon eel, flowing koi, crowned leviathan.
export function drawFish(ctx, speciesId, len, t = 0, flop = 0) {
  const s = SPECIES[speciesId];
  const L = len, Hh = len * (s.shape === 'eel' ? 0.16 : s.shape === 'dart' ? 0.24 : s.shape === 'pike' ? 0.27 : 0.335);
  ctx.save();
  const wiggle = Math.sin(t * 9 + flop) * 0.06;
  ctx.rotate(wiggle);
  // Tail fin (forked, fan or ribbon by species).
  ctx.fillStyle = s.fin;
  ctx.beginPath();
  if (s.shape === 'eel') {
    ctx.moveTo(-L * 0.34, 0);
    ctx.quadraticCurveTo(-L * 0.62, -Hh * 1.5, -L * 0.78, -Hh * 0.4);
    ctx.quadraticCurveTo(-L * 0.6, Hh * 0.4, -L * 0.78, Hh * 1.5);
    ctx.quadraticCurveTo(-L * 0.58, Hh * 0.9, -L * 0.34, Hh * 0.5);
  } else if (s.shape === 'koi' || s.shape === 'leviathan') {
    ctx.moveTo(-L * 0.36, 0);
    ctx.quadraticCurveTo(-L * 0.64, -Hh * 1.1, -L * 0.7, -Hh * 0.2);
    ctx.quadraticCurveTo(-L * 0.6, 0, -L * 0.7, Hh * 0.55);
    ctx.quadraticCurveTo(-L * 0.6, Hh * 0.95, -L * 0.36, Hh * 0.42);
  } else {
    ctx.moveTo(-L * 0.36, 0);
    ctx.lineTo(-L * 0.66, -Hh * 0.95);
    ctx.lineTo(-L * 0.56, 0);
    ctx.lineTo(-L * 0.66, Hh * 0.95);
    ctx.lineTo(-L * 0.36, Hh * 0.3);
  }
  ctx.closePath(); ctx.fill();
  // Body.
  const bodyGrad = grad(ctx, 0, -Hh, 0, Hh, [[0, s.body], [0.62, s.body], [1, s.belly]]);
  ctx.fillStyle = bodyGrad;
  ctx.beginPath();
  if (s.shape === 'eel') {
    ctx.moveTo(-L * 0.42, 0);
    ctx.quadraticCurveTo(-L * 0.1, -Hh * 1.15, L * 0.3, -Hh * 0.75);
    ctx.quadraticCurveTo(L * 0.52, -Hh * 0.3, L * 0.52, 0);
    ctx.quadraticCurveTo(L * 0.52, Hh * 0.55, L * 0.24, Hh * 0.85);
    ctx.quadraticCurveTo(-L * 0.12, Hh * 1.1, -L * 0.42, 0);
  } else if (s.shape === 'dart' || s.shape === 'pike') {
    ctx.moveTo(-L * 0.44, 0);
    ctx.quadraticCurveTo(-L * 0.05, -Hh, L * 0.34, -Hh * 0.55);
    ctx.quadraticCurveTo(L * 0.56, -Hh * 0.12, L * 0.56, 0);
    ctx.quadraticCurveTo(L * 0.5, Hh * 0.5, L * 0.2, Hh * 0.78);
    ctx.quadraticCurveTo(-L * 0.15, Hh * 0.9, -L * 0.44, 0);
  } else {
    ctx.moveTo(-L * 0.42, 0);
    ctx.quadraticCurveTo(-L * 0.18, -Hh * 1.12, L * 0.18, -Hh * 0.95);
    ctx.quadraticCurveTo(L * 0.52, -Hh * 0.55, L * 0.52, 0);
    ctx.quadraticCurveTo(L * 0.5, Hh * 0.72, L * 0.12, Hh * 0.95);
    ctx.quadraticCurveTo(-L * 0.2, Hh * 1.05, -L * 0.42, 0);
  }
  ctx.closePath(); ctx.fill();
  // Rim light along the back so the fish pops off the water.
  ctx.strokeStyle = 'rgba(255,246,200,0.9)'; ctx.lineWidth = Math.max(2.4, len * 0.016);
  ctx.beginPath();
  ctx.moveTo(-L * 0.38, -Hh * 0.28);
  ctx.quadraticCurveTo(-L * 0.05, -Hh * 1.08, L * 0.34, -Hh * 0.68);
  ctx.stroke();
  // Markings per species.
  ctx.save();
  ctx.clip();
  if (s.shape === 'perch' || s.shape === 'snapper') {
    ctx.fillStyle = s.stripe; ctx.globalAlpha = 0.55;
    for (let i = 0; i < 4; i++) {
      ctx.save(); ctx.translate(-L * 0.24 + i * L * 0.17, 0); ctx.rotate(0.24);
      ctx.fillRect(-L * 0.035, -Hh * 1.2, L * 0.07, Hh * 2.4); ctx.restore();
    }
    ctx.globalAlpha = 1;
  } else if (s.shape === 'koi' || s.shape === 'leviathan') {
    ctx.fillStyle = s.stripe; ctx.globalAlpha = 0.55;
    for (const [px, py, pr] of [[-0.22, 0.1, 0.11], [0.02, 0.42, 0.13], [0.24, 0.05, 0.09], [-0.05, -0.4, 0.08]]) {
      ctx.beginPath(); ctx.ellipse(px * L, py * Hh, pr * L * 0.62, pr * Hh * 1.5, 0.4, 0, Math.PI * 2); ctx.fill();
    }
    ctx.globalAlpha = 1;
  } else if (s.shape === 'pike' || s.shape === 'eel') {
    ctx.fillStyle = 'rgba(255,255,255,0.5)';
    for (let i = 0; i < 9; i++) {
      ctx.beginPath();
      ctx.arc(-L * 0.34 + i * L * 0.1, Math.sin(i * 2.4) * Hh * 0.42, len * 0.02, 0, Math.PI * 2);
      ctx.fill();
    }
  } else {
    ctx.fillStyle = s.stripe; ctx.globalAlpha = 0.8;
    ctx.fillRect(-L * 0.44, -Hh * 0.14, L * 0.96, Hh * 0.28);
    ctx.globalAlpha = 1;
  }
  // Scale sheen.
  ctx.fillStyle = 'rgba(255,255,255,0.16)';
  ctx.beginPath(); ctx.ellipse(L * 0.02, -Hh * 0.42, L * 0.34, Hh * 0.34, -0.12, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
  // Dorsal + pectoral fins.
  ctx.fillStyle = s.fin;
  ctx.beginPath();
  ctx.moveTo(-L * 0.2, -Hh * 0.82);
  ctx.quadraticCurveTo(L * 0.02, -Hh * 1.3, L * 0.24, -Hh * 0.8);
  ctx.quadraticCurveTo(L * 0.02, -Hh * 0.62, -L * 0.2, -Hh * 0.82);
  ctx.closePath(); ctx.fill();
  ctx.beginPath();
  ctx.moveTo(L * 0.14, Hh * 0.34);
  ctx.quadraticCurveTo(L * 0.02, Hh * 1.05, -L * 0.12, Hh * 0.98);
  ctx.quadraticCurveTo(L * 0.02, Hh * 0.55, L * 0.14, Hh * 0.34);
  ctx.closePath(); ctx.fill();
  if (s.shape === 'leviathan') {
    // A little crown of golden spines: the legend announces itself.
    ctx.fillStyle = '#fff0a8';
    for (let i = 0; i < 5; i++) {
      const x = L * (0.16 + i * 0.075), y = -Hh * (0.86 + Math.sin(i * 1.2) * 0.1);
      ctx.beginPath(); ctx.moveTo(x - 6, y); ctx.lineTo(x, y - len * 0.13); ctx.lineTo(x + 6, y); ctx.closePath(); ctx.fill();
    }
  }
  if (s.shape === 'eel') {
    ctx.strokeStyle = s.fin; ctx.lineWidth = Math.max(2.4, len * 0.014); ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(L * 0.5, -Hh * 0.3);
    ctx.quadraticCurveTo(L * 0.66, -Hh * 1.1, L * 0.58, -Hh * 1.7); ctx.stroke();
    ctx.fillStyle = '#ffe66e';
    ctx.beginPath(); ctx.arc(L * 0.58, -Hh * 1.74, len * 0.03, 0, Math.PI * 2); ctx.fill();
  }
  // Gill curve, eye and mouth.
  ctx.strokeStyle = 'rgba(20,20,40,0.35)'; ctx.lineWidth = Math.max(2, len * 0.012);
  ctx.beginPath(); ctx.arc(L * 0.3, 0, Hh * 0.62, -1.1, 1.1); ctx.stroke();
  ctx.fillStyle = '#ffffff';
  ctx.beginPath(); ctx.arc(L * 0.38, -Hh * 0.3, len * 0.045, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#16213a';
  ctx.beginPath(); ctx.arc(L * 0.395, -Hh * 0.3, len * 0.026, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.beginPath(); ctx.arc(L * 0.405, -Hh * 0.36, len * 0.01, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = 'rgba(20,20,40,0.55)'; ctx.lineWidth = Math.max(2.2, len * 0.014);
  ctx.beginPath(); ctx.arc(L * 0.47, Hh * 0.16, len * 0.05, 0.4, 2.2); ctx.stroke();
  ctx.restore();
}

export function drawSplash(ctx, x, y, t, scale = 1, alpha = 1) {
  ctx.save(); ctx.translate(x, y); ctx.scale(scale, scale);
  ctx.globalAlpha = alpha;
  ctx.strokeStyle = 'rgba(220,248,255,0.9)'; ctx.lineWidth = 3.4; ctx.lineCap = 'round';
  for (let i = 0; i < 3; i++) {
    const r = 26 + i * 24 + Math.sin(t * 6 - i) * 5;
    ctx.beginPath(); ctx.ellipse(0, 6, r, r * 0.3, 0, 0.15, Math.PI - 0.15); ctx.stroke();
  }
  ctx.fillStyle = 'rgba(235,252,255,0.95)';
  for (let i = 0; i < 22; i++) {
    const a = (i / 22) * Math.PI - Math.PI;
    const d = 34 + ((i * 37) % 46) + Math.sin(t * 9 + i * 2.7) * 8;
    const px = Math.cos(a) * d * 1.25;
    const py = Math.sin(a) * d * 0.85 - 12 - ((i * 23) % 30);
    ctx.beginPath(); ctx.arc(px, py, 2.6 + (i % 3), 0, Math.PI * 2); ctx.fill();
  }
  ctx.restore();
}

export function drawBobber(ctx, x, y, t, dipped = 0) {
  const bobY = y + Math.sin(t * 3.2) * 3 + dipped * 14;
  ctx.strokeStyle = 'rgba(220,248,255,0.75)'; ctx.lineWidth = 2.6;
  ctx.beginPath(); ctx.ellipse(x, y + 8, 26 + Math.sin(t * 4) * 4, 8, 0, 0, Math.PI * 2); ctx.stroke();
  ctx.fillStyle = '#ffffff';
  ctx.beginPath(); ctx.arc(x, bobY, 13, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#e8452c';
  ctx.beginPath(); ctx.arc(x, bobY, 13, Math.PI, 0); ctx.fill();
  ctx.fillStyle = '#ffd23e'; ctx.fillRect(x - 2.4, bobY - 30, 4.8, 18);
  ctx.beginPath(); ctx.arc(x, bobY - 32, 5.4, 0, Math.PI * 2); ctx.fill();
  return bobY - 32;
}
