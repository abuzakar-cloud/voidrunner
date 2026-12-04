// main.js — boot and the one loop: input every frame, the world advancing in
// fixed 1/60 s steps, the renderer painting what is there.
//
// The game moves between five screens: title, play, paused, won, stranded.
// ?scene=cover|scan|station|end stages a real mid-play scene for a screenshot
// instead of running the loop, paints it twice and sets window.__shotReady.
// ?seed=N fixes the sector layout (default 1337).

import { createWorld, WORLD_WIDTH, WORLD_HEIGHT } from './world.js';
import {
  createState, stepShip, tryScan, tryHarvest, tryRefuel, tryWin, addLog, toast,
  nearStation, chartedCount, SHIP,
} from './physics.js';
import { createRenderer, createCamera } from './render.js';
import {
  drawTopBar, drawLog, drawToast, drawPrompt,
  drawTitle, drawPaused, drawWon, drawStranded,
} from './hud.js';
import { createInput } from './input.js';
import { createAudio } from './audio.js';
import { stageScene } from './shots.js';

const STEP = 1 / 60;
const MAX_FRAME = 0.25;

const params = new URLSearchParams(window.location.search);
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : 1337;
const scene = params.get('scene');

const canvas = document.getElementById('game');
const world = createWorld(seed);
world.width = WORLD_WIDTH;
world.height = WORLD_HEIGHT;
const state = createState(world);
const renderer = createRenderer(canvas);
const audio = createAudio();
const particles = [];

/** Camera follows the ship; created once the first view size is known. */
let camera = null;
function ensureCamera() {
  const { w, h } = renderer.viewSize();
  if (!camera) camera = createCamera(w, h, WORLD_WIDTH, WORLD_HEIGHT);
  camera.follow(state.ship.x, state.ship.y);
}

/** Spawn a few exhaust puffs behind the ship while it thrusts. */
function spawnExhaust() {
  const ship = state.ship;
  const back = ship.angle + Math.PI;
  for (let i = 0; i < 2; i++) {
    particles.push({
      x: ship.x + Math.cos(back) * 12 + (Math.random() - 0.5) * 6,
      y: ship.y + Math.sin(back) * 12 + (Math.random() - 0.5) * 6,
      vx: Math.cos(back) * 40 + (Math.random() - 0.5) * 20,
      vy: Math.sin(back) * 40 + (Math.random() - 0.5) * 20,
      life: 0.5,
      max: 0.5,
      r: 2 + Math.random() * 2,
      color: Math.random() < 0.5 ? '#ffd27f' : '#ff7a3c',
    });
  }
}

function updateParticles(dt) {
  for (let i = particles.length - 1; i >= 0; i--) {
    const p = particles[i];
    p.life -= dt;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    if (p.life <= 0) particles.splice(i, 1);
  }
}

/** Route a physics event to sound (and, where it matters, the log). */
function handleEvent(ev) {
  if (!ev) return;
  if (ev === 'scan-done') audio.charted();
  else if (ev === 'scan-anomaly') audio.anomaly();
  else if (ev === 'harvest') audio.harvest();
  else if (ev === 'refuel') audio.refuel();
  else if (ev === 'win') audio.win();
  else if (ev === 'stranded') audio.stranded();
}

/** Restart the run from scratch, keeping the same sector. */
function restart() {
  const fresh = createState(world);
  Object.assign(state, fresh);
  state.screen = 'play';
  state.log = [];
  addLog(state, 'Launched from Haven Station. The Verge is uncharted — go map it.');
  toast(state, 'Launched — chart all 8 planets, then come home', 4);
}

const input = createInput(canvas, {
  onScan() {
    if (state.screen !== 'play') return;
    const r = tryScan(state, world);
    if (r === 'scanning') audio.scanPing();
    else if (r === 'no-target') toast(state, 'No planet in scan range — close in first', 2.5);
  },
  onHarvest() {
    if (state.screen !== 'play') return;
    tryHarvest(state, world);
  },
  onRefuel() {
    if (state.screen !== 'play') return;
    tryRefuel(state, world);
  },
  onPause() {
    if (state.screen === 'play') {
      state.screen = 'paused';
      audio.setThrust(false);
    } else if (state.screen === 'paused') {
      state.screen = 'play';
    }
  },
  onMute() {
    state.muted = audio.toggleMute();
  },
  onStart() {
    if (state.screen === 'title') {
      audio.click();
      restart();
    } else if (state.screen === 'won' || state.screen === 'stranded') {
      audio.click();
      restart();
    }
  },
  onNavClick(sx, sy) {
    if (state.screen === 'title') {
      audio.click();
      restart();
      return;
    }
    if (state.screen !== 'play') return;
    // Screen point -> world point, then pick the planet under the click.
    const wx = sx + camera.x;
    const wy = sy + camera.y;
    let best = null;
    let bestD = Infinity;
    for (const p of world.planets) {
      const d = Math.hypot(p.x - wx, p.y - wy);
      if (d < p.radius + 24 && d < bestD) {
        best = p;
        bestD = d;
      }
    }
    if (best) {
      state.navTarget = best;
      audio.click();
      toast(state, `Course set: ${best.name} — ${best.charted ? best.resource : 'uncharted'}`, 2.5);
    } else {
      state.navTarget = null;
    }
  },
});

/** One fixed step while playing: time, ship, particles, win-by-docking check. */
function step(dt) {
  if (state.screen !== 'play') return;
  state.time += dt;
  const ev = stepShip(state, world, input.held(), dt);
  handleEvent(ev);
  audio.setThrust(state.ship.thrusting && state.screen === 'play');
  if (state.ship.thrusting) spawnExhaust();
  updateParticles(dt);

  // Win also lands by docking with a full chart, even without pressing R:
  // the survey files itself the moment the ship is home and done.
  if (state.screen === 'play' && state.fuel > 0) {
    const w = tryWin(state, world);
    handleEvent(w);
  }
}

function draw() {
  ensureCamera();
  const { w, h } = renderer.viewSize();
  const ctx = canvas.getContext('2d');
  renderer.drawWorld(state, world, camera, state.time, particles);
  if (state.screen === 'title') {
    drawTitle(ctx, w, h);
    return;
  }
  drawTopBar(ctx, state, world, w);
  drawLog(ctx, state, w, h);
  drawToast(ctx, state, w);
  drawPrompt(ctx, state, world, w, h);
  if (state.screen === 'paused') drawPaused(ctx, w, h);
  else if (state.screen === 'won') drawWon(ctx, state, world, w, h);
  else if (state.screen === 'stranded') drawStranded(ctx, state, world, w, h);
}

/** The loop: catch up in fixed steps, drop stalls, paint once a frame. */
let last = performance.now();
function frame(now) {
  const elapsed = Math.min((now - last) / 1000, MAX_FRAME);
  last = now;
  let remaining = elapsed;
  while (remaining > 0) {
    const dt = Math.min(remaining, STEP);
    step(dt);
    remaining -= dt;
  }
  draw();
  requestAnimationFrame(frame);
}

// Screenshot staging: paint the staged scene twice, then signal readiness.
if (scene) {
  stageScene(scene, state, world);
  ensureCamera();
  camera.follow(state.ship.x, state.ship.y);
  draw();
  requestAnimationFrame(() => {
    draw();
    window.__shotReady = true;
  });
} else {
  addLog(state, 'Welcome aboard, cartographer. Haven Station is home — the Verge awaits.');
  requestAnimationFrame(frame);
}
