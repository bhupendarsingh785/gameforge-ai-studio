/**
 * core.js — game loop, input, camera.
 *
 * Fixed timestep: physics hamesha 1/120 s ke step me chalta hai, chahe
 * screen 30fps ho ya 144fps. Isse jump height har phone par same rehti hai.
 * (Variable timestep se dheere phone par jump neechi ho jaati hai.)
 */
(function (root) {
  'use strict';

  const STEP = 1 / 120;          // physics step, seconds
  const MAX_FRAME = 0.25;        // long stalls ko cap karo
  const MAX_STEPS = 8;            // catch-up budget per rendered frame

  /** Input — keyboard + touch, dono ek jagah */
  function Input() {
    this.left = false;
    this.right = false;
    this.jump = false;
    this.jumpPressed = false;   // ek frame ka edge
    this._keys = {};
    this._bind();
  }

  Input.prototype._bind = function () {
    var self = this;
    if (typeof window === 'undefined') return;
    this._touches = Object.create(null);
    this._keyLeft = false;
    this._keyRight = false;
    this._keyJump = false;

    function sync() {
      var left = self._keyLeft, right = self._keyRight, jump = self._keyJump;
      Object.keys(self._touches).forEach(function (id) {
        const zone = self._touches[id];
        if (zone === 'left') left = true;
        else if (zone === 'right') right = true;
        else if (zone === 'jump') jump = true;
      });
      if (jump && !self.jump) self.jumpPressed = true;
      self.left = left;
      self.right = right;
      self.jump = jump;
    }

    window.addEventListener('keydown', function (e) {
      var k = e.key.toLowerCase();
      if (self._keys[k]) return;
      self._keys[k] = true;
      if (k === 'arrowleft' || k === 'a') self._keyLeft = true;
      if (k === 'arrowright' || k === 'd') self._keyRight = true;
      if (k === ' ' || k === 'arrowup' || k === 'w') self._keyJump = true;
      if (k === ' ' || k === 'arrowup' || k === 'w' || k === 'arrowleft' || k === 'arrowright') e.preventDefault();
      sync();
    });

    window.addEventListener('keyup', function (e) {
      var k = e.key.toLowerCase();
      self._keys[k] = false;
      if (k === 'arrowleft' || k === 'a') self._keyLeft = false;
      if (k === 'arrowright' || k === 'd') self._keyRight = false;
      if (k === ' ' || k === 'arrowup' || k === 'w') self._keyJump = false;
      sync();
    });

    // Pointer events handle touch, pen and mouse consistently. Track every
    // pointer independently so lifting one finger cannot leave a control stuck.
    function pointerDown(e) {
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      const w = window.innerWidth || 1;
      self._touches[e.pointerId] = e.clientX < w / 3 ? 'left'
        : (e.clientX > w * 2 / 3 ? 'right' : 'jump');
      if (e.cancelable) e.preventDefault();
      sync();
    }
    function pointerEnd(e) {
      delete self._touches[e.pointerId];
      sync();
    }
    window.addEventListener('pointerdown', pointerDown, { passive: false });
    window.addEventListener('pointerup', pointerEnd);
    window.addEventListener('pointercancel', pointerEnd);
    window.addEventListener('lostpointercapture', pointerEnd);
    window.addEventListener('blur', function () {
      self._keyLeft = self._keyRight = self._keyJump = false;
      self._keys = Object.create(null);
      self._touches = Object.create(null);
      sync();
    });
  };

  /** Frame ke baad edge clear karo */
  Input.prototype.endFrame = function () { this.jumpPressed = false; };

  /** Camera — player ko follow karta hai, thoda aage dekhta hai */
  function Camera(vw, vh) {
    this.x = 0; this.y = 0;
    this.vw = vw; this.vh = vh;     // viewport, meters
    this.lead = 0.25;               // player se kitna aage
    this.bounds = null;             // {w, h} — world size, meters
  }

  /** World bounds set karo — camera bahar nahi jayega. */
  Camera.prototype.setBounds = function (w, h) {
    this.bounds = { w: w, h: h };
  };

  Camera.prototype.follow = function (body, dt) {
    // GUARD: body.facing optional hai. Bina guard ke undefined * lead = NaN.
    // Test ne pakda (Camera.follow -> NaN).
    const facing = (typeof body.facing === 'number' && isFinite(body.facing)) ? body.facing : 0;
    const tx = body.x + body.w / 2 + facing * this.lead - this.vw / 2;
    const ty = body.y + body.h / 2 - this.vh * 0.55;
    // smooth — jerk nahi
    var k = 1 - Math.pow(0.001, dt);
    this.x += (tx - this.x) * k;
    this.y += (ty - this.y) * k;

    // CLAMP — camera world ke bahar nahi jaye.
    // Bina iske portrait (mobile) par world ke neeche bada khaali area
    // dikhta tha. Ab camera world ke andar rehta hai.
    if (this.bounds) {
      const maxX = Math.max(0, this.bounds.w - this.vw);
      const maxY = Math.max(0, this.bounds.h - this.vh);
      if (this.x < 0) this.x = 0;
      if (this.x > maxX) this.x = maxX;
      if (this.y < 0) this.y = 0;
      if (this.y > maxY) this.y = maxY;
      // agar world viewport se chhota hai, beech me rakho
      if (this.bounds.w < this.vw) this.x = (this.bounds.w - this.vw) / 2;
      if (this.bounds.h < this.vh) this.y = (this.bounds.h - this.vh) / 2;
    }
  };

  /**
   * Loop — fixed timestep + interpolated render.
   * @param {function} update  (dt) physics
   * @param {function} draw    (alpha) render
   */
  function Loop(update, draw) {
    this.update = update;
    this.draw = draw;
    this.acc = 0;
    this.last = 0;
    this.running = false;
    this.fps = 0;
    this._frames = 0;
    this._fpsT = 0;
    this.droppedTime = 0;       // overload telemetry: simulation time intentionally discarded
    this._generation = 0;       // invalidates stale RAF callbacks after stop/restart
  }

  Loop.prototype.start = function () {
    if (this.running) return;   // never create a second RAF chain
    this.running = true;
    this.last = now();
    var self = this;
    const generation = ++this._generation;
    function frame() {
      if (!self.running || generation !== self._generation) return;
      const t = now();
      const rawDt = Math.max(0, (t - self.last) / 1000);
      const dt = Math.min(rawDt, MAX_FRAME);
      self.last = t;
      self.acc += dt;
      var steps = 0;
      while (self.acc >= STEP && steps < MAX_STEPS) {
        self.update(STEP);
        self.acc -= STEP;
        steps++;
      }
      // Do not retain an ever-growing backlog (spiral of death). Keep only
      // the sub-step remainder and account for discarded simulation time.
      if (self.acc >= STEP) {
        const remainder = self.acc % STEP;
        self.droppedTime += self.acc - remainder;
        self.acc = remainder;
      }
      self.draw(self.acc / STEP);
      self._frames++;
      self._fpsT += dt;
      if (self._fpsT >= 0.5) {
        self.fps = Math.round(self._frames / self._fpsT);
        self._frames = 0; self._fpsT = 0;
      }
      requestAnimationFrame(frame);
    }
    requestAnimationFrame(frame);
  };

  Loop.prototype.stop = function () {
    this.running = false;
    this._generation++;
  };

  function now() {
    return (typeof performance !== 'undefined' && performance.now)
      ? performance.now() : Date.now();
  }

  const api = { STEP: STEP, Input: Input, Camera: Camera, Loop: Loop };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.GFCore = api;

})(typeof window !== 'undefined' ? window : this);
