const GAME_KEYS = new Set([
  'KeyW','KeyS','KeyA','KeyD','Space','KeyE','KeyQ',
  'ArrowDown','ArrowUp','ArrowRight','ArrowLeft','Enter','ShiftRight','Slash'
]);

export class InputManager {
  constructor() {
    this.keys = {};
    this.online = false;
    this.playerId = 0;
    this.p1 = { forward: false, backward: false, left: false, right: false, attack: false, ability: false, switch: false };
    this.p2 = { forward: false, backward: false, left: false, right: false, attack: false, ability: false, switch: false };
    this.ws = null;
    this._lastSent = '';

    window.addEventListener('keydown', (e) => {
      if (GAME_KEYS.has(e.code)) e.preventDefault();
      if (!this.keys[e.code]) {
        this.keys[e.code] = true;
        this.updateState();
      }
    });
    window.addEventListener('keyup', (e) => {
      if (GAME_KEYS.has(e.code)) e.preventDefault();
      this.keys[e.code] = false;
      this.updateState();
    });
    window.addEventListener('blur', () => {
      this.keys = {};
      this.p1 = { forward: false, backward: false, left: false, right: false, attack: false, ability: false, switch: false };
      this.p2 = { forward: false, backward: false, left: false, right: false, attack: false, ability: false, switch: false };
      this.send();
    });
    setInterval(() => this.send(), 50);
  }

  setPlayerId(pid) {
    this.playerId = pid;
    this.online = true;
  }

  updateState() {
    this.p1.forward = !!this.keys['KeyW'];
    this.p1.backward = !!this.keys['KeyS'];
    this.p1.left = !!this.keys['KeyA'];
    this.p1.right = !!this.keys['KeyD'];
    this.p1.attack = !!this.keys['Space'];
    this.p1.ability = !!this.keys['KeyE'];
    this.p1.switch = !!this.keys['KeyQ'];

    this.p2.forward = !!this.keys['ArrowDown'];
    this.p2.backward = !!this.keys['ArrowUp'];
    this.p2.left = !!this.keys['ArrowRight'];
    this.p2.right = !!this.keys['ArrowLeft'];
    this.p2.attack = !!this.keys['Enter'];
    this.p2.ability = !!this.keys['ShiftRight'];
    this.p2.switch = !!this.keys['Slash'];
  }

  send() {
    if (!this.ws || this.ws.readyState !== WebSocket.OPEN) return;
    let json;
    if (this.online) {
      const input = this.playerId === 0 ? this.p1 : this.p2;
      json = JSON.stringify({ type: 'input', ...input });
    } else {
      json = JSON.stringify({ type: 'input', p1: this.p1, p2: this.p2 });
    }
    if (json !== this._lastSent) {
      this._lastSent = json;
      this.ws.send(json);
    }
  }
}
