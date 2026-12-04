// shots.js — stage a real scene of the game for a screenshot.
//
// One job: put the live game into a photogenic state with ?scene=cover|scan|
// station|end, using the same state, world and rules the player flies. No
// fake frames: every pixel is the game itself, mid-play, with the HUD and log
// on. The main loop paints twice and sets window.__shotReady when done.

import { addLog, toast } from './physics.js';

/** Place the ship at a spot and point it at a planet, with a little drift. */
function placeShip(state, x, y, angle) {
  state.ship.x = x;
  state.ship.y = y;
  state.ship.vx = Math.cos(angle) * 90;
  state.ship.vy = Math.sin(angle) * 90;
  state.ship.angle = angle;
  state.ship.thrusting = true;
}

/**
 * Stage `name` on the live `state`/`world` and return the screen to paint.
 * Unknown names leave the game alone (normal play).
 */
export function stageScene(name, state, world) {
  if (name === 'cover') {
    // Mid-flight toward the ringed giant Halcyon: ship en route, nav line on,
    // two planets already charted, log telling the story.
    const halcyon = world.planets.find((p) => p.name === 'Halcyon');
    const kestrel = world.planets.find((p) => p.name === 'Kestrel');
    const talos = world.planets.find((p) => p.name === 'Talos');
    kestrel.charted = true;
    talos.charted = true;
    state.time = 214;
    state.fuel = 68;
    state.credits = 142;
    state.artifacts = 1;
    state.navTarget = halcyon;
    placeShip(state, halcyon.x - 430, halcyon.y - 200,
      Math.atan2(halcyon.y - (halcyon.y - 200), halcyon.x - (halcyon.x - 430)));
    addLog(state, 'Kestrel charted: Rust dunes under a thin amber sky. Resource: Iron ore.');
    addLog(state, 'ANOMALY FOUND on Veyra: alien relic recovered (+1 artifact).');
    addLog(state, 'Talos charted: Glaciers crack under a pale sun. Resource: Water ice.');
    addLog(state, 'Harvested Iron ore on Kestrel (+34 cr).');
    toast(state, 'En route to Halcyon — ringed giant ahead', 60);
    state.screen = 'play';
    return 'play';
  }

  if (name === 'scan') {
    // Scan ring pulsing around Veyra, anomaly about to land.
    const veyra = world.planets.find((p) => p.name === 'Veyra');
    const kestrel = world.planets.find((p) => p.name === 'Kestrel');
    kestrel.charted = true;
    state.time = 96;
    state.fuel = 81;
    state.credits = 74;
    state.artifacts = 1;
    state.navTarget = veyra;
    placeShip(state, veyra.x - veyra.radius - 130, veyra.y + 40,
      Math.atan2(veyra.y - (veyra.y + 40), veyra.x - (veyra.x - veyra.radius - 130)));
    state.scan = { planet: veyra, progress: 0.62 };
    addLog(state, 'Kestrel charted: Rust dunes under a thin amber sky. Resource: Iron ore.');
    addLog(state, 'ANOMALY FOUND on Veyra: alien relic recovered (+1 artifact).');
    addLog(state, 'Scan pulse locked — reading the ocean world.');
    toast(state, 'ANOMALY FOUND on Veyra — +1 artifact', 60);
    state.screen = 'play';
    return 'play';
  }

  if (name === 'station') {
    // Docked at Haven Station, refuel prompt up, a full log of the run so far.
    const kestrel = world.planets.find((p) => p.name === 'Kestrel');
    const talos = world.planets.find((p) => p.name === 'Talos');
    const mire = world.planets.find((p) => p.name === 'Mire');
    kestrel.charted = true;
    kestrel.harvested = true;
    talos.charted = true;
    mire.charted = true;
    state.time = 342;
    state.fuel = 31;
    state.credits = 118;
    state.artifacts = 1;
    state.ship.x = world.station.x + 60;
    state.ship.y = world.station.y + 10;
    state.ship.vx = 0;
    state.ship.vy = 0;
    state.ship.angle = Math.PI;
    state.ship.thrusting = false;
    addLog(state, 'Kestrel charted: Rust dunes under a thin amber sky. Resource: Iron ore.');
    addLog(state, 'Harvested Iron ore on Kestrel (+34 cr).');
    addLog(state, 'Talos charted: Glaciers crack under a pale sun. Resource: Water ice.');
    addLog(state, 'Mire charted: Thick green fog over shallow black water. Resource: Bio-samples.');
    addLog(state, 'ANOMALY FOUND on Veyra: alien relic recovered (+1 artifact).');
    addLog(state, 'Docked at Haven Station — tanks at 31 fuel.');
    state.screen = 'play';
    return 'play';
  }

  if (name === 'end') {
    // All eight charted, survey filed: the SECTOR CHARTED summary.
    for (const p of world.planets) {
      p.charted = true;
      p.harvested = true;
    }
    state.time = 587;
    state.wonAt = 587;
    state.fuel = 44;
    state.credits = 386;
    state.artifacts = 3;
    state.score = 386 + 3 * 50 + Math.max(0, 900 - 587);
    state.ship.x = world.station.x + 60;
    state.ship.y = world.station.y + 10;
    state.ship.vx = 0;
    state.ship.vy = 0;
    state.ship.angle = Math.PI;
    state.ship.thrusting = false;
    addLog(state, 'Aurelia charted: Violet storms circle the poles. Resource: Aurora gas.');
    addLog(state, 'All 8 planets charted. Return to Haven Station to file the survey.');
    addLog(state, 'SECTOR CHARTED. Survey filed at Haven. Final score 849.');
    state.screen = 'won';
    return 'won';
  }

  return null;
}
