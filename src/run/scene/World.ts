import { clock, playFrom } from './play';
import { change, framesOf, placeAt, type Place, type Rider, type Stretch } from './road';
import { css } from './track';

/** Units until a painted strip repeats. */
const PERIOD = 760;
/** How far a strip goes while the road goes one unit: the further away, the slower. The clouds have a wind of their own. */
const SHARE: Readonly<Record<string, number>> = { mountains: 0.09, hills: 0.34, meadow: 0.82, road: 1 };
/** After its plan the road keeps the last speed this long, and then again. */
const CRUISE_MS = 30_000;
const STILL = change(0, 0, 1);

const length = (road: readonly Stretch[]): number => road.reduce((sum, s) => sum + s.ms, 0);

/**
 * The painted world and the obstacle that stands in it. Every layer has one animation, made for the whole plan at once: the
 * browser plays it alone, however busy the page is.
 */
export class World {
  private plan: readonly Stretch[] = [STILL];
  private since = 0;
  /** Units the road has covered, and the distance of the obstacle, when the plan began. */
  private covered = 0;
  private distance = 0;
  private playing: readonly Animation[] = [];

  constructor(
    private readonly strips: readonly HTMLElement[],
    private readonly obstacle: HTMLElement,
  ) {}

  /** How far the obstacle is from the cat, and how fast the road runs. */
  now(): { readonly distance: number; readonly speed: number } {
    const { at, speed } = this.place();
    return { distance: this.distance - at, speed };
  }

  /** Units the road will have covered `ms` from now. */
  ahead(ms: number): number {
    return this.place(ms).at - this.place().at;
  }

  /** From now on the road goes like this, and then on at its last speed. `distance`: the obstacle is put there first. */
  go(plan: readonly Stretch[], distance: number = this.now().distance): void {
    const now = clock();
    this.covered += this.place().at;
    this.distance = distance;
    this.since = now;
    const last = plan.at(-1)?.to ?? 0;
    this.plan = last === 0 ? [...plan, STILL] : [...plan, change(last, last, CRUISE_MS)];

    const before = this.playing;
    const obstacle = this.play(now, this.obstacle, { start: distance, factor: -1 });
    if (last !== 0) obstacle.onfinish = () => this.go([change(last, last, 1)]);
    this.playing = [obstacle, ...this.strips.map((strip) => this.play(now, strip, this.riderOf(strip)))];
    before.forEach((a) => a.cancel());
  }

  destroy(): void {
    this.playing.forEach((a) => a.cancel());
    this.playing = [];
  }

  private place(later = 0): Place {
    return placeAt(this.plan, clock() - this.since + later);
  }

  private riderOf(strip: HTMLElement): Rider {
    const share = SHARE[strip.dataset.strip ?? ''] ?? 0;
    return { start: -((((this.covered * share) % PERIOD) + PERIOD) % PERIOD), factor: -share, period: PERIOD };
  }

  private play(now: number, el: HTMLElement, rider: Rider): Animation {
    const frames = framesOf(this.plan, rider).map(({ x, offset, ease }) => ({ transform: `translateX(${x.toFixed(3)}px)`, offset, easing: css(ease) }));
    return playFrom(now, el, frames, { duration: length(this.plan), fill: 'forwards' });
  }
}
