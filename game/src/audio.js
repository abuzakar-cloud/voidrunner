// audio.js — every sound is synthesized with WebAudio. No audio files.
//
// One job: bleeps. A short oscillator blip for each game event, a low thruster
// hum while the ship burns fuel, and a two-note chime when a discovery lands.
// Audio starts only after the first user gesture (browser autoplay rules),
// and M mutes everything.

/** Lazily create the shared AudioContext on first use (after a gesture). */
let ctx = null;
let master = null;
let thrustOsc = null;
let thrustGain = null;

function ensureCtx() {
  if (!ctx) {
    try {
      ctx = new (window.AudioContext || window.webkitAudioContext)();
      master = ctx.createGain();
      master.gain.value = 0.5;
      master.connect(ctx.destination);
    } catch {
      ctx = null;
    }
  }
  if (ctx && ctx.state === 'suspended') ctx.resume().catch(() => {});
  return ctx;
}

export function createAudio() {
  let muted = false;

  function blip(freq, dur, type = 'sine', vol = 0.2, slideTo = null) {
    if (muted) return;
    const c = ensureCtx();
    if (!c) return;
    const osc = c.createOscillator();
    const gain = c.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, c.currentTime);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, c.currentTime + dur);
    gain.gain.setValueAtTime(vol, c.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, c.currentTime + dur);
    osc.connect(gain);
    gain.connect(master);
    osc.start();
    osc.stop(c.currentTime + dur + 0.02);
  }

  return {
    /** Flip mute. Returns the new muted state. */
    toggleMute() {
      muted = !muted;
      if (muted) this.setThrust(false);
      return muted;
    },
    isMuted() {
      return muted;
    },
    /** UI click / key press. */
    click() {
      blip(660, 0.07, 'square', 0.08);
    },
    /** Scan pulse: a rising ping while the ring expands. */
    scanPing() {
      blip(880, 0.35, 'sine', 0.16, 1560);
    },
    /** A planet was charted: two warm notes. */
    charted() {
      blip(523, 0.14, 'triangle', 0.22);
      setTimeout(() => blip(784, 0.22, 'triangle', 0.22), 120);
    },
    /** An anomaly was found: a bright three-note chime. */
    anomaly() {
      blip(659, 0.14, 'triangle', 0.22);
      setTimeout(() => blip(988, 0.14, 'triangle', 0.22), 110);
      setTimeout(() => blip(1319, 0.3, 'triangle', 0.22), 220);
    },
    /** Harvest: a short metallic clink. */
    harvest() {
      blip(1180, 0.09, 'square', 0.1, 720);
    },
    /** Refuel: a low, satisfied thunk. */
    refuel() {
      blip(220, 0.18, 'sine', 0.22, 330);
    },
    /** Win fanfare: a rising arpeggio. */
    win() {
      [523, 659, 784, 1047].forEach((f, i) =>
        setTimeout(() => blip(f, 0.25, 'triangle', 0.22), i * 130));
    },
    /** Stranded: a falling, hollow tone. */
    stranded() {
      blip(330, 0.7, 'sawtooth', 0.12, 110);
    },
    /** Hold the thruster hum while thrusting; release when the key lifts. */
    setThrust(on) {
      const c = ensureCtx();
      if (!c || muted) {
        on = false;
      }
      if (on && !thrustOsc) {
        thrustOsc = c.createOscillator();
        thrustGain = c.createGain();
        thrustOsc.type = 'sawtooth';
        thrustOsc.frequency.value = 62;
        thrustGain.gain.value = 0.0;
        thrustGain.gain.linearRampToValueAtTime(0.05, c.currentTime + 0.08);
        thrustOsc.connect(thrustGain);
        thrustGain.connect(master);
        thrustOsc.start();
      } else if (!on && thrustOsc) {
        const osc = thrustOsc;
        const gain = thrustGain;
        gain.gain.linearRampToValueAtTime(0.0, c.currentTime + 0.08);
        setTimeout(() => {
          try { osc.stop(); } catch { /* already stopped */ }
        }, 120);
        thrustOsc = null;
        thrustGain = null;
      }
    },
  };
}
