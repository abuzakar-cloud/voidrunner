// physics.js — how the ship moves and what the sector costs.
//
// One job: the rules of motion and the economy. Thrust burns fuel and builds
// velocity; there is no brake, only drift and a little drag, so a route is a
// decision. Scanning, harvesting and refuelling are pure state changes here —
// the renderer paints them, the log records them.

export const SHIP = {
  accel: 340,        // world units per second^2 while thrusting
  drag: 0.12,        // gentle drag per second, so drift decays slowly
  maxSpeed: 320,
  fuelMax: 100,
  burnPerSecond: 5.0, // fuel burned per second of thrust
  startFuel: 100,
  startCredits: 40,
};

export const ECONOMY = {
  refuelCreditsPer25: 10, // 10 credits buys 25 fuel at Haven Station
  surveyBonus: 10,        // credits paid for charting a new planet
  artifactValue: 50,      // score value of one artifact
};

/** Fresh run state. The ship starts docked at Haven Station. */
export function createState(world) {
  return {
    screen: 'title', // title | play | paused | won | stranded
    time: 0,
    ship: {
      x: world.station.x + world.station.radius + 70,
      y: world.station.y,
      vx: 0,
      vy: 0,
      angle: 0,
      thrusting: false,
    },
    fuel: SHIP.startFuel,
    credits: SHIP.startCredits,
    artifacts: 0,
    score: 0,
    navTarget: null, // planet object or null
    scan: null,      // { planet, progress } while a scan runs
    toast: null,     // { text, until } transient centre-top message
    log: [],
    muted: false,
    wonAt: 0,
    strandedReason: '',
    emergencyUsed: false,
  };
}

/** Append a timestamped line to the captain's log (newest last, capped). */
export function addLog(state, text) {
  const mm = String(Math.floor(state.time / 60)).padStart(2, '0');
  const ss = String(Math.floor(state.time % 60)).padStart(2, '0');
  state.log.push({ t: `${mm}:${ss}`, text });
  if (state.log.length > 40) state.log.shift();
}

/** Show a short toast for `seconds` (default 3). */
export function toast(state, text, seconds = 3) {
  state.toast = { text, until: state.time + seconds };
}

/** How many planets are charted so far. */
export function chartedCount(world) {
  return world.planets.filter((p) => p.charted).length;
}

/** Nearest planet by surface distance, whatever the range. Callers check their own range. */
export function nearestPlanet(world, ship) {
  let best = null;
  let bestD = Infinity;
  for (const p of world.planets) {
    const d = Math.hypot(p.x - ship.x, p.y - ship.y) - p.radius;
    if (d < bestD) {
      best = p;
      bestD = d;
    }
  }
  return best;
}

/** Is the ship close enough to dock at Haven Station? */
export function nearStation(world, ship) {
  return (
    Math.hypot(world.station.x - ship.x, world.station.y - ship.y) <
    world.station.dockRange
  );
}

/**
 * One fixed step of the ship. `keys` is the held-key set from input.js.
 * Returns an event string the main loop turns into sound/log: 'scan-done',
 * 'harvest', 'refuel', 'win', 'stranded', or null.
 */
export function stepShip(state, world, keys, dt) {
  const ship = state.ship;
  let ax = 0;
  let ay = 0;
  if (keys.has('up')) ay -= 1;
  if (keys.has('down')) ay += 1;
  if (keys.has('left')) ax -= 1;
  if (keys.has('right')) ax += 1;

  const thrusting = (ax !== 0 || ay !== 0) && state.fuel > 0;
  ship.thrusting = thrusting;
  if (thrusting) {
    const len = Math.hypot(ax, ay);
    ship.vx += (ax / len) * SHIP.accel * dt;
    ship.vy += (ay / len) * SHIP.accel * dt;
    ship.angle = Math.atan2(ship.vy, ship.vx);
    state.fuel = Math.max(0, state.fuel - SHIP.burnPerSecond * dt);
  }

  // Drag + speed cap, then integrate. No instant stop: the ship drifts.
  const dragF = Math.max(0, 1 - SHIP.drag * dt);
  ship.vx *= dragF;
  ship.vy *= dragF;
  const speed = Math.hypot(ship.vx, ship.vy);
  if (speed > SHIP.maxSpeed) {
    ship.vx = (ship.vx / speed) * SHIP.maxSpeed;
    ship.vy = (ship.vy / speed) * SHIP.maxSpeed;
  }
  ship.x += ship.vx * dt;
  ship.y += ship.vy * dt;

  // Soft bounce at the sector edge: the Verge has a boundary, not a void.
  const margin = 30;
  if (ship.x < margin) { ship.x = margin; ship.vx = Math.abs(ship.vx) * 0.6; }
  if (ship.x > world.width - margin) { ship.x = world.width - margin; ship.vx = -Math.abs(ship.vx) * 0.6; }
  if (ship.y < margin) { ship.y = margin; ship.vy = Math.abs(ship.vy) * 0.6; }
  if (ship.y > world.height - margin) { ship.y = world.height - margin; ship.vy = -Math.abs(ship.vy) * 0.6; }

  // A scan in progress keeps pulsing until it completes or the ship leaves range.
  if (state.scan) {
    const p = state.scan.planet;
    const d = Math.hypot(p.x - ship.x, p.y - ship.y) - p.radius;
    if (d > p.scanRange) {
      state.scan = null;
      toast(state, 'Scan interrupted — out of range', 2.5);
    } else {
      state.scan.progress += dt / 1.4;
      if (state.scan.progress >= 1) {
        state.scan = null;
        return finishScan(state, world, p);
      }
    }
  }

  // Stranded: out of fuel, drifting, nowhere near home.
  if (state.fuel <= 0 && !nearStation(world, ship)) {
    state.screen = 'stranded';
    state.strandedReason = 'Fuel exhausted in open space. The Verge keeps its secrets.';
    addLog(state, 'MAYDAY — fuel exhausted, adrift in the Verge.');
    return 'stranded';
  }

  // Emergency reserve: fuel hits zero right at the dock, Haven throws a lifeline once.
  if (state.fuel <= 0 && nearStation(world, ship) && !state.emergencyUsed) {
    state.emergencyUsed = true;
    state.fuel = 25;
    addLog(state, 'Emergency reserve tapped at Haven — 25 fuel, no charge. Once only.');
    toast(state, 'Emergency reserve: +25 fuel', 3);
  }

  return null;
}

/** Begin a scan of the nearest in-range, uncharted planet. */
export function tryScan(state, world) {
  if (state.scan) return null;
  const p = nearestPlanet(world, state.ship);
  if (!p) return 'no-target';
  const d = Math.hypot(p.x - state.ship.x, p.y - state.ship.y) - p.radius;
  if (d > p.scanRange) return 'no-target';
  if (p.charted) {
    toast(state, `${p.name} already charted — nothing new to scan`, 2.5);
    return 'already';
  }
  state.scan = { planet: p, progress: 0 };
  return 'scanning';
}

/** A scan just completed: chart the planet, pay the survey bonus, log it. */
function finishScan(state, world, p) {
  p.charted = true;
  state.credits += ECONOMY.surveyBonus;
  let found = '';
  if (p.anomaly) {
    state.artifacts += 1;
    found = ' — ANOMALY FOUND';
    addLog(state, `ANOMALY FOUND on ${p.name}: alien relic recovered (+1 artifact).`);
    toast(state, `ANOMALY FOUND on ${p.name} — +1 artifact`, 4);
  } else {
    addLog(state, `${p.name} charted: ${p.blurb} Resource: ${p.resource}.`);
    toast(state, `${p.name} charted (+${ECONOMY.surveyBonus} cr survey bonus)`, 3);
  }
  if (chartedCount(world) === world.planets.length) {
    addLog(state, 'All 8 planets charted. Return to Haven Station to file the survey.');
    toast(state, 'All planets charted — return to Haven Station!', 4);
  }
  return found ? 'scan-anomaly' : 'scan-done';
}

/** Harvest a charted planet's resource, once per planet. */
export function tryHarvest(state, world) {
  const p = nearestPlanet(world, state.ship);
  if (!p) return 'no-target';
  const d = Math.hypot(p.x - state.ship.x, p.y - state.ship.y) - p.radius;
  if (d > p.harvestRange) {
    toast(state, 'Too far to harvest — close in on a charted planet', 2.5);
    return 'too-far';
  }
  if (!p.charted) {
    toast(state, `${p.name} is uncharted — scan it first (E)`, 2.5);
    return 'uncharted';
  }
  if (p.harvested) {
    toast(state, `${p.name} is tapped out`, 2);
    return 'tapped';
  }
  p.harvested = true;
  state.credits += p.yield;
  addLog(state, `Harvested ${p.resource} on ${p.name} (+${p.yield} cr).`);
  toast(state, `Harvested ${p.resource} — +${p.yield} credits`, 3);
  return 'harvest';
}

/** File the survey: all planets charted and the ship is home. Sets the win screen. */
export function tryWin(state, world) {
  if (chartedCount(world) !== world.planets.length) return null;
  if (!nearStation(world, state.ship)) return null;
  state.screen = 'won';
  state.wonAt = state.time;
  const timeBonus = Math.max(0, 900 - Math.floor(state.time));
  state.score = state.credits + state.artifacts * ECONOMY.artifactValue + timeBonus;
  addLog(state, `SECTOR CHARTED. Survey filed at Haven. Final score ${state.score}.`);
  return 'win';
}

/** Buy fuel at Haven Station: 25 fuel per 10 credits, as much as credits allow. */
export function tryRefuel(state, world) {
  if (!nearStation(world, state.ship)) return 'too-far';
  // Docked with a full chart: the survey files itself, fuel or no fuel.
  const win = tryWin(state, world);
  if (win) return win;
  const missing = SHIP.fuelMax - state.fuel;
  if (missing < 1) {
    toast(state, 'Tanks already full', 2);
    return 'full';
  }
  const units = Math.floor(missing / 25);
  const affordable = Math.floor(state.credits / ECONOMY.refuelCreditsPer25);
  const buy = Math.min(units, affordable);
  if (buy <= 0) {
    toast(state, 'Not enough credits to refuel — harvest a planet first', 3);
    return 'broke';
  }
  const fuelBought = buy * 25;
  state.credits -= buy * ECONOMY.refuelCreditsPer25;
  state.fuel = Math.min(SHIP.fuelMax, state.fuel + fuelBought);
  addLog(state, `Refuelled at Haven: +${fuelBought} fuel for ${buy * ECONOMY.refuelCreditsPer25} cr.`);
  toast(state, `Refuelled +${fuelBought} fuel (−${buy * ECONOMY.refuelCreditsPer25} cr)`, 3);
  return 'refuel';
}
