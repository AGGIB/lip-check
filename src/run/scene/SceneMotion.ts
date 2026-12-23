import type { Mood } from '../art/catParts';
import { blendMouth, CLOSED_MOUTH, mouthPaths, type CatMouth } from '../catMouth';
import type { OutcomeKind } from '../runState';
import type { ObstacleId } from '../runWords';
import { DEBRIS, scatter, type Bit } from './bits';
import { jointsIn, swapPose } from './joints';
import { faded, LOOK, REST, type Part } from './parts';
import { clock, playFrom } from './play';
import { arrive, change, halt, type Stretch } from './road';
import { css, SMOOTH, valueAt, type Ease, type Step } from './track';
import { World } from './World';

/** Distances from the cat's middle to the middle of the obstacle. One unit is one pixel of a 390 px wide phone, see Scene. */
const FAR = 440;
const WAITING = 184;
const TOUCHING = 132;
/** The obstacle comes no closer than this while he hangs in the air. */
const CLOSEST = 106;
/** The cat runs here, and an obstacle reaches this far to its left. */
const CAT_X = 117;
const OBSTACLE_LEFT = 75;

/** Units per second. */
const CRUISE = 105;
const CREEP = 36;
const LEAP_HEIGHT = 126;

/** The first obstacle takes this long to come and stop. */
const STOP_MS = 1500;
/** From the voice until the obstacle is within reach. */
const RUSH_MS = 330;
/** Nobody has said a word and nobody says that it is over: he stops in front of the obstacle. */
const BRAKE_MS = 200;
/** From lying or sitting down to the lowest point of getting up. */
const STOOP_MS = 100;
/** The legs reach for the ground a little before he is there. */
const REACH_MS = 70;
/** Called away in the middle of a word: the world runs back this long, and the same obstacle comes once more. */
const RETREAT_MS = 460;

/** How long the stage needs to play each ending before the next approach. */
export const SETTLE_MS: Readonly<Record<OutcomeKind, number>> = { fly: 980, clip: 1250, crash: 2100, again: 1150, late: 1700 };

const UP: Ease = [0.16, 0.84, 0.3, 1];
const DOWN: Ease = [0.5, 0, 0.9, 0.55];
const BACK: Ease = [0.34, 1.56, 0.64, 1];

const LANDING: readonly Step[] = [
  { to: [1.22, 0.74], ms: 70 },
  { to: [0.94, 1.08], ms: 100 },
  { to: [1, 1], ms: 130 },
];
/** He treads the air until the verdict is there. */
const HOVER: readonly Step[] = Array.from({ length: 8 }, (_, i) => ({ to: [-LEAP_HEIGHT - (i % 2 ? 1 : 8)], ms: 900 }));
/** From the leap on: he is up, and a word that is judged by its end is not over yet. */
const PADDLE_MS = 370;

export type Pose = 'run' | 'idle' | 'sleep' | 'air' | 'dizzy';

interface Track {
  readonly from: readonly number[];
  readonly steps: readonly Step[];
  readonly since: number;
  readonly animation: Animation;
}

const lasting = (steps: readonly { readonly ms: number }[]): number => steps.reduce((sum, s) => sum + s.ms, 0);

/**
 * Plays the run on the stage. Everything that moves is a transform on a layer of its own, and every ending is written down
 * in advance as a whole: the browser plays it alone. The page is busy listening and watching, and the cat must not stutter
 * because of it.
 */
export class SceneMotion {
  private readonly parts: Readonly<Record<Part, HTMLElement>>;
  private readonly head: HTMLElement;
  private readonly bits: HTMLElement;
  private readonly joints: ReturnType<typeof jointsIn>;
  private readonly mouthParts: readonly (Element | null)[];
  private readonly calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  private readonly world: World;
  private readonly tracks = new Map<Part, Track>();
  private timers: readonly number[] = [];
  private mouth: CatMouth = CLOSED_MOUTH;
  private far = FAR;
  private started = false;
  /** The obstacle stands on the road in front of him, for everybody to see. */
  private ahead = false;

  constructor(private readonly root: HTMLElement) {
    this.parts = Object.fromEntries((Object.keys(REST) as Part[]).map((name) => [name, this.find(name)])) as Record<Part, HTMLElement>;
    this.head = this.find('head');
    this.bits = this.find('bits');
    this.joints = jointsIn(root);
    this.mouthParts = ['cavity', 'tongue', 'lip'].map((name) => root.querySelector(`[data-part="${name}"]`));
    const strips = [...root.querySelectorAll<HTMLElement>('[data-strip]')];
    this.world = new World(this.calm ? strips.filter((s) => s.dataset.strip === 'road') : strips, this.find('obstacle'));
  }

  destroy(): void {
    this.stopTimers();
    this.world.destroy();
    this.tracks.forEach(({ animation }) => animation.cancel());
    this.tracks.clear();
    this.bits.replaceChildren();
  }

  /** The stage shows `view` units of the world: a new obstacle comes from outside of it. */
  fit(view: number): void {
    this.far = Math.max(FAR, view - CAT_X + OBSTACLE_LEFT);
    if (!this.started) this.world.go([], this.far);
  }

  /** The sun is up: he jumps to his feet. */
  wake(): void {
    this.stopTimers();
    this.mood('open');
    this.getUp('idle');
    this.play('lift', [{ to: [-44], ms: 180, ease: UP }, { to: [0], ms: 180, ease: DOWN }], STOOP_MS);
    this.later(STOOP_MS + 360, () => this.dust(5));
  }

  /** An obstacle comes closer and reaches the cat after `ms`; with null it stops in front of him and waits. */
  approach(ms: number | null): void {
    this.stopTimers();
    this.mood('open');
    const once = !this.ahead || this.calm; // otherwise he was called away in the middle of a word
    const stoop = this.getUp(once ? 'run' : 'idle');
    this.comeDown();
    this.reset('cloud');
    (['obstacle-body', 'sign', 'light'] as const).forEach((part) => this.reset(part));
    this.started = true;
    this.ahead = true;

    const { speed, distance } = this.world.now();
    const back: readonly Stretch[] = once ? [] : [{ by: distance - this.far, ms: RETREAT_MS, from: speed, to: 0 }];
    const before = stoop > 0 ? [change(0, 0, stoop)] : back;
    const spent = lasting(before);
    const total = ms ?? STOP_MS + spent;
    const pace = spent > 0 ? 0 : speed;
    const road = ms === null ? halt(pace, this.far - WAITING, total - spent) : arrive(pace, this.far - TOUCHING, total - spent);
    const last = road.at(-1)!.to;
    this.world.go([...before, ...road, change(last, 0, last === 0 ? 1 : BRAKE_MS)], once ? this.far : distance);
    if (!once) this.later(RETREAT_MS, () => this.pose('run'));
    this.later(ms === null ? total - REACH_MS : total + BRAKE_MS, () => this.pose('idle'));
  }

  /** The voice has started: up he goes, and the world holds its breath until the verdict. `long`: that takes the whole word. */
  leap(long = false): void {
    this.stopTimers();
    this.pose('air');
    if (long) this.later(PADDLE_MS, () => this.paddle(true));
    this.mood('wide');
    this.play('squash', [{ to: [1.14, 0.8], ms: 60 }, { to: [0.9, 1.16], ms: 110 }, { to: [1, 1], ms: 170 }]);
    this.play('lift', [{ to: [-LEAP_HEIGHT], ms: 290, ease: UP }, ...HOVER], 45);
    this.play('shadow', [{ to: [0.55], ms: 300 }]);

    const { speed, distance } = this.world.now();
    const slowDown = change(speed, CREEP, RUSH_MS / 2);
    const rush: Stretch = { by: distance - TOUCHING - 6, ms: RUSH_MS, from: speed, to: CREEP };
    const first = rush.by > ((speed + CREEP) / 2) * (RUSH_MS / 1000) ? rush : slowDown;
    const rest = Math.max(2, distance - first.by - CLOSEST);
    this.world.go([first, change(CREEP, 0, (2000 * rest) / CREEP)]);
    this.dust(5);
  }

  /** Plays how it ended. See SETTLE_MS for how long that takes. */
  settle(kind: OutcomeKind, obstacle: ObstacleId): void {
    this.stopTimers();
    this.paddle(false);
    this.ahead = false;
    if (kind === 'fly') this.fly();
    else if (kind === 'clip') this.clip();
    else if (kind === 'crash') this.crash(obstacle);
    else if (kind === 'again') this.fallBack();
    else this.bump();
  }

  pose(pose: Pose): void {
    if (this.root.dataset.pose === pose) return;
    swapPose(this.joints, () => {
      this.root.dataset.pose = pose;
      delete this.root.dataset.paddles;
    });
  }

  /** He swims in the air as long as he has to wait there: hanging still, he would look like a picture that got stuck. */
  private paddle(on: boolean): void {
    if (on === (this.root.dataset.paddles !== undefined)) return;
    swapPose(this.joints, () => {
      if (on) this.root.dataset.paddles = '';
      else delete this.root.dataset.paddles;
    });
  }

  mood(mood: Mood): void {
    this.root.dataset.mood = mood;
  }

  /** The lips have the right shape already: he gets ready to jump. */
  charge(on: boolean): void {
    this.root.dataset.charged = String(on);
  }

  /** One camera frame of the learner's face. */
  face(mouth: CatMouth, tilt: number, eyesShut: boolean): void {
    this.mouth = blendMouth(this.mouth, mouth, 0.62);
    const paths = mouthPaths(this.mouth);
    [paths.cavity, paths.tongue, paths.lip].forEach((d, i) => this.mouthParts[i]?.setAttribute('d', d));
    // On the root only when it changes, and the tilt on the head: a change up there restyles the whole stage.
    if (this.root.dataset.blink !== String(eyesShut)) this.root.dataset.blink = String(eyesShut);
    this.head.style.transform = `rotate(${Math.max(-16, Math.min(16, tilt)).toFixed(1)}deg)`;
  }

  /** Through the light, a somersault, and on the ground again at 540 ms. */
  private fly(): void {
    const ground = 540;
    this.mood('happy');
    this.play('lift', [{ to: [-LEAP_HEIGHT - 26], ms: 150, ease: UP }, { to: [0], ms: ground - 150, ease: DOWN }]);
    if (!this.calm) this.play('spin', [{ to: [360], ms: 500, ease: [0.35, 0.1, 0.4, 1] }]);
    this.play('light', [{ to: [-4, 1.6, 1], ms: 110, ease: UP }, { to: [-14, 0.2, 0], ms: 170, ease: DOWN }]);
    this.pass([change(this.world.now().speed, 760, 200), change(760, 420, ground - 200), change(420, CRUISE, 360)]);
    this.burst('star', 9, 20, -170, 130, 40, 0.3);
    this.touchDown(ground);
  }

  /** His belly grazes it at 200 ms, he bounces off and lands behind it. */
  private clip(): void {
    const [hit, ground] = [200, 680];
    const { speed, distance } = this.world.now();
    const by = distance - 40;
    this.mood('hurt');
    this.play('lift', [{ to: [-96], ms: hit, ease: DOWN }, { to: [-132], ms: 150, ease: UP }, { to: [0], ms: ground - hit - 150, ease: DOWN }]);
    this.play('spin', [{ to: [-20], ms: hit }, { to: [24], ms: 200 }, { to: [-8], ms: 180 }, { to: [0], ms: 200 }]);
    this.play('obstacle-body', [14, -9, 5, 0].map((deg) => ({ to: [0, 0, deg, 1, 1], ms: 120 })), hit);
    this.shake(5, 180, hit);
    this.pass([{ by, ms: hit, from: speed, to: (2000 * by) / hit - speed }, change(200, 620, 220), change(620, 300, 260), change(300, CRUISE, 270)]);
    this.later(hit, () => this.burst('star', 4, 20, -110, 70, 40, 0.3));
    this.touchDown(ground);
    this.later(ground + 200, () => this.mood('open'));
  }

  /** Right into it. Behind the cloud he sits down and puts on what is left of it. */
  private crash(obstacle: ObstacleId): void {
    const [hit, hidden, clear] = [160, 330, 760];
    const { speed, distance } = this.world.now();
    const by = distance - 30;
    this.mood('hurt');
    this.play('lift', [{ to: [-26], ms: hit, ease: DOWN }, { to: [-26], ms: hidden - hit }, { to: [0], ms: 60 }]);
    this.play('spin', [{ to: [26], ms: hit }, { to: [26], ms: hidden - hit }, { to: [0], ms: 60 }]);
    this.play('light', [{ to: [-70, 0.5, 0], ms: 420, ease: UP }]);
    this.play('sign', [{ to: [0, 0, -3, 1.5, 1], ms: hit, ease: BACK }, { to: [0, 0, -3, 1.5, 1], ms: hidden - hit }, { to: this.calm ? faded('sign') : [120, -260, 200, 1, 0], ms: 560, ease: UP }]);
    this.play('obstacle-body', [{ to: this.calm ? faded('obstacle-body') : [170, -300, 300, 0.7, 0], ms: 620, ease: UP }], hidden);
    this.world.go([{ by, ms: hit, from: speed, to: (2000 * by) / hit - speed }, change(0, 0, 1)]);
    this.shake(12, 340, hit);
    this.play('cloud', [{ to: [0.3, 1], ms: 1 }, { to: [1.12, 1], ms: 120, ease: BACK }, { to: [0.96, 1], ms: 240 }, { to: [1.05, 1], ms: clear - hit - 361 }, { to: [1.16, 0], ms: 200 }], hit);
    this.play('shadow', [{ to: [1], ms: 100 }], hidden);
    this.play('squash', [{ to: [1.2, 0.76], ms: 80 }, { to: [0.95, 1.07], ms: 130 }, { to: [1, 1], ms: 160 }], clear);
    this.later(hit, () => {
      this.burst(DEBRIS[obstacle], 14, 18, -70, 190, 90);
      this.burst('star', 5, 18, -80, 150, 60);
    });
    this.later(hidden, () => this.pose('dizzy'));
    this.later(SETTLE_MS.crash - 260, () => this.mood('open'));
  }

  /** Not understood: he falls back to where he can take a new run-up. */
  private fallBack(): void {
    const ground = 450;
    const { speed } = this.world.now();
    this.mood('open');
    this.play('lift', [{ to: [-LEAP_HEIGHT - 16], ms: 130, ease: UP }, { to: [0], ms: ground - 130, ease: DOWN }]);
    this.play('spin', [{ to: [-9], ms: 170 }, { to: [0], ms: ground - 170 }]);
    this.retreat((by) => [{ by, ms: ground + 70, from: speed, to: 0 }]);
    this.touchDown(ground, 'idle');
  }

  /** Nobody has said a word: his nose hits it, and in two hops he is back for a new run-up. */
  private bump(): void {
    const [back, hop, pause] = [960, 270, 40];
    this.pose('idle');
    this.mood('hurt');
    this.play('spin', [{ to: [-13], ms: 110, ease: UP }, { to: [5], ms: 160 }, { to: [0], ms: 160 }]);
    this.play('obstacle-body', [-8, 5, 0].map((deg, i) => ({ to: [0, 0, deg, 1, 1], ms: i ? 140 : 90 })));
    this.shake(6, 220);
    this.burst('star', 4, 50, -70, 70, 40);
    this.later(750, () => this.mood('open'));

    const arc: readonly Step[] = [{ to: [-36], ms: hop / 2, ease: UP }, { to: [0], ms: hop / 2, ease: DOWN }];
    this.play('lift', [...arc, { to: [0], ms: pause }, ...arc], back);
    const stretch: readonly Step[] = [{ to: [0.95, 1.07], ms: 120 }, { to: [1, 1], ms: hop - 160 }, { to: [1.16, 0.82], ms: 80 }];
    this.play('squash', [{ to: [1.14, 0.82], ms: 80 }, ...stretch, ...stretch, { to: [0.97, 1.04], ms: 90 }, { to: [1, 1], ms: 100 }], back - 80);
    const recoil: Stretch = { by: -14, ms: 200, from: -160, to: 0 };
    this.retreat((by) => {
      const leap: Stretch = { by: (by + 14) / 2, ms: hop, from: 0, to: 0 };
      return [recoil, change(0, 0, back - recoil.ms), leap, change(0, 0, pause), leap];
    });
    [back, back + hop + pause].forEach((ms) => this.later(ms, () => this.dust(3)));
  }

  /** The road rushes on and leaves the obstacle behind. Whoever wants little motion sees it fade instead. */
  private pass(road: readonly Stretch[]): void {
    if (this.calm) this.vanish(CRUISE);
    else this.world.go(road);
  }

  /** The road runs backwards until the obstacle is out of sight: there is room for a new run-up, or for the next word. */
  private retreat(plan: (by: number) => readonly Stretch[]): void {
    if (this.calm) this.vanish(0);
    else this.world.go(plan(this.world.now().distance - this.far));
  }

  private vanish(pace: number): void {
    this.world.go([change(this.world.now().speed, pace, 300)]);
    (['obstacle-body', 'sign', 'light'] as const).forEach((part) => this.play(part, [{ to: faded(part), ms: 200 }]));
  }

  /** Lands `ms` from now. */
  private touchDown(ms: number, pose: Pose = 'run'): void {
    this.play('squash', LANDING, ms);
    this.play('shadow', [{ to: [1], ms: ms - 140, ease: DOWN }], 140);
    this.later(ms - REACH_MS, () => this.pose(pose));
    this.later(ms, () => this.dust(6));
  }

  /** Called back to the ground in the middle of something. */
  private comeDown(): void {
    const [height = 0] = this.valueOf('lift');
    if (this.valueOf('spin')[0] !== 0) this.play('spin', [{ to: [0], ms: 160 }]);
    if (height > -1) return;
    this.play('lift', [{ to: [0], ms: 240, ease: DOWN }]);
    this.play('squash', LANDING, 240);
    this.play('shadow', [{ to: [1], ms: 240, ease: DOWN }]);
  }

  /** From lying or sitting he gets up with a bounce: the picture changes at its lowest point. Returns when that is. */
  private getUp(pose: Pose): number {
    const now = this.root.dataset.pose;
    if (now !== 'dizzy' && now !== 'sleep') {
      this.pose(pose);
      return 0;
    }
    this.play('squash', [{ to: [1.2, 0.68], ms: STOOP_MS }, { to: [0.91, 1.15], ms: 140 }, { to: [1, 1], ms: 170 }]);
    this.later(STOOP_MS, () => this.pose(pose));
    return STOOP_MS;
  }

  /** Runs the steps after each other, starting from wherever the part is right now. `after`: it stays there this long first. */
  private play(part: Part, steps: readonly Step[], after = 0): void {
    const now = clock();
    const from = this.valueOf(part);
    const all = after > 0 ? [{ to: from, ms: after }, ...steps] : steps;
    const total = lasting(all);
    let at = 0;
    const frames = all.map((step, i) => {
      at += step.ms;
      return { ...LOOK[part](step.to), offset: i === all.length - 1 ? 1 : at / total, easing: css(all[i + 1]?.ease ?? SMOOTH) };
    });
    const animation = playFrom(now, this.parts[part], [{ ...LOOK[part](from), offset: 0, easing: css(all[0]?.ease ?? SMOOTH) }, ...frames], { duration: total, fill: 'forwards' });
    const last = all.at(-1)!.to;
    if (last.every((v, i) => v === REST[part][i])) animation.onfinish = () => this.reset(part);
    this.tracks.get(part)?.animation.cancel();
    this.tracks.set(part, { from, steps: all, since: now, animation });
  }

  private valueOf(part: Part): readonly number[] {
    const track = this.tracks.get(part);
    if (!track) return REST[part];
    const value = valueAt(track.from, track.steps, clock() - track.since);
    return part === 'spin' ? value.map((deg) => deg % 360) : value;
  }

  /** Back to how the stage was drawn. */
  private reset(part: Part): void {
    this.tracks.get(part)?.animation.cancel();
    this.tracks.delete(part);
  }

  private shake(units: number, ms: number, after = 0): void {
    if (this.calm) return;
    const steps = Array.from({ length: 6 }, (_, i) => {
      const k = units * (1 - i / 6) * (i % 2 ? -1 : 1);
      return { to: [k, k * -0.6], ms: i === 0 ? 1 : ms / 6 };
    });
    this.play('camera', [...steps, { to: [0, 0], ms: ms / 6 }], after);
  }

  private dust(count: number): void {
    this.burst('puff', count, -4, -4, 68, 24);
  }

  /** (x, y) in units from the cat's feet. `grip`: how much of the road's way the pieces go along with. */
  private burst(look: Bit, count: number, x: number, y: number, spread: number, rise: number, grip = 1): void {
    const amount = this.calm ? Math.min(3, count) : count;
    scatter(this.bits, { look, count: amount, x, y, spread, rise, drift: (ms) => this.world.ahead(ms) * grip });
  }

  private later(ms: number, act: () => void): void {
    this.timers = [...this.timers, window.setTimeout(act, ms)];
  }

  private stopTimers(): void {
    this.timers.forEach((t) => window.clearTimeout(t));
    this.timers = [];
  }

  private find(name: string): HTMLElement {
    const el = this.root.querySelector<HTMLElement>(`[data-part="${name}"]`);
    if (!el) throw new Error(`the stage has no ${name}`);
    return el;
  }
}
