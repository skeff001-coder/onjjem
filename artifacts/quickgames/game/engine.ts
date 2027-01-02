// The game rules. No drawing and no React in here: GameScreen asks the engine to move
// forward a few milliseconds at a time, then draws wherever everything ended up.
//
// Everything that appears is decided by the seed, so a friend who enters a game code
// gets the same obstacles, in the same order, in the same places.
import type { PowerId } from '../art/items';
import { makeRng, type Rng } from './rng';

// ── Player ──
export const PLAYER_RX = 31; // half-width of the solid part of the ride
export const PLAYER_RY = 13; // half-height
const FOLLOW = 0.18; // how quickly the ride catches up with the finger (per 60th of a second)
export const TWIN_DX = -62;

// ── Speed and difficulty ──
// Same gentle ramp as before. Obstacles are fairer now (only the solid part hurts), so they come
// slightly more often to keep the game exactly as hard as it was.
const BASE_SPEED = 0.18; // points per millisecond
const RAMP_EVERY = 7000;
const RAMP_BY = 1.04;
const MAX_MULT = 3;
const GAP_START = 1500;
const GAP_END = 560;
const SIZE_START = 21; // obstacle radius
const SIZE_END = 38;

// ── The opening 30 seconds ──
// Every game opens with the same fast 30 seconds, building to a peak. A free Blitz game is just
// those 30 seconds; a bought game eases off for a breather, then carries on building. So a
// friend's 30-second score is always a fair target, whichever kind of game it came from.
export const BLITZ_MS = 30000; // in world time, so slow-mo slows the countdown too
const BREATHER_MS = 10000;
const RUSH_START = 1.25; // how much faster than the usual speed
const RUSH_END = 1.6;
const RUSH_GAP_START = 1000; // time between obstacles
const RUSH_GAP_END = 520;

const mix = (a: number, b: number, u: number) => a + (b - a) * u;
/** 0 to 1 through the opening. */
const through = (at: number) => Math.min(1, at / BLITZ_MS);
/** 1 during the opening, then fading to 0. */
const rushing = (at: number) => Math.max(0, Math.min(1, 1 - (at - BLITZ_MS) / BREATHER_MS));
const rush = (at: number) => mix(1, mix(RUSH_START, RUSH_END, through(at)), rushing(at));
const obstacleGap = (at: number) => mix(mix(GAP_START, GAP_END, Math.min(at / 60000, 1)), mix(RUSH_GAP_START, RUSH_GAP_END, through(at)), rushing(at));

// ── Rules ──
export const LIVES = 3;
const SAFE_AFTER_HIT = 2000;
const SAFE_AFTER_SHIELD = 800;
const SAFE_AFTER_TWIN = 1500;
const SAFE_AFTER_CONTINUE = 3000;

// ── Scoring ──
const PTS_PASS = 10;
const PTS_GOAL = 10;
const PTS_SMASH = 25;
const PTS_NEAR = 50;
const NEAR_GAP = 20; // how close counts as a close call, in points
const NEAR_GAP_RUSH = 27; // a little more generous in the opening 30 seconds
const COMBO_MS = 4500;
export const COMBO_MAX = 5;

// ── Power-ups ──
export const SLOW_MS = 5000;
const SLOW_FACTOR = 0.3;
export const FIRE_MS = 30000;
export const FIRE_LEN = 150;
const ROCKET_SPEED = 0.72;
const ORB_R = 23;
const GOAL_R = 15;
const MAGNET = 66;

export const OBSTACLE_SLOTS = 12;
export const GOAL_SLOTS = 16;
export const ROCKET_SLOTS = 4;
export const VARIANTS = 3;
export const ORBS: PowerId[] = ['shield', 'rocket', 'nuke', 'slow', 'twin', 'fire'];

export type Obstacle = {
  on: boolean;
  variant: number;
  x: number;
  y: number;
  r: number;
  baseY: number;
  amp: number;
  freq: number;
  born: number;
  sway: number;
  passed: boolean;
  nearest: number;
  near: boolean;
};
export type Item = { on: boolean; x: number; y: number; baseY: number; born: number };
export type Rocket = { on: boolean; x: number; y: number };

export type GameEvent =
  | { t: 'near'; x: number; y: number; points: number; combo: number }
  | { t: 'goal'; x: number; y: number; points: number }
  | { t: 'orb'; kind: PowerId; x: number; y: number }
  | { t: 'smash'; x: number; y: number; r: number; points: number }
  | { t: 'nuke'; x: number; y: number }
  | { t: 'saved'; by: 'shield' | 'twin'; x: number; y: number; r: number }
  | { t: 'hit'; x: number; y: number }
  | { t: 'launch'; x: number; y: number }
  | { t: 'beat' }
  | { t: 'time' }
  | { t: 'over' };

export type EngineOptions = {
  width: number;
  /** Top and bottom of the area the ride can fly in. */
  top: number;
  bottom: number;
  seed: number;
  shields: number;
  rockets: number;
  /** A Blitz game stops after 30 seconds. */
  blitz?: boolean;
  /** Score to beat in a challenge. */
  target?: number;
};

export type Stats = { dodged: number; closeCalls: number; bestCombo: number; collected: number; smashed: number };

const clamp = (v: number, a: number, b: number) => (v < a ? a : v > b ? b : v);

export class Engine {
  readonly o: EngineOptions;
  running = false;
  score = 0;
  /** Points scored in the first 30 seconds: what a friend is challenged to beat. */
  mark = 0;
  lives = LIVES;
  shields: number;
  rockets: number;
  combo = 0;
  stats: Stats = { dodged: 0, closeCalls: 0, bestCombo: 0, collected: 0, smashed: 0 };

  /** Real time and world time, in ms. World time runs slower in slow-mo. */
  now = 0;
  clock = 0;
  /** Distance scrolled, for the scenery. */
  distance = 0;
  speed = BASE_SPEED;

  px: number;
  py: number;
  tx: number;
  ty: number;
  vx = 0;
  vy = 0;
  tilt = 0;
  twin = false;
  twinY: number;
  safeUntil = 0;
  slowUntil = 0;
  fireUntil = 0;

  obstacles: Obstacle[];
  goals: Item[];
  orbs: Record<PowerId, Item>;
  shots: Rocket[];
  events: GameEvent[] = [];

  private slow = 1;
  private punch = 1; // brief slow-down on impacts
  private punchUntil = 0;
  private comboUntil = 0;
  private beaten = false;
  private count = 0;
  private nextObstacle = 900;
  private nextGoal = 2400;
  private nextOrb: Record<PowerId, number>;
  private rObs: Rng;
  private rGoal: Rng;
  private rOrb: Record<PowerId, Rng>;

  constructor(o: EngineOptions) {
    this.o = o;
    this.shields = o.shields;
    this.rockets = o.rockets;
    this.px = this.tx = Math.min(96, o.width * 0.26);
    this.py = this.ty = this.twinY = (o.top + o.bottom) / 2;
    // separate random streams, so picking something up never changes what comes next
    this.rObs = makeRng(o.seed * 7919 + 1);
    this.rGoal = makeRng(o.seed * 104729 + 2);
    const orbRng = (i: number) => makeRng(o.seed * 1299709 + 3 + i * 101);
    this.rOrb = { shield: orbRng(0), rocket: orbRng(1), nuke: orbRng(2), slow: orbRng(3), twin: orbRng(4), fire: orbRng(5) };
    const item = (): Item => ({ on: false, x: 0, y: 0, baseY: 0, born: 0 });
    this.obstacles = Array.from({ length: OBSTACLE_SLOTS }, (_, i) => ({
      on: false, variant: i % VARIANTS, x: 0, y: 0, r: 0, baseY: 0, amp: 0, freq: 0, born: 0, sway: 0, passed: false, nearest: 1e9, near: false,
    }));
    this.goals = Array.from({ length: GOAL_SLOTS }, item);
    this.shots = Array.from({ length: ROCKET_SLOTS }, () => ({ on: false, x: 0, y: 0 }));
    this.orbs = { shield: item(), rocket: item(), nuke: item(), slow: item(), twin: item(), fire: item() };
    const r = this.rOrb;
    // early enough that there is something to grab in a 30-second game
    this.nextOrb = {
      shield: 5000 + r.shield() * 3000,
      rocket: 8000 + r.rocket() * 4000,
      slow: 13000 + r.slow() * 5000,
      twin: 16000 + r.twin() * 6000,
      nuke: 21000,
      fire: 22000 + r.fire() * 6000,
    };
  }

  get safe() { return this.now < this.safeUntil; }
  get onFire() { return this.now < this.fireUntil; }
  get inSlowMo() { return this.now < this.slowUntil; }
  get timeLeft() { return Math.max(0, BLITZ_MS - this.clock); }
  get mult() { return Math.min(MAX_MULT, RAMP_BY ** (this.clock / RAMP_EVERY)); }

  start() { this.running = true; this.safeUntil = this.now + 600; }

  /** Move the point the ride is heading for, by however far the finger moved. */
  drag(dx: number, dy: number) {
    this.tx = clamp(this.tx + dx, 64, this.o.width - 58);
    this.ty = clamp(this.ty + dy, this.o.top + PLAYER_RY, this.o.bottom - PLAYER_RY);
  }

  fireRocket(): boolean {
    if (!this.running || this.rockets <= 0) return false;
    const s = this.shots.find((q) => !q.on);
    if (!s) return false;
    this.rockets -= 1;
    s.on = true;
    s.x = this.px + PLAYER_RX + 8;
    s.y = this.py;
    this.events.push({ t: 'launch', x: s.x, y: s.y });
    return true;
  }

  /** Carry on after the last life, keeping the score. */
  revive() {
    this.lives = 1;
    this.safeUntil = this.now + SAFE_AFTER_CONTINUE;
    this.obstacles.forEach((q) => { if (q.x < this.px + 190) q.on = false; });
    this.running = true;
  }

  private add(points: number) {
    this.score += points;
    if (this.o.blitz || this.clock <= BLITZ_MS) this.mark += points;
    const target = this.o.target ?? 0;
    if (target > 0 && !this.beaten && this.score > target) {
      this.beaten = true;
      this.events.push({ t: 'beat' });
    }
  }

  private smash(q: Obstacle) {
    q.on = false;
    this.stats.smashed += 1;
    this.add(PTS_SMASH);
    if (this.combo) this.comboUntil = this.now + COMBO_MS;
    this.events.push({ t: 'smash', x: q.x, y: q.y, r: q.r, points: PTS_SMASH });
  }

  /** Short freeze that makes an impact feel heavy. */
  private hitStop(amount: number, ms: number) {
    this.punch = amount;
    this.punchUntil = this.now + ms;
  }

  private spawnObstacle(at: number) {
    const { width, top, bottom } = this.o;
    const r = this.rObs;
    this.count += 1;
    const t = at / 1000;
    const grow = Math.min(t / 45, 1);
    // always use the same number of random draws, whatever happens, to keep the sequence fixed
    const [a, b, c, d, e] = [r(), r(), r(), r(), r()];
    const radius = (SIZE_START + (SIZE_END - SIZE_START) * grow) * (0.86 + a * 0.3);
    const variant = Math.floor(b * VARIANTS);
    const free = this.obstacles.filter((q) => !q.on);
    const q = free.find((k) => k.variant === variant) || free[0];
    if (!q) return;
    const moving = this.count % 3 === 0 && t > 15;
    const y = top + radius + c * (bottom - top - radius * 2);
    q.on = true;
    q.r = radius;
    q.x = width + radius * 2.2;
    q.y = q.baseY = y;
    q.amp = moving ? 40 + grow * 40 : 0;
    q.freq = moving ? 0.002 + grow * 0.001 : 0;
    q.born = at;
    q.sway = d * 6.28 + e;
    q.passed = q.near = false;
    q.nearest = 1e9;
  }

  private spawnGoals(at: number) {
    const { width, top, bottom } = this.o;
    const r = this.rGoal;
    const [a, b, c, d] = [r(), r(), r(), r()];
    const n = 4 + Math.floor(a * 3);
    const shape = Math.floor(b * 4); // line, wave, rise, dip
    const bend = shape === 0 ? 0 : 26 + d * 34;
    const mid = top + 40 + bend + c * (bottom - top - 80 - bend * 2);
    for (let i = 0; i < n; i++) {
      const g = this.goals.find((q) => !q.on);
      if (!g) break;
      const u = n > 1 ? i / (n - 1) : 0;
      const dy = shape === 1 ? Math.sin(u * 6.28) * bend : shape === 2 ? (0.5 - u) * 2 * bend : shape === 3 ? (4 * (u - 0.5) ** 2 - 0.5) * 2 * bend * 0.8 : 0;
      g.on = true;
      g.x = width + 30 + i * 40;
      g.y = g.baseY = clamp(mid + dy, top + GOAL_R, bottom - GOAL_R);
      g.born = at;
    }
    return (2600 + d * 2200) * mix(1, 0.7, rushing(at));
  }

  private spawnOrb(kind: PowerId) {
    const o = this.orbs[kind];
    const y = this.rOrb[kind]();
    const wait = this.rOrb[kind]();
    const every: Record<PowerId, [number, number]> = {
      shield: [15000, 11000], rocket: [15000, 11000], slow: [20000, 15000], twin: [25000, 20000], nuke: [30000, 0], fire: [30000, 20000],
    };
    this.nextOrb[kind] += every[kind][0] + wait * every[kind][1];
    if (o.on) return;
    o.on = true;
    o.x = this.o.width + 50;
    o.y = o.baseY = this.o.top + 44 + y * (this.o.bottom - this.o.top - 88);
    o.born = this.clock;
  }

  private collect(kind: PowerId, x: number, y: number) {
    this.events.push({ t: 'orb', kind, x, y });
    if (kind === 'shield') this.shields += 1;
    else if (kind === 'rocket') this.rockets += 1;
    else if (kind === 'slow') this.slowUntil = this.now + SLOW_MS;
    else if (kind === 'fire') this.fireUntil = this.now + FIRE_MS;
    else if (kind === 'twin') { this.twin = true; this.twinY = this.py; }
    else {
      this.events.push({ t: 'nuke', x, y });
      this.obstacles.forEach((q) => { if (q.on && q.x < this.o.width + q.r) this.smash(q); });
    }
  }

  /** Advance the game by `ms` of real time. Read `events` afterwards, then clear it. */
  step(ms: number) {
    if (!this.running) return;
    const dt = clamp(ms, 0, 40);
    this.now += dt;

    // ease in and out of slow-mo, and hold briefly on impacts
    const goal = this.inSlowMo ? SLOW_FACTOR : 1;
    this.slow += (goal - this.slow) * Math.min(1, dt / 130);
    const held = this.now < this.punchUntil ? this.punch : 1;
    const wdt = dt * this.slow * held;
    this.clock += wdt;
    this.speed = BASE_SPEED * this.mult * rush(this.clock);
    const move = this.speed * wdt;
    this.distance += move;

    // ── player ──
    const k = 1 - (1 - FOLLOW) ** (dt / 16.667);
    const ox = this.px, oy = this.py;
    this.px += (this.tx - this.px) * k;
    this.py += (this.ty - this.py) * k;
    if (dt > 0) { this.vx = (this.px - ox) / dt; this.vy = (this.py - oy) / dt; }
    // nose up when climbing, down when diving; lean back when braking, forward when pushing on
    const lean = clamp(this.vy * 26 + this.vx * 11, -24, 24);
    this.tilt += (lean - this.tilt) * Math.min(1, dt / 85);
    this.twinY += (this.py - this.twinY) * (1 - 0.88 ** (dt / 16.667));

    if (this.combo && this.now > this.comboUntil) this.combo = 0;

    // ── things appear ──
    // (timed from the schedule, not the frame, so every phone gets the same sequence)
    if (this.clock >= this.nextObstacle) {
      this.spawnObstacle(this.nextObstacle);
      this.nextObstacle += obstacleGap(this.nextObstacle);
    }
    if (this.clock >= this.nextGoal) this.nextGoal += this.spawnGoals(this.nextGoal);
    for (const kind of ORBS) if (this.clock >= this.nextOrb[kind]) this.spawnOrb(kind);

    this.moveShots(dt);
    this.moveItems(move, dt);
    this.moveObstacles(move);

    if (this.o.blitz && this.running && this.clock >= BLITZ_MS) {
      this.running = false;
      this.events.push({ t: 'time' });
    }
  }

  private moveShots(dt: number) {
    for (const s of this.shots) {
      if (!s.on) continue;
      s.x += ROCKET_SPEED * dt;
      if (s.x > this.o.width + 40) { s.on = false; continue; }
      for (const q of this.obstacles) {
        if (!q.on) continue;
        if (Math.hypot(q.x - s.x, q.y - s.y) < q.r + 12) { s.on = false; this.smash(q); break; }
      }
    }
  }

  private moveItems(move: number, dt: number) {
    const { px, py } = this;
    for (const g of this.goals) {
      if (!g.on) continue;
      g.x -= move;
      if (g.x < -30) { g.on = false; continue; }
      const dx = px - g.x, dy = py - g.y, d = Math.hypot(dx, dy);
      if (d < MAGNET && d > 1) { const pull = Math.min(d, dt * 0.34); g.x += (dx / d) * pull; g.y += (dy / d) * pull; }
      if (Math.abs(dx) < PLAYER_RX + GOAL_R * 0.7 && Math.abs(dy) < PLAYER_RY + GOAL_R) {
        g.on = false;
        this.stats.collected += 1;
        this.add(PTS_GOAL);
        this.events.push({ t: 'goal', x: g.x, y: g.y, points: PTS_GOAL });
      }
    }
    for (const kind of ORBS) {
      const o = this.orbs[kind];
      if (!o.on) continue;
      o.x -= move * 0.75;
      o.y = o.baseY + Math.sin((this.clock - o.born) * 0.0024) * 12;
      if (o.x < -60) { o.on = false; continue; }
      if (Math.abs(px - o.x) < PLAYER_RX + ORB_R && Math.abs(py - o.y) < PLAYER_RY + ORB_R) {
        o.on = false;
        this.collect(kind, o.x, o.y);
      }
    }
  }

  private moveObstacles(move: number) {
    const { top, bottom } = this.o;
    for (const q of this.obstacles) {
      if (!q.on) continue;
      q.x -= move;
      if (q.amp) q.y = clamp(q.baseY + Math.sin((this.clock - q.born) * q.freq) * q.amp, top + q.r, bottom - q.r);
      if (q.x < -q.r * 2.6) { q.on = false; continue; }

      const dx = q.x - this.px, dy = q.y - this.py;

      // FIRE mode burns whatever is in front of the nose
      if (this.onFire && dx > 0 && dx < PLAYER_RX + FIRE_LEN + q.r * 0.4 && Math.abs(dy) < 24 + q.r * 0.7) { this.smash(q); continue; }

      // distance between the ride (an oval) and the obstacle (a circle): 1 means just touching
      const f = Math.hypot(dx / (PLAYER_RX + q.r), dy / (PLAYER_RY + q.r));

      if (f < 1 && !this.safe) {
        if (this.shields > 0) {
          this.shields -= 1;
          q.on = false;
          this.safeUntil = this.now + SAFE_AFTER_SHIELD;
          this.hitStop(0.25, 90);
          this.events.push({ t: 'saved', by: 'shield', x: q.x, y: q.y, r: q.r });
          continue;
        }
        if (this.twin) {
          this.twin = false;
          q.on = false;
          this.safeUntil = this.now + SAFE_AFTER_TWIN;
          this.hitStop(0.25, 90);
          this.events.push({ t: 'saved', by: 'twin', x: q.x, y: q.y, r: q.r });
          continue;
        }
        this.lives -= 1;
        this.combo = 0;
        this.fireUntil = 0;
        this.safeUntil = this.now + SAFE_AFTER_HIT;
        this.hitStop(0.12, 200);
        q.on = false; // it shatters on impact
        this.events.push({ t: 'hit', x: (q.x + this.px) / 2, y: (q.y + this.py) / 2 });
        if (this.lives <= 0) {
          this.running = false;
          this.events.push({ t: 'over' });
          return;
        }
        continue;
      }

      // close call: it came within a whisker and is now moving away
      const gap = Math.hypot(dx, dy) * (1 - 1 / Math.max(f, 0.01));
      const whisker = this.clock < BLITZ_MS ? NEAR_GAP_RUSH : NEAR_GAP;
      if (this.safe && gap < whisker) q.near = true;
      if (!q.near && gap > q.nearest + 0.4 && q.nearest < whisker && dx < q.r * 0.6) {
        q.near = true;
        this.combo = Math.min(COMBO_MAX, this.combo + 1);
        this.comboUntil = this.now + COMBO_MS;
        this.stats.closeCalls += 1;
        this.stats.bestCombo = Math.max(this.stats.bestCombo, this.combo);
        const points = PTS_NEAR * this.combo;
        this.add(points);
        this.hitStop(0.4, 110);
        this.events.push({ t: 'near', x: (q.x + this.px) / 2, y: (q.y + this.py) / 2, points, combo: this.combo });
      }
      q.nearest = Math.min(q.nearest, gap);

      if (!q.passed && dx < -(PLAYER_RX + q.r)) {
        q.passed = true;
        this.stats.dodged += 1;
        this.add(PTS_PASS);
      }
    }
  }
}
