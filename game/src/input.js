// input.js — keyboard and mouse, translated into game intent.
//
// One job: read the player's hands. It keeps the set of held thrust keys, maps
// keys to actions (scan, harvest, refuel, pause, mute, start), and turns a
// mouse click on a planet into a nav target. It never moves the ship itself.

const KEY_TO_DIR = {
  KeyW: 'up', ArrowUp: 'up',
  KeyS: 'down', ArrowDown: 'down',
  KeyA: 'left', ArrowLeft: 'left',
  KeyD: 'right', ArrowRight: 'right',
};

/**
 * Create the input state. `actions` are callbacks the main loop supplies:
 * onScan, onHarvest, onRefuel, onPause, onMute, onStart, onNavClick(worldX, worldY).
 * The canvas gets the listeners so clicks land on the game, not the page.
 */
export function createInput(canvas, actions) {
  const keys = new Set();
  let clickHandler = null;

  function onKeyDown(e) {
    const dir = KEY_TO_DIR[e.code];
    if (dir) {
      keys.add(dir);
      e.preventDefault();
      return;
    }
    if (e.repeat) return;
    if (e.code === 'KeyE') actions.onScan();
    else if (e.code === 'KeyH') actions.onHarvest();
    else if (e.code === 'KeyR') actions.onRefuel();
    else if (e.code === 'KeyP') actions.onPause();
    else if (e.code === 'KeyM') actions.onMute();
    else if (e.code === 'Enter' || e.code === 'Space') actions.onStart();
  }

  function onKeyUp(e) {
    const dir = KEY_TO_DIR[e.code];
    if (dir) keys.delete(dir);
  }

  function onBlur() {
    keys.clear();
  }

  clickHandler = (e) => {
    const rect = canvas.getBoundingClientRect();
    actions.onNavClick(e.clientX - rect.left, e.clientY - rect.top);
  };

  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);
  window.addEventListener('blur', onBlur);
  canvas.addEventListener('click', clickHandler);

  return {
    keys,
    /** The direction keys currently held, as a Set of 'up'|'down'|'left'|'right'. */
    held() {
      return keys;
    },
    destroy() {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onBlur);
      canvas.removeEventListener('click', clickHandler);
    },
  };
}
