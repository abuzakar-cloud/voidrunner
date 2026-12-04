// hud.js — the interface that fits the fiction: top bar, captain's log,
// toasts, contextual prompts, and the four screens (title / pause / won /
// stranded). Drawn on the same canvas as the world, in screen space, so a
// screenshot always shows the game complete with its numbers and its log.

import { chartedCount, nearStation, nearestPlanet, SHIP, ECONOMY } from './physics.js';

const PANEL = 'rgba(5,12,28,0.78)';
const EDGE = 'rgba(127,200,232,0.35)';
const TEXT = '#dfeaff';
const DIM = '#9ab4cc';
const CYAN = '#37c8e8';
const AMBER = '#ffd27f';
const GREEN = '#7fe8a8';
const RED = '#ff7a6b';

function panel(ctx, x, y, w, h) {
  ctx.fillStyle = PANEL;
  ctx.strokeStyle = EDGE;
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, 8);
  ctx.fill();
  ctx.stroke();
}

function fmtTime(t) {
  const mm = String(Math.floor(t / 60)).padStart(2, '0');
  const ss = String(Math.floor(t % 60)).padStart(2, '0');
  return `${mm}:${ss}`;
}

/** Top bar: fuel gauge, credits, artifacts, planets charted, mission time. */
export function drawTopBar(ctx, state, world, viewW) {
  const h = 46;
  ctx.fillStyle = 'rgba(5,12,28,0.85)';
  ctx.fillRect(0, 0, viewW, h);
  ctx.strokeStyle = EDGE;
  ctx.beginPath();
  ctx.moveTo(0, h + 0.5);
  ctx.lineTo(viewW, h + 0.5);
  ctx.stroke();

  ctx.textBaseline = 'middle';
  let x = 16;

  // Fuel gauge.
  ctx.font = '600 12px system-ui, sans-serif';
  ctx.fillStyle = DIM;
  ctx.textAlign = 'left';
  ctx.fillText('FUEL', x, h / 2);
  x += 42;
  const gw = 150;
  ctx.fillStyle = 'rgba(255,255,255,0.12)';
  ctx.beginPath();
  ctx.roundRect(x, h / 2 - 8, gw, 16, 4);
  ctx.fill();
  const fuelFrac = Math.max(0, state.fuel / SHIP.fuelMax);
  ctx.fillStyle = fuelFrac > 0.5 ? GREEN : fuelFrac > 0.22 ? AMBER : RED;
  if (fuelFrac > 0) {
    ctx.beginPath();
    ctx.roundRect(x, h / 2 - 8, gw * fuelFrac, 16, 4);
    ctx.fill();
  }
  ctx.fillStyle = TEXT;
  ctx.font = '600 13px system-ui, sans-serif';
  ctx.fillText(`${Math.ceil(state.fuel)}`, x + gw + 8, h / 2);
  x += gw + 48;

  const stat = (label, value, color = TEXT) => {
    ctx.font = '600 12px system-ui, sans-serif';
    ctx.fillStyle = DIM;
    ctx.fillText(label, x, h / 2);
    const lw = ctx.measureText(label).width;
    ctx.font = '600 15px system-ui, sans-serif';
    ctx.fillStyle = color;
    ctx.fillText(String(value), x + lw + 6, h / 2);
    x += lw + ctx.measureText(String(value)).width + 34;
  };

  stat('CREDITS', `${state.credits} cr`, AMBER);
  stat('ARTIFACTS', `◈ ${state.artifacts}`, CYAN);
  stat('CHARTED', `${chartedCount(world)} / ${world.planets.length}`, GREEN);
  stat('TIME', fmtTime(state.time), TEXT);
  if (state.muted) {
    ctx.fillStyle = DIM;
    ctx.font = '12px system-ui, sans-serif';
    ctx.textAlign = 'right';
    ctx.fillText('MUTED (M)', viewW - 16, h / 2);
    ctx.textAlign = 'left';
  }
}

/** Bottom-left: the captain's log, newest entries at the bottom. */
export function drawLog(ctx, state, viewW, viewH) {
  const w = Math.min(520, viewW * 0.42);
  const entries = state.log.slice(-6);
  const rowH = 18;
  const h = 30 + entries.length * rowH;
  const x = 12;
  const y = viewH - h - 12;
  panel(ctx, x, y, w, h);
  ctx.font = '600 11px system-ui, sans-serif';
  ctx.fillStyle = CYAN;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText("CAPTAIN'S LOG", x + 12, y + 15);
  ctx.font = '12px system-ui, sans-serif';
  entries.forEach((e, i) => {
    ctx.fillStyle = DIM;
    ctx.fillText(e.t, x + 12, y + 32 + i * rowH);
    ctx.fillStyle = TEXT;
    ctx.fillText(e.text, x + 56, y + 32 + i * rowH, w - 68);
  });
}

/** Centre-top toast for discoveries and warnings. */
export function drawToast(ctx, state, viewW) {
  if (!state.toast) return;
  if (state.time > state.toast.until) {
    state.toast = null;
    return;
  }
  ctx.font = '600 15px system-ui, sans-serif';
  const tw = ctx.measureText(state.toast.text).width + 32;
  const x = (viewW - tw) / 2;
  const y = 60;
  panel(ctx, x, y, tw, 34);
  ctx.fillStyle = AMBER;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(state.toast.text, viewW / 2, y + 17);
  ctx.textAlign = 'left';
}

/** Bottom-centre contextual prompt: what E / H / R would do right now. */
export function drawPrompt(ctx, state, world, viewW, viewH) {
  if (state.screen !== 'play') return;
  let text = null;
  const p = nearestPlanet(world, state.ship);
  const d = p ? Math.hypot(p.x - state.ship.x, p.y - state.ship.y) - p.radius : Infinity;
  if (state.scan) text = `Scanning ${state.scan.planet.name}… hold steady`;
  else if (nearStation(world, state.ship)) {
    const missing = Math.ceil(SHIP.fuelMax - state.fuel);
    text = missing > 0
      ? `Docked at Haven Station — press R to refuel (${ECONOMY.refuelCreditsPer25} cr per 25 fuel)`
      : 'Docked at Haven Station — tanks full';
  } else if (p && d <= p.harvestRange && p.charted && !p.harvested) {
    text = `Press H to harvest ${p.resource} on ${p.name} (+${p.yield} cr)`;
  } else if (p && d <= p.scanRange && !p.charted) {
    text = `Press E to scan ${p.name}`;
  } else if (p && d <= p.harvestRange && p.charted && p.harvested) {
    text = `${p.name} is tapped out — find the next world`;
  } else if (state.navTarget) {
    text = `En route to ${state.navTarget.name} — WASD to thrust, click a planet to retarget`;
  } else {
    text = 'WASD / arrows to thrust · click a planet to set course · E scan · H harvest';
  }
  if (!text) return;
  ctx.font = '13px system-ui, sans-serif';
  const tw = ctx.measureText(text).width + 28;
  const x = (viewW - tw) / 2;
  // Sit just above the captain's log, never on top of it.
  const logH = 30 + Math.min(state.log.length, 6) * 18;
  const y = viewH - logH - 12 - 42;
  panel(ctx, x, y, tw, 30);
  ctx.fillStyle = TEXT;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, viewW / 2, y + 15);
  ctx.textAlign = 'left';
}

function overlay(ctx, viewW, viewH, alpha = 0.72) {
  ctx.fillStyle = `rgba(3,7,18,${alpha})`;
  ctx.fillRect(0, 0, viewW, viewH);
}

function screenTitle(ctx, text, sub, viewW, viewH, y) {
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = TEXT;
  ctx.font = '700 44px system-ui, sans-serif';
  ctx.fillText(text, viewW / 2, y);
  ctx.font = '16px system-ui, sans-serif';
  ctx.fillStyle = DIM;
  ctx.fillText(sub, viewW / 2, y + 40);
  ctx.textAlign = 'left';
}

/** Title screen: the fiction, the goal, the controls. */
export function drawTitle(ctx, viewW, viewH) {
  overlay(ctx, viewW, viewH, 0.55);
  screenTitle(ctx, 'VOIDRUNNER', 'Chart the Verge — eight worlds, one ship, a tank of fuel.', viewW, viewH, viewH * 0.3);
  const lines = [
    'You are the cartographer-pilot of the survey ship Kestrel’s Wake.',
    'Scan all 8 planets, harvest what they offer, and don’t run dry.',
    '',
    'WASD / arrows — thrust (the ship drifts: plan your burns)',
    'Click a planet — set a nav target',
    'E — scan when in range · H — harvest a charted planet · R — refuel at Haven Station',
    'P — pause · M — mute',
    '',
    'Fuel burns on thrust. Refuel costs 10 credits per 25 fuel.',
    'Chart everything and come home to file the survey.',
  ];
  ctx.font = '15px system-ui, sans-serif';
  ctx.textAlign = 'center';
  lines.forEach((line, i) => {
    ctx.fillStyle = line === '' ? TEXT : (i < 2 ? TEXT : DIM);
    ctx.fillText(line, viewW / 2, viewH * 0.42 + i * 24);
  });
  ctx.font = '600 17px system-ui, sans-serif';
  ctx.fillStyle = AMBER;
  ctx.fillText('Press ENTER or click to launch', viewW / 2, viewH * 0.42 + lines.length * 24 + 18);
  ctx.textAlign = 'left';
}

/** Pause screen. */
export function drawPaused(ctx, viewW, viewH) {
  overlay(ctx, viewW, viewH, 0.6);
  screenTitle(ctx, 'PAUSED', 'Press P to resume · M to mute', viewW, viewH, viewH * 0.45);
}

/** Win screen: SECTOR CHARTED with the final numbers. */
export function drawWon(ctx, state, world, viewW, viewH) {
  overlay(ctx, viewW, viewH, 0.78);
  screenTitle(ctx, 'SECTOR CHARTED', 'Every world mapped. The survey is filed at Haven Station.', viewW, viewH, viewH * 0.26);
  const timeBonus = Math.max(0, 900 - Math.floor(state.wonAt));
  const rows = [
    ['Planets charted', `${chartedCount(world)} / ${world.planets.length}`],
    ['Credits earned', `${state.credits} cr`],
    ['Artifacts recovered', `${state.artifacts} × 50`],
    ['Time bonus', `+${timeBonus}  (${fmtTime(state.wonAt)})`],
    ['FINAL SCORE', `${state.score}`],
  ];
  ctx.textAlign = 'center';
  rows.forEach(([label, value], i) => {
    const y = viewH * 0.4 + i * 34;
    const last = i === rows.length - 1;
    ctx.font = last ? '700 22px system-ui, sans-serif' : '15px system-ui, sans-serif';
    ctx.fillStyle = last ? AMBER : DIM;
    ctx.fillText(label, viewW / 2 - 110, y);
    ctx.fillStyle = last ? AMBER : TEXT;
    ctx.fillText(value, viewW / 2 + 110, y);
  });
  ctx.font = '600 16px system-ui, sans-serif';
  ctx.fillStyle = DIM;
  ctx.fillText('Press ENTER to fly the Verge again', viewW / 2, viewH * 0.4 + rows.length * 34 + 24);
  ctx.textAlign = 'left';
}

/** Stranded screen: out of fuel, far from home. */
export function drawStranded(ctx, state, world, viewW, viewH) {
  overlay(ctx, viewW, viewH, 0.78);
  screenTitle(ctx, 'STRANDED', state.strandedReason, viewW, viewH, viewH * 0.3);
  ctx.font = '15px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillStyle = DIM;
  ctx.fillText(
    `Charted ${chartedCount(world)} of ${world.planets.length} planets · ${state.credits} credits banked · score ${state.credits + state.artifacts * ECONOMY.artifactValue}`,
    viewW / 2, viewH * 0.42,
  );
  ctx.font = '600 16px system-ui, sans-serif';
  ctx.fillStyle = AMBER;
  ctx.fillText('Press ENTER to try again — spend fuel like it matters', viewW / 2, viewH * 0.48);
  ctx.textAlign = 'left';
}
