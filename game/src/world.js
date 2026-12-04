// world.js — the Verge sector: seeded map generation, planets, station, stars.
//
// One job: describe WHERE things are. No drawing, no input, no rules here.
// A fixed seed (1337) makes the sector identical every visit, so the map in a
// screenshot is the map a player flies. Jitter from the seeded RNG keeps the
// layout organic without ever moving a planet between sessions.

/** Mulberry32: a tiny deterministic PRNG, seeded so the sector never shifts. */
export function createRandom(seed) {
  let a = seed >>> 0;
  return function next() {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** The sector is bigger than one screen; the camera follows the ship. */
export const WORLD_WIDTH = 3400;
export const WORLD_HEIGHT = 2400;

/** Home base. Docking here refuels the ship and ends a fully charted run. */
export const STATION = {
  name: 'Haven Station',
  x: 420,
  y: 1200,
  radius: 46,
  dockRange: 130,
};

/**
 * The eight worlds of the Verge. Each carries its own palette, surface style,
 * resource and yield, so every planet reads as a different place in one frame.
 * anomaly: true marks the three worlds hiding an artifact worth finding.
 */
const PLANET_DEFS = [
  {
    name: 'Kestrel', kind: 'desert', radius: 74,
    base: [1680, 480], resource: 'Iron ore', yield: 34,
    colors: ['#c96f3a', '#8a4a22', '#e8a56b'], feature: 'craters', anomaly: false,
    blurb: 'Rust dunes under a thin amber sky.',
  },
  {
    name: 'Veyra', kind: 'ocean', radius: 66,
    base: [2560, 620], resource: 'Algae cultures', yield: 28,
    colors: ['#2e7fa8', '#174e6e', '#7fd4e8'], feature: 'clouds', anomaly: true,
    blurb: 'A world-ocean. Something glints below the waves.',
  },
  {
    name: 'Cinder', kind: 'volcanic', radius: 58,
    base: [2900, 1420], resource: 'Obsidian glass', yield: 38,
    colors: ['#5a2a22', '#2b1210', '#ff7a3c'], feature: 'craters', anomaly: false,
    blurb: 'Fresh lava flows scar the dark basalt.',
  },
  {
    name: 'Halcyon', kind: 'gas', radius: 104,
    base: [2150, 1750], resource: 'Helium-3', yield: 44,
    colors: ['#d8b06a', '#9a7a3e', '#f2ddab'], feature: 'bands', ring: true, anomaly: true,
    blurb: 'A ringed giant, humming with trapped gas.',
  },
  {
    name: 'Mire', kind: 'swamp', radius: 52,
    base: [1150, 1900], resource: 'Bio-samples', yield: 26,
    colors: ['#4a7a3d', '#2c4f24', '#9ac86a'], feature: 'clouds', anomaly: false,
    blurb: 'Thick green fog over shallow black water.',
  },
  {
    name: 'Talos', kind: 'ice', radius: 62,
    base: [900, 620], resource: 'Water ice', yield: 24,
    colors: ['#bcd9e8', '#7fa8c4', '#eef7ff'], feature: 'craters', anomaly: false,
    blurb: 'Glaciers crack under a pale sun.',
  },
  {
    name: 'Nadir', kind: 'rock', radius: 48,
    base: [1600, 1150], resource: 'Rare metals', yield: 40,
    colors: ['#6a6a72', '#3d3d44', '#a8a8b5'], feature: 'craters', anomaly: true,
    blurb: 'A dead rock with a very live signal.',
  },
  {
    name: 'Aurelia', kind: 'cloud', radius: 70,
    base: [3050, 900], resource: 'Aurora gas', yield: 32,
    colors: ['#c98ad8', '#7a4a8a', '#f0c8f5'], feature: 'bands', ring: true, anomaly: false,
    blurb: 'Violet storms circle the poles.',
  },
];

/**
 * Build the sector: planets with a little seeded jitter, two parallax star
 * layers, and soft nebula blobs for depth. Returns plain data; rendering
 * lives in render.js and rules in physics.js.
 */
export function createWorld(seed = 1337) {
  const rand = createRandom(seed);
  const planets = PLANET_DEFS.map((def) => {
    const jx = (rand() - 0.5) * 90;
    const jy = (rand() - 0.5) * 90;
    // Pre-roll each planet's surface marks so craters never jump between frames.
    const marks = [];
    const markCount = def.feature === 'craters' ? 9 : 0;
    for (let i = 0; i < markCount; i++) {
      const a = rand() * Math.PI * 2;
      const d = rand() * def.radius * 0.62;
      marks.push({
        x: Math.cos(a) * d,
        y: Math.sin(a) * d,
        r: 3 + rand() * def.radius * 0.16,
      });
    }
    return {
      ...def,
      x: def.base[0] + jx,
      y: def.base[1] + jy,
      marks,
      charted: false,
      harvested: false,
      scanRange: def.radius + 110,
      harvestRange: def.radius + 46,
    };
  });

  const stars = [];
  for (let i = 0; i < 340; i++) {
    stars.push({
      x: rand() * WORLD_WIDTH,
      y: rand() * WORLD_HEIGHT,
      r: 0.6 + rand() * 1.5,
      twinkle: rand() * Math.PI * 2,
      layer: rand() < 0.5 ? 0 : 1,
    });
  }

  const nebulae = [];
  const nebulaColors = ['#123a5e', '#3d1a4a', '#143d33', '#4a2a12'];
  for (let i = 0; i < 7; i++) {
    nebulae.push({
      x: rand() * WORLD_WIDTH,
      y: rand() * WORLD_HEIGHT,
      r: 260 + rand() * 320,
      color: nebulaColors[i % nebulaColors.length],
    });
  }

  return { planets, stars, nebulae, station: { ...STATION } };
}

/** Distance between two points in world space. */
export function dist(ax, ay, bx, by) {
  return Math.hypot(bx - ax, by - ay);
}
