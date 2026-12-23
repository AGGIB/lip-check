import type { Mood } from '../art/catParts';
import { blendMouth, CLOSED_MOUTH, mouthPaths, type CatMouth } from '../catMouth';
import type { OutcomeKind } from '../runState';
import type { ObstacleId } from '../runWords';

/** Distances from the cat's middle to the middle of the obstacle. One unit is one pixel of a 390 px wide phone, see Scene. */
const FAR = 440;
const WAITING = 184;
const TOUCHING = 132;
const PASSED = -300;
/** Units per second at pace 1. */
const ROAD_SPEED = 100;
const ARRIVE_MS = 1500;
const LEAP_HEIGHT = 126;

/** How long the stage needs to play each ending before the next approach. */
export const SETTLE_MS: Readonly<Record<OutcomeKind, number>> = { fly: 980, clip: 1250, crash: 2100, again: 1150, late: 1700 };

/** The word on the obstacle hangs a little askew. */
const SIGN_AT = 'translateX(-50%) rotate(-3deg)';

const EASE_OUT = 'cubic-bezier(0.16, 0.84, 0.3, 1)';
const EASE_IN = 'cubic-bezier(0.5, 0, 0.9, 0.55)';
const BACK = 'cubic-bezier(0.34, 1.56, 0.64, 1)';

export type Pose = 'run' | 'idle' | 'sleep' | 'air' | 'dizzy';
type Part = 'cat' | 'shadow' | 'lift' | 'spin' | 'squash' | 'head' | 'obstacle' | 'obstacle-body' | 'sign' | 'light' | 'camera' | 'bits' | 'cloud';
const PARTS: readonly Part[] = ['cat', 'shadow', 'lift', 'spin', 'squash', 'head', 'obstacle', 'obstacle-body', 'sign', 'light', 'camera', 'bits', 'cloud'];

/** What flies off an obstacle when the cat goes through it. */
type Bit = 'star' | 'puff' | 'drop' | 'goo' | 'juice' | 'button' | 'sand' | 'scrap' | 'grape';
const DEBRIS: Readonly<Record<ObstacleId, Bit>> = { sink: 'drop', vest: 'button', wet: 'drop', sick: 'goo', veal: 'juice', west: 'sand', tin: 'scrap', vine: 'grape', whale: 'drop' };

const STRIP_SPEED: Readonly<Record<string, number>> = { clouds: 5, mountains: 9, hills: 34, meadow: 82, road: ROAD_SPEED };
const STRIP_WIDTH = 760;

const AT_REST: ReadonlySet<string> = new Set(['none', 'matrix(1, 0, 0, 1, 0, 0)']);

interface Step {
  readonly to: string;
  readonly ms: number;
  readonly ease?: string;
}

const y = (units: number): string => `translateY(${units}px)`;
const turn = (deg: number): string => `rotate(${deg}deg)`;
const size = (sx: number, sy: number): string => `scale(${sx}, ${sy})`;

/**
 * Plays the run on the stage. Everything that moves is a transform on a layer of its own and runs on the compositor: face
 * tracking keeps the main thread busy for a part of every frame, and the cat must not stutter because of it.
 */
export class SceneMotion {
  private readonly parts: Readonly<Record<Part, HTMLElement>>;
  private readonly strips: readonly Animation[];
  private readonly mouthParts: readonly (Element | null)[];
  private readonly calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  private timers: readonly number[] = [];
  private mouth: CatMouth = CLOSED_MOUTH;

  constructor(private readonly root: HTMLElement) {
    this.parts = Object.fromEntries(PARTS.map((name) => [name, this.find(name)])) as Record<Part, HTMLElement>;
    this.mouthParts = ['cavity', 'tongue', 'lip'].map((name) => root.querySelector(`[data-part="${name}"]`));
    this.strips = [...root.querySelectorAll<HTMLElement>('[data-strip]')].flatMap((strip) => {
      const speed = STRIP_SPEED[strip.dataset.strip ?? ''] ?? 0;
      if (this.calm && strip.dataset.strip !== 'road') return [];
      const move = strip.animate([{ transform: 'translateX(0)' }, { transform: 'translateX(-50%)' }], { duration: (STRIP_WIDTH / speed) * 1000, iterations: Infinity });
      move.pause();
      return [move];
    });
  }

  destroy(): void {
    this.stopTimers();
    this.strips.forEach((strip) => strip.cancel());
    PARTS.forEach((name) => this.parts[name].getAnimations().forEach((a) => a.cancel()));
    this.parts.bits.replaceChildren();
  }

  /** The sun is up: he jumps to his feet. */
  wake(): void {
    this.stopTimers();
    this.pose('idle');
    this.mood('open');
    this.move('squash', [{ to: size(1.2, 0.7), ms: 90 }, { to: size(0.92, 1.14), ms: 150 }, { to: size(1, 1), ms: 170 }]);
    this.move('lift', [{ to: y(0), ms: 80 }, { to: y(-42), ms: 170, ease: EASE_OUT }, { to: y(0), ms: 180, ease: EASE_IN }]);
    this.later(430, () => this.burst('puff', 5, 0, -4, 70, 22));
  }

  /** An obstacle comes closer and reaches the cat after `ms`; with null it stops in front of him and waits. */
  approach(ms: number | null): void {
    this.stopTimers();
    this.pose('run');
    this.mood('open');
    this.parts.cat.style.opacity = '';
    this.move('lift', [{ to: y(0), ms: 1 }]);
    this.move('spin', [{ to: turn(0), ms: 1 }]);
    this.move('obstacle-body', [{ to: 'none', ms: 1 }], 1);
    this.move('sign', [{ to: SIGN_AT, ms: 1 }], 1);
    this.move('light', [{ to: size(1, 1), ms: 1 }], 1);
    const stop = ms === null ? WAITING : TOUCHING;
    const time = ms ?? ARRIVE_MS;
    this.setPace(((FAR - stop) * 1000) / time / ROAD_SPEED);
    this.slide(stop, time, { from: FAR, ease: ms === null ? 'cubic-bezier(0.3, 0.5, 0.5, 1)' : 'linear' });
    if (ms !== null) return;
    this.later(time * 0.86, () => {
      this.setPace(0);
      this.pose('idle');
    });
  }

  /** The voice has started: up he goes, and the world holds its breath until the verdict. */
  leap(): void {
    this.stopTimers();
    this.pose('air');
    this.mood('wide');
    this.move('squash', [{ to: size(1.14, 0.8), ms: 60 }, { to: size(0.9, 1.16), ms: 110 }, { to: size(1, 1), ms: 170 }]);
    this.move('lift', [{ to: y(0), ms: 45 }, { to: y(-LEAP_HEIGHT), ms: 290, ease: EASE_OUT }, { to: y(-LEAP_HEIGHT - 8), ms: 900 }]);
    this.shadow(0.55, 300);
    this.slide(TOUCHING + 6, 330, { ease: EASE_OUT, closer: true });
    this.dash(3.4, 300, 0.22);
    this.burst('puff', 5, 0, -6, 60, 24);
  }

  /** Plays how it ended. See SETTLE_MS for how long that takes. */
  settle(kind: OutcomeKind, obstacle: ObstacleId): void {
    this.stopTimers();
    if (kind === 'fly') this.fly();
    else if (kind === 'clip') this.clip();
    else if (kind === 'crash') this.crash(obstacle);
    else if (kind === 'again') this.fallBack();
    else this.bump();
  }

  pose(pose: Pose): void {
    this.root.dataset.pose = pose;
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
    this.parts.head.style.setProperty('--tilt', `${Math.max(-16, Math.min(16, tilt)).toFixed(1)}deg`);
  }

  private fly(): void {
    this.mood('happy');
    this.move('lift', [{ to: y(-LEAP_HEIGHT - 26), ms: 150, ease: EASE_OUT }, { to: y(0), ms: 390, ease: EASE_IN }]);
    this.move('light', [{ to: size(1.7, 1.7), ms: 130, ease: EASE_OUT }, { to: size(0.2, 0.2), ms: 160, ease: EASE_IN }], 0);
    if (!this.calm) this.move('spin', [{ to: turn(360), ms: 500, ease: 'cubic-bezier(0.35, 0.1, 0.4, 1)' }]);
    this.slide(PASSED, 520, { ease: 'cubic-bezier(0.3, 0.2, 0.8, 1)' });
    this.dash(4.2, 470, 1);
    this.burst('star', 9, 20, -170, 130, 40);
    this.later(540, () => this.touchDown());
  }

  private clip(): void {
    this.mood('hurt');
    this.move('lift', [{ to: y(-96), ms: 170, ease: EASE_IN }, { to: y(-132), ms: 150, ease: EASE_OUT }, { to: y(0), ms: 330, ease: EASE_IN }]);
    this.move('spin', [{ to: turn(-20), ms: 170 }, { to: turn(24), ms: 200 }, { to: turn(-8), ms: 180 }, { to: turn(0), ms: 200 }]);
    this.slide(8, 170, { ease: EASE_IN });
    this.dash(1.6, 170, 0.4);
    this.later(170, () => {
      this.move('obstacle-body', [{ to: turn(14), ms: 110 }, { to: turn(-9), ms: 120 }, { to: turn(5), ms: 120 }, { to: turn(0), ms: 120 }]);
      this.shake(5, 180);
      this.burst('star', 4, 20, -110, 70, 40);
      this.slide(PASSED, 620, { ease: 'cubic-bezier(0.4, 0, 0.8, 1)' });
      this.dash(3, 480, 1);
    });
    this.later(655, () => this.touchDown());
    this.later(860, () => this.mood('open'));
  }

  private crash(obstacle: ObstacleId): void {
    this.mood('hurt');
    this.move('lift', [{ to: y(-26), ms: 150, ease: EASE_IN }]);
    this.move('spin', [{ to: turn(26), ms: 150 }]);
    this.move('sign', [{ to: `${SIGN_AT} scale(1.5)`, ms: 150, ease: BACK }], 1);
    this.move('light', [{ to: `translateY(-70px) scale(0.5)`, ms: 420, ease: EASE_OUT }], 0);
    this.slide(30, 150, { ease: EASE_IN });
    this.setPace(0);
    this.later(150, () => {
      this.shake(12, 340);
      this.root.dataset.cloud = 'on';
      this.move('cloud', [{ to: size(0.2, 0.2), ms: 1 }, { to: size(1.12, 1.12), ms: 120, ease: BACK }, { to: size(0.96, 0.96), ms: 260 }, { to: size(1.05, 1.05), ms: 240 }]);
      this.burst(DEBRIS[obstacle], 14, 18, -70, 190, 90);
      this.burst('star', 5, 18, -80, 150, 60);
    });
    // Behind the cloud: the obstacle leaves, he sits down and puts on what is left of it.
    this.later(330, () => {
      this.move('lift', [{ to: y(0), ms: 60 }]);
      this.move('spin', [{ to: turn(0), ms: 60 }]);
      this.pose('dizzy');
      this.move('sign', [{ to: `translate(120px, -260px) rotate(200deg)`, ms: 560, ease: EASE_OUT }], 0);
      this.move('obstacle-body', [{ to: `translate(170px, -300px) rotate(300deg) scale(0.7)`, ms: 620, ease: EASE_OUT }], 0);
      this.shadow(1, 100);
    });
    this.later(760, () => {
      this.root.dataset.cloud = 'off';
      this.move('squash', [{ to: size(1.2, 0.76), ms: 80 }, { to: size(0.95, 1.07), ms: 130 }, { to: size(1, 1), ms: 160 }]);
    });
    this.later(SETTLE_MS.crash - 260, () => this.mood('open'));
  }

  private fallBack(): void {
    this.mood('open');
    this.move('lift', [{ to: y(0), ms: 300, ease: EASE_IN }]);
    this.slide(FAR, 620, { ease: 'cubic-bezier(0.4, 0, 0.6, 1)' });
    this.setPace(0.3);
    this.later(300, () => {
      this.touchDown();
      this.pose('idle');
    });
  }

  private bump(): void {
    this.setPace(0);
    this.pose('idle');
    this.mood('hurt');
    this.move('spin', [{ to: turn(-13), ms: 110, ease: EASE_OUT }, { to: turn(5), ms: 160 }, { to: turn(0), ms: 160 }]);
    this.move('obstacle-body', [{ to: turn(-8), ms: 90 }, { to: turn(5), ms: 140 }, { to: turn(0), ms: 140 }]);
    this.shake(6, 220);
    this.burst('star', 4, 50, -70, 70, 40);
    this.later(750, () => this.mood('open'));
    this.later(900, () => this.slide(FAR, 700, { ease: 'cubic-bezier(0.4, 0, 0.6, 1)' }));
  }

  private touchDown(): void {
    this.pose('run');
    this.shadow(1, 80);
    this.move('squash', [{ to: size(1.22, 0.74), ms: 70 }, { to: size(0.94, 1.08), ms: 100 }, { to: size(1, 1), ms: 130 }]);
    this.burst('puff', 6, -6, -4, 80, 26);
  }

  /** Runs the steps after each other, starting from wherever the element is right now. */
  private move(part: Part, steps: readonly Step[], opacity?: number): void {
    const el = this.parts[part];
    const now = getComputedStyle(el);
    const from = { transform: AT_REST.has(now.transform) ? neutral(steps[0]?.to ?? '') : now.transform, opacity: now.opacity };
    el.getAnimations().forEach((a) => a.cancel());
    const total = steps.reduce((sum, s) => sum + s.ms, 0);
    let at = 0;
    const frames: Keyframe[] = steps.map((s, i) => {
      at += s.ms;
      return { transform: s.to, offset: at / total, easing: steps[i + 1]?.ease ?? 'ease-in-out', ...(opacity === undefined ? {} : { opacity }) };
    });
    el.animate([{ transform: from.transform, easing: steps[0]?.ease ?? 'ease-in-out', ...(opacity === undefined ? {} : { opacity: from.opacity }) }, ...frames], { duration: total, fill: 'forwards' });
  }

  /** Moves the obstacle. With `closer` it never goes away from the cat. */
  private slide(units: number, ms: number, { ease = 'linear', closer = false, from }: { readonly ease?: string; readonly closer?: boolean; readonly from?: number } = {}): void {
    const now = from ?? new DOMMatrix(getComputedStyle(this.parts.obstacle).transform).m41;
    this.parts.obstacle.getAnimations().forEach((a) => a.cancel());
    this.parts.obstacle.animate([{ transform: `translateX(${now}px)` }, { transform: `translateX(${closer ? Math.min(now, units) : units}px)` }], { duration: ms, easing: ease, fill: 'forwards' });
  }

  private shadow(scale: number, ms: number): void {
    this.move('shadow', [{ to: size(scale, scale), ms }]);
  }

  private setPace(pace: number): void {
    this.strips.forEach((strip) => {
      if (pace <= 0) strip.pause();
      else {
        strip.updatePlaybackRate(pace);
        strip.play();
      }
    });
  }

  private dash(pace: number, ms: number, then: number): void {
    this.setPace(this.calm ? 1 : pace);
    this.later(ms, () => this.setPace(then));
  }

  private shake(units: number, ms: number): void {
    if (this.calm) return;
    const steps = Array.from({ length: 6 }, (_, i) => {
      const k = units * (1 - i / 6) * (i % 2 ? -1 : 1);
      return { transform: `translate(${k}px, ${k * -0.6}px)` };
    });
    this.parts.camera.animate([...steps, { transform: 'none' }], { duration: ms });
  }

  /** Small pieces that fly up and fall down. (x, up) in units from the cat's feet. */
  private burst(look: Bit, count: number, x: number, up: number, spread: number, rise: number): void {
    const amount = this.calm ? Math.min(3, count) : count;
    for (let i = 0; i < amount; i += 1) {
      const bit = document.createElement('i');
      bit.className = `bit bit--${look}`;
      this.parts.bits.append(bit);
      const side = (i + 0.5) / amount - 0.5 + (Math.random() - 0.5) * 0.3;
      const [dx, top] = [side * 2 * spread, -rise * (0.5 + Math.random())];
      const spin = side * 520;
      const flight = bit.animate(
        [
          { transform: `translate(${x}px, ${up}px) scale(0.4)`, opacity: 1, easing: EASE_OUT },
          { transform: `translate(${x + dx * 0.6}px, ${up + top}px) rotate(${spin * 0.5}deg) scale(1.1)`, opacity: 1, offset: 0.4, easing: EASE_IN },
          { transform: `translate(${x + dx}px, ${up + top + rise * 1.8}px) rotate(${spin}deg) scale(0.7)`, opacity: 0 },
        ],
        { duration: 520 + Math.random() * 380 },
      );
      flight.onfinish = () => bit.remove();
    }
  }

  private later(ms: number, act: () => void): void {
    this.timers = [...this.timers, window.setTimeout(act, ms)];
  }

  private stopTimers(): void {
    this.timers.forEach((t) => window.clearTimeout(t));
    this.timers = [];
    this.root.dataset.cloud = 'off';
  }

  private find(name: string): HTMLElement {
    const el = this.root.querySelector<HTMLElement>(`[data-part="${name}"]`);
    if (!el) throw new Error(`the stage has no ${name}`);
    return el;
  }
}

/** The same function with no effect, so that the browser blends numbers and not matrices: to a matrix a full turn is no turn. */
function neutral(transform: string): string {
  if (transform.startsWith(SIGN_AT)) return SIGN_AT;
  if (transform.startsWith('rotate')) return 'rotate(0deg)';
  if (transform.startsWith('scale')) return 'scale(1, 1)';
  return transform.startsWith('translateX') ? 'translateX(0px)' : transform.startsWith('translateY') ? 'translateY(0px)' : 'none';
}
