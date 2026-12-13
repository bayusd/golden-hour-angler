// Species table, cast zones and the rarity ladder for Golden Hour Angler.
// Zone expected values mirror the design bench (fishing_bench.py, PASS):
// shallows EV ~6.2, midwater EV ~17.2, deep EV ~52.9 coins per catch,
// and the rarest species is 4.2% of deep catches (gate: <= 5%).

export const ZONES = [
  { id: 'shallow', name: 'SHALLOWS', x0: 330, x1: 565, tint: 'rgba(64,224,208,0.16)', label: 'common fish' },
  { id: 'mid',     name: 'MIDWATER', x0: 565, x1: 825, tint: 'rgba(30,144,255,0.14)', label: 'better fish' },
  { id: 'deep',    name: 'THE DEEP', x0: 825, x1: 1270, tint: 'rgba(90,40,200,0.20)', label: 'rare giants' },
];

// shape: silhouette family drawn by art.js; power: fight strength 1..10;
// stamina: seconds of good reeling to land; biteMs: hook reaction window.
export const SPECIES = {
  perch:      { name: 'Amber Perch',    shape: 'perch',  body: '#ffb02e', belly: '#ffe3a3', fin: '#e25822', stripe: '#8a3b12',
                kg: [0.3, 0.9],  value: [3, 6],     power: 2, stamina: 22, biteMs: 800, rarity: 'COMMON' },
  snapper:    { name: 'Coral Snapper',  shape: 'snapper', body: '#ff5d73', belly: '#ffd6da', fin: '#c21847', stripe: '#7e0c2e',
                kg: [0.8, 1.8],  value: [6, 10],    power: 3, stamina: 34, biteMs: 760, rarity: 'COMMON' },
  dart:       { name: 'Silver Dart',    shape: 'dart',   body: '#cfe8ff', belly: '#ffffff', fin: '#3e7cb1', stripe: '#2c5f8a',
                kg: [0.6, 1.4],  value: [10, 16],   power: 4, stamina: 40, biteMs: 700, rarity: 'UNCOMMON' },
  pike:       { name: 'Emerald Pike',   shape: 'pike',   body: '#17b978', belly: '#d2f7c5', fin: '#0b6e4f', stripe: '#083f2c',
                kg: [1.8, 3.6],  value: [16, 28],   power: 6, stamina: 62, biteMs: 640, rarity: 'UNCOMMON' },
  eel:        { name: 'Violet Ribbon Eel', shape: 'eel', body: '#8b5cf6', belly: '#e9d5ff', fin: '#5b21b6', stripe: '#3b0f7a',
                kg: [1.2, 2.8],  value: [24, 40],   power: 7, stamina: 74, biteMs: 600, rarity: 'RARE' },
  koi:        { name: 'Crimson Koi',    shape: 'koi',    body: '#f43f3f', belly: '#fff1d6', fin: '#ffb02e', stripe: '#ffffff',
                kg: [2.5, 5.0],  value: [70, 120],  power: 8, stamina: 96, biteMs: 540, rarity: 'EPIC' },
  leviathan:  { name: 'Golden Leviathan', shape: 'leviathan', body: '#ffd23e', belly: '#fff6c9', fin: '#e07b1f', stripe: '#9a4a08',
                kg: [9, 16],     value: [200, 320], power: 10, stamina: 140, biteMs: 480, rarity: 'LEGENDARY' },
};

// Weighted species tables per cast zone (weights sum to 1000).
export const ZONE_TABLES = {
  shallow: [['perch', 550], ['snapper', 300], ['dart', 150]],
  mid:     [['snapper', 250], ['dart', 350], ['pike', 250], ['eel', 150]],
  deep:    [['dart', 108], ['pike', 300], ['eel', 300], ['koi', 250], ['leviathan', 42]],
};

export function rollSpecies(zoneId, rng, lureLevel = 0) {
  const table = ZONE_TABLES[zoneId].map(([id, w]) => {
    // A better lure shifts weight toward the rarer end of the table.
    const rareBoost = 1 + lureLevel * 0.18 * (SPECIES[id].power / 10);
    return [id, w * rareBoost];
  });
  const total = table.reduce((s, [, w]) => s + w, 0);
  let r = rng() * total;
  for (const [id, w] of table) { r -= w; if (r <= 0) return id; }
  return table[table.length - 1][0];
}

export function rollCatch(speciesId, rng) {
  const s = SPECIES[speciesId];
  const kg = s.kg[0] + rng() * (s.kg[1] - s.kg[0]);
  const frac = (kg - s.kg[0]) / (s.kg[1] - s.kg[0]);
  const value = Math.round(s.value[0] + frac * (s.value[1] - s.value[0]));
  return { species: speciesId, name: s.name, kg: Math.round(kg * 10) / 10, value, rarity: s.rarity };
}

export const UPGRADES = [
  { id: 'line', name: 'Braided Line', icon: 'line',
    desc: 'Line strength +35 per level.',
    costs: [40, 90, 170], max: 3 },
  { id: 'lure', name: 'Glow Lure', icon: 'lure',
    desc: 'Faster bites, rarer fish.',
    costs: [35, 80, 150], max: 3 },
  { id: 'rod', name: 'Carbon Rod', icon: 'rod',
    desc: 'Reel power +30% per level.',
    costs: [45, 100, 190], max: 3 },
];

export const DAY_SECONDS = 210;
export const DAY_TARGET = 150;
