// render.js — everything the eye sees, drawn on one canvas.
//
// One job: paint. Parallax starfield and nebulae, planets with their own
// surface styles (craters, cloud swirls, gas bands, rings), the station, the
// ship with its thruster flame, the dashed nav line, the expanding scan ring,
// and drifting exhaust particles. All procedural — no images anywhere.
// The HUD and the screens (title / pause / win / stranded) are hud.js.

/** Camera: follows the ship, clamped so it never shows outside the sector. */
export function createCamera(viewW, viewH, worldW, worldH) {
  return {
    x: 0,
    y: 0,
    viewW,
    viewH,
    follow(shipX, shipY) {
      this.x = Math.max(0, Math.min(worldW - viewW, shipX - viewW / 2));
      this.y = Math.max(0, Math.min(worldH - viewH, shipY - viewH / 2));
    },
  };
}

export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d');

  function resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.floor(canvas.clientWidth * dpr);
    canvas.height = Math.floor(canvas.clientHeight * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }
  resize();
  window.addEventListener('resize', resize);

  /** View size in CSS pixels (what the camera and HUD lay out against). */
  function viewSize() {
    return { w: canvas.clientWidth, h: canvas.clientHeight };
  }

  function drawNebulae(world, cam) {
    for (const n of world.nebulae) {
      const sx = n.x - cam.x;
      const sy = n.y - cam.y;
      if (sx < -n.r || sx > cam.viewW + n.r || sy < -n.r || sy > cam.viewH + n.r) continue;
      const g = ctx.createRadialGradient(sx, sy, 0, sx, sy, n.r);
      g.addColorStop(0, n.color + '55');
      g.addColorStop(1, n.color + '00');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(sx, sy, n.r, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function drawStars(world, cam, time) {
    // Far layer: a small tile of stars that scrolls at 0.35x the camera and
    // repeats, so the backdrop is never empty. Near layer: world-space stars.
    const TILE_W = 1500;
    const TILE_H = 1000;
    for (const s of world.stars) {
      let sx;
      let sy;
      if (s.layer === 0) {
        sx = (((s.x - cam.x * 0.35) % TILE_W) + TILE_W) % TILE_W;
        sy = (((s.y - cam.y * 0.35) % TILE_H) + TILE_H) % TILE_H;
      } else {
        sx = s.x - cam.x;
        sy = s.y - cam.y;
      }
      if (sx < -4 || sx > cam.viewW + 4 || sy < -4 || sy > cam.viewH + 4) continue;
      const tw = 0.55 + 0.45 * Math.sin(time * 1.6 + s.twinkle);
      ctx.globalAlpha = tw * (s.layer === 0 ? 0.45 : 0.95);
      ctx.fillStyle = '#dfeaff';
      ctx.beginPath();
      ctx.arc(sx, sy, s.r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  function drawPlanet(p, cam, time) {
    const sx = p.x - cam.x;
    const sy = p.y - cam.y;
    if (sx < -p.radius - 160 || sx > cam.viewW + p.radius + 160 ||
        sy < -p.radius - 160 || sy > cam.viewH + p.radius + 160) return;

    // Atmosphere glow.
    const glow = ctx.createRadialGradient(sx, sy, p.radius * 0.7, sx, sy, p.radius * 1.5);
    glow.addColorStop(0, p.colors[2] + '33');
    glow.addColorStop(1, p.colors[2] + '00');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(sx, sy, p.radius * 1.5, 0, Math.PI * 2);
    ctx.fill();

    // Rings first (behind the body on the far side, front arc over it after).
    if (p.ring) drawRing(sx, sy, p.radius, false);

    // Body: lit from the top-left.
    const body = ctx.createRadialGradient(
      sx - p.radius * 0.35, sy - p.radius * 0.35, p.radius * 0.1,
      sx, sy, p.radius,
    );
    body.addColorStop(0, p.colors[2]);
    body.addColorStop(0.55, p.colors[0]);
    body.addColorStop(1, p.colors[1]);
    ctx.fillStyle = body;
    ctx.beginPath();
    ctx.arc(sx, sy, p.radius, 0, Math.PI * 2);
    ctx.fill();

    // Surface style per planet kind.
    if (p.feature === 'craters') {
      ctx.fillStyle = 'rgba(0,0,0,0.22)';
      for (const m of p.marks) {
        ctx.beginPath();
        ctx.arc(sx + m.x, sy + m.y, m.r, 0, Math.PI * 2);
        ctx.fill();
      }
    } else if (p.feature === 'clouds') {
      ctx.strokeStyle = 'rgba(255,255,255,0.28)';
      ctx.lineWidth = 5;
      ctx.lineCap = 'round';
      for (let i = 0; i < 3; i++) {
        const yy = sy - p.radius * 0.5 + i * p.radius * 0.5;
        ctx.beginPath();
        ctx.moveTo(sx - p.radius * 0.7, yy);
        ctx.bezierCurveTo(
          sx - p.radius * 0.2, yy - 8, sx + p.radius * 0.2, yy + 8,
          sx + p.radius * 0.7, yy,
        );
        ctx.stroke();
      }
    } else if (p.feature === 'bands') {
      ctx.save();
      ctx.beginPath();
      ctx.arc(sx, sy, p.radius, 0, Math.PI * 2);
      ctx.clip();
      for (let i = 0; i < 5; i++) {
        ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.14)' : 'rgba(0,0,0,0.14)';
        ctx.fillRect(sx - p.radius, sy - p.radius + i * (p.radius * 0.42), p.radius * 2, p.radius * 0.2);
      }
      ctx.restore();
    }

    if (p.ring) drawRing(sx, sy, p.radius, true);

    // Scan range hint: a faint dotted circle while the ship is near.
    // (The main loop passes the ship in via drawWorld; handled there.)

    // Name label + status under the planet.
    ctx.font = '600 13px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillStyle = 'rgba(223,234,255,0.92)';
    ctx.fillText(p.name.toUpperCase(), sx, sy + p.radius + 20);
    ctx.font = '11px system-ui, sans-serif';
    ctx.fillStyle = p.charted ? '#7fe8a8' : '#ffd27f';
    ctx.fillText(
      p.charted ? (p.harvested ? 'CHARTED · HARVESTED' : 'CHARTED · ' + p.resource.toUpperCase())
        : 'UNCHARTED',
      sx, sy + p.radius + 36,
    );

    // Charted tick: a small cyan diamond above the planet.
    if (p.charted) {
      ctx.fillStyle = '#7fe8a8';
      ctx.beginPath();
      ctx.moveTo(sx, sy - p.radius - 14);
      ctx.lineTo(sx + 6, sy - p.radius - 8);
      ctx.lineTo(sx, sy - p.radius - 2);
      ctx.lineTo(sx - 6, sy - p.radius - 8);
      ctx.closePath();
      ctx.fill();
    }
  }

  function drawRing(sx, sy, radius, front) {
    ctx.save();
    ctx.translate(sx, sy);
    ctx.rotate(-0.42);
    ctx.strokeStyle = front ? 'rgba(240,220,170,0.75)' : 'rgba(240,220,170,0.4)';
    ctx.lineWidth = front ? 7 : 5;
    ctx.beginPath();
    if (front) ctx.ellipse(0, 0, radius * 1.7, radius * 0.42, 0, 0, Math.PI);
    else ctx.ellipse(0, 0, radius * 1.7, radius * 0.42, 0, Math.PI, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  function drawStation(station, cam, time) {
    const sx = station.x - cam.x;
    const sy = station.y - cam.y;
    // Dock range ring.
    ctx.strokeStyle = 'rgba(127,232,168,0.25)';
    ctx.setLineDash([6, 8]);
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(sx, sy, station.dockRange, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);

    // Rotating habitat ring.
    ctx.save();
    ctx.translate(sx, sy);
    ctx.rotate(time * 0.25);
    ctx.strokeStyle = '#8fb8d8';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.arc(0, 0, 34, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = '#c8d8e8';
    for (let i = 0; i < 4; i++) {
      const a = (i * Math.PI) / 2;
      ctx.beginPath();
      ctx.arc(Math.cos(a) * 34, Math.sin(a) * 34, 6, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
    // Core + beacon.
    ctx.fillStyle = '#ffd27f';
    ctx.beginPath();
    ctx.arc(sx, sy, 12, 0, Math.PI * 2);
    ctx.fill();
    const pulse = 0.5 + 0.5 * Math.sin(time * 3);
    ctx.fillStyle = `rgba(255,210,127,${0.25 + pulse * 0.4})`;
    ctx.beginPath();
    ctx.arc(sx, sy, 18 + pulse * 6, 0, Math.PI * 2);
    ctx.fill();

    ctx.font = '600 13px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillStyle = 'rgba(223,234,255,0.92)';
    ctx.fillText('HAVEN STATION', sx, sy + station.radius + 20);
    ctx.font = '11px system-ui, sans-serif';
    ctx.fillStyle = '#7fe8a8';
    ctx.fillText('HOME · REFUEL · DOCK', sx, sy + station.radius + 36);
  }

  function drawShip(ship, cam, particles) {
    const sx = ship.x - cam.x;
    const sy = ship.y - cam.y;
    ctx.save();
    ctx.translate(sx, sy);
    ctx.rotate(ship.angle);
    // Thruster flame, flickering while burning.
    if (ship.thrusting) {
      const flick = 14 + Math.random() * 10;
      const flame = ctx.createLinearGradient(-10, 0, -10 - flick, 0);
      flame.addColorStop(0, 'rgba(255,210,127,0.95)');
      flame.addColorStop(1, 'rgba(255,122,60,0)');
      ctx.fillStyle = flame;
      ctx.beginPath();
      ctx.moveTo(-10, -5);
      ctx.lineTo(-10 - flick, 0);
      ctx.lineTo(-10, 5);
      ctx.closePath();
      ctx.fill();
    }
    // Hull: a small dart with a cyan canopy.
    ctx.fillStyle = '#e8f0ff';
    ctx.beginPath();
    ctx.moveTo(16, 0);
    ctx.lineTo(-10, -9);
    ctx.lineTo(-5, 0);
    ctx.lineTo(-10, 9);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#37c8e8';
    ctx.beginPath();
    ctx.arc(4, 0, 3.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // Exhaust particles trail behind.
    for (const pt of particles) {
      const px = pt.x - cam.x;
      const py = pt.y - cam.y;
      ctx.globalAlpha = Math.max(0, pt.life / pt.max);
      ctx.fillStyle = pt.color;
      ctx.beginPath();
      ctx.arc(px, py, pt.r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  function drawNavLine(state, world, cam) {
    const target = state.navTarget;
    if (!target) return;
    const sx = state.ship.x - cam.x;
    const sy = state.ship.y - cam.y;
    const tx = target.x - cam.x;
    const ty = target.y - cam.y;
    ctx.strokeStyle = 'rgba(55,200,232,0.65)';
    ctx.setLineDash([8, 8]);
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(sx, sy);
    ctx.lineTo(tx, ty);
    ctx.stroke();
    ctx.setLineDash([]);
    // Distance readout at the midpoint.
    const d = Math.hypot(target.x - state.ship.x, target.y - state.ship.y);
    ctx.font = '12px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillStyle = 'rgba(127,232,232,0.9)';
    ctx.fillText(`${target.name} · ${Math.round(d)}u`, (sx + tx) / 2, (sy + ty) / 2 - 10);
  }

  function drawScanRing(state, cam) {
    if (!state.scan) return;
    const p = state.scan.planet;
    const sx = p.x - cam.x;
    const sy = p.y - cam.y;
    const prog = state.scan.progress;
    const r = p.radius + 12 + prog * 110;
    ctx.strokeStyle = `rgba(127,232,168,${0.9 - prog * 0.5})`;
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(sx, sy, r, 0, Math.PI * 2);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(127,232,168,0.35)';
    ctx.setLineDash([4, 6]);
    ctx.beginPath();
    ctx.arc(sx, sy, p.scanRange, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.font = '600 12px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillStyle = '#7fe8a8';
    ctx.fillText(`SCANNING ${p.name}… ${Math.round(prog * 100)}%`, sx, sy - p.radius - 26);
  }

  /** Paint one frame of the world (camera space), without HUD or screens. */
  function drawWorld(state, world, cam, time, particles) {
    const { w, h } = viewSize();
    cam.viewW = w;
    cam.viewH = h;
    ctx.fillStyle = '#050914';
    ctx.fillRect(0, 0, w, h);
    drawNebulae(world, cam);
    drawStars(world, cam, time);
    for (const p of world.planets) drawPlanet(p, cam, time);
    drawStation(world.station, cam, time);
    drawNavLine(state, world, cam);
    drawScanRing(state, cam);
    drawShip(state.ship, cam, particles);
  }

  return { drawWorld, viewSize, resize };
}
