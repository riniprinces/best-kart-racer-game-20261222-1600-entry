// Keyboard and mouse input. Keys drive, Space uses the held item, Shift
// drifts, and the mouse works every menu button plus an optional steering
// mode where the kart turns toward the pointer while it is held down.

export class InputState {
  constructor(canvas, view) {
    this.canvas = canvas;
    this.view = view;
    this.keys = new Set();
    this.pressed = new Set();
    this.pointer = { x: view.width / 2, y: view.height / 2, down: false, clicked: false };
    this.mouseSteer = false;
    this.bindKeyboard();
    this.bindPointer();
  }

  bindKeyboard() {
    window.addEventListener('keydown', (event) => {
      const code = event.code;
      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(code)) event.preventDefault();
      if (!event.repeat) this.pressed.add(code);
      this.keys.add(code);
    });
    window.addEventListener('keyup', (event) => this.keys.delete(event.code));
    window.addEventListener('blur', () => this.keys.clear());
  }

  bindPointer() {
    const toView = (event) => {
      const rect = this.canvas.getBoundingClientRect();
      return {
        x: ((event.clientX - rect.left) / rect.width) * this.view.width,
        y: ((event.clientY - rect.top) / rect.height) * this.view.height,
      };
    };
    this.canvas.addEventListener('pointermove', (event) => {
      const spot = toView(event);
      this.pointer.x = spot.x;
      this.pointer.y = spot.y;
    });
    this.canvas.addEventListener('pointerdown', (event) => {
      const spot = toView(event);
      this.pointer.x = spot.x;
      this.pointer.y = spot.y;
      this.pointer.down = true;
      this.pointer.clicked = true;
    });
    window.addEventListener('pointerup', () => { this.pointer.down = false; });
  }

  down(...codes) {
    return codes.some((code) => this.keys.has(code));
  }

  wasPressed(...codes) {
    return codes.some((code) => this.pressed.has(code));
  }

  // One frame of driving intent for the player kart.
  driveIntent(playerScreenX, playerScreenY) {
    let steer = 0;
    if (this.down('ArrowLeft', 'KeyA')) steer -= 1;
    if (this.down('ArrowRight', 'KeyD')) steer += 1;
    if (this.mouseSteer && this.pointer.down && steer === 0) {
      const dx = this.pointer.x - playerScreenX;
      steer = Math.max(-1, Math.min(1, dx / 130));
    }
    return {
      steer,
      throttle: this.down('ArrowUp', 'KeyW') || (this.mouseSteer && this.pointer.down) ? 1 : 0,
      brake: this.down('ArrowDown', 'KeyS') ? 1 : 0,
      drift: this.down('ShiftLeft', 'ShiftRight', 'KeyK'),
      useItem: this.wasPressed('Space', 'KeyE', 'KeyJ'),
    };
  }

  endFrame() {
    this.pressed.clear();
    this.pointer.clicked = false;
  }
}
