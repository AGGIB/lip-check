import { CanvasTexture, Group, LinearFilter, MeshBasicMaterial, PerspectiveCamera, Quaternion, SphereGeometry, Vector3, Mesh, type Texture } from 'three';
import { Cat } from '../cat/rig';
import { onFace } from '../cat/shape';
import { clamp, go, inQuad, lerp, outBack, outCubic, outElastic, ramp, sway } from '../engine/motion';
import type { Vec3 } from '../engine/sdf';
import { Studio, type Lamp, type Shot, type Sky } from '../engine/studio';
import { coin, GOLD, letter, lettersInRow, rowOf, tag, Word } from '../props/letters';
import { dropGeometry, sink, water } from '../props/sink';
import { Flag, petals, phone, PHONE as PHONE_SIZE, puffs, Specks, stars, type Speck } from '../props/things';
import { cone, plaster, umbrella } from '../props/vet';
import { BLOW, whale } from '../props/whale';
import { lampsOf, MORNING, skyOf, type Weather } from '../world/sky';
import { World } from '../world/world';
import { WIND } from '../world/grass';
import { actAt, flightAt } from './acting';
import { aim } from './cameras';
import { END, FLIGHT, FPS, LESSON, PHONE, SINK, VET, WHALE } from './cues';
import { dripping, dustRing, flurry, fountain, mount, spotAt, thrown } from './stagecraft';
import { playGold, playWord } from './words';

const HEAD: Vec3 = [0, 1.1, 0];
const SINK_SIZE = 0.82;
const BROLLY_SIZE = 1.14;
/** Where the lamps of the morning stand. */
const [SUN, RIM] = [MORNING.sun.clone().normalize(), MORNING.rim.clone().normalize()];
const PETALS = ['#e8322f', '#ff8a2b', '#ffc93a', '#f27ba0', '#fffaf0'];
const WHALE_AT: Vec3 = [0, 0, -1.3];
/** Pixels at the top of the phone's glass that the notch needs. */
const STATUS_BAR = 86;
const hide = (...things: readonly { visible: boolean }[]): void => things.forEach((t) => (t.visible = false));

/** The whole film: `at(t)` puts every actor and thing where it is at that moment. */
export class Story {
  private readonly world = new World();
  private readonly cat: Cat;
  private readonly camera = new PerspectiveCamera(30, 9 / 16, 0.1, 900);
  private readonly basin = sink();
  private readonly cone = cone();
  private readonly brolly = umbrella();
  private readonly whale = whale();
  private readonly flag = new Flag(['скажи', 'нормально']);
  private readonly plaster = plaster();
  private readonly phone: Group;
  private readonly glass: CanvasTexture;
  private readonly words = { think: new Word('TH', 'S', 'INK'), wet: new Word('W', 'V', 'ET'), veil: new Word('VEIL', 'WHALE', '') };
  private readonly gold = [...'THINK'].map((s) => letter(s, GOLD, 0.3));
  /** The sound itself, coming out of his mouth. */
  private readonly breath = Array.from({ length: 6 }, () => {
    const [pair, letters] = [new Group(), lettersInRow('TH', '#ffffff', 0.35)];
    letters.forEach((l) => (l.mesh.castShadow = false));
    pair.add(...letters.map((l) => l.mesh));
    return pair;
  });
  private readonly tag = tag('SINK');
  private readonly coin = coin('TH');
  private readonly dust = puffs(80);
  private readonly petals = petals(150);
  private readonly drops: Specks;
  private readonly stars = stars(48);
  /** Nobody sees them, but they keep both lamps off the cat. */
  private readonly cloaks: readonly [Mesh, Mesh];
  private readonly lights = new Map<Weather, { readonly sky: Sky; readonly lamps: readonly Lamp[]; readonly mirror: Texture }>();

  constructor(private readonly studio: Studio, private readonly footage: readonly CanvasImageSource[], hairs = 18) {
    this.cat = new Cat({ cell: 0.013, fur: 0.035, layers: hairs });
    const canvas = document.createElement('canvas');
    [canvas.width, canvas.height] = [640, 1386];
    this.glass = new CanvasTexture(canvas);
    [this.glass.generateMipmaps, this.glass.minFilter] = [false, LinearFilter];
    this.phone = phone(this.glass);
    this.drops = new Specks(dropGeometry(), water(0.3), 160);
    this.drops.mesh.castShadow = false;
    const cloak = (): Mesh => {
      const mesh = new Mesh(new SphereGeometry(1, 32, 16), new MeshBasicMaterial({ colorWrite: false, depthWrite: false }));
      [mesh.castShadow, mesh.frustumCulled] = [true, false];
      return mesh;
    };
    this.cloaks = [cloak(), cloak()];
    const words = Object.values(this.words).map((w) => w.group);
    this.world.scene.add(this.cat.group, this.basin, this.cone, this.brolly.group, this.whale.group, this.flag.group, this.plaster, this.phone, ...words, ...this.gold.map((l) => l.mesh), ...this.breath, this.tag, this.coin, this.dust.mesh, this.petals.mesh, this.drops.mesh, this.stars.mesh, ...this.cloaks);
    this.world.scene.environmentIntensity = 0.8;
  }

  private light(weather: Weather): { readonly sky: Sky; readonly lamps: readonly Lamp[]; readonly mirror: Texture } {
    const known = this.lights.get(weather);
    if (known) return known;
    const sky = skyOf(weather);
    const made = { sky, lamps: lampsOf(weather), mirror: this.studio.mirror(sky) };
    this.lights.set(weather, made);
    return made;
  }

  at(t: number): Shot {
    const { world, cat, camera } = this;
    const view = aim(camera, t);
    world.show(view.weather, t);
    cat.pose(actAt(t, PHONE_SIZE.height));
    cat.group.visible = true;
    cat.group.updateMatrixWorld(true);
    hide(this.basin, this.cone, this.brolly.group, this.whale.group, this.flag.group, this.plaster, this.phone, ...this.cloaks, ...Object.values(this.words).map((w) => w.group), ...this.gold.map((l) => l.mesh), ...this.breath, this.tag, this.coin);
    WIND.blast.value.set(0, 0, 0, 0);
    const specks = { dust: [] as Speck[], petals: [] as Speck[], drops: [] as Speck[], stars: [] as Speck[] };

    if (t < VET.from) this.sinkScene(t, specks);
    else if (t < WHALE.from) this.vetScene(t, specks);
    else if (t < LESSON.from) this.whaleScene(t, specks);
    else if (t < FLIGHT.from) this.lessonScene(t, specks);
    else if (t < PHONE.from) this.flightScene(t, specks);
    else if (t < END.from) this.phoneScene(t, specks);
    else this.endScene(t);

    this.dust.show(specks.dust);
    this.petals.show(specks.petals);
    this.drops.show(specks.drops);
    this.stars.show(specks.stars);
    const { sky, lamps, mirror } = this.light(view.weather);
    world.scene.environment = mirror;
    return { scene: world.scene, camera, lamps, sky, stage: { center: new Vector3(...view.stage.center), radius: view.stage.radius }, lens: view.lens, focus: view.focus };
  }

  /** Where the word hangs, seen from the camera as it was before anything shook it. */
  private pin(t: number, hit: number, px: number, py: number, depth: number): ReturnType<typeof spotAt> {
    const still = new PerspectiveCamera(30, 9 / 16, 0.1, 900);
    aim(still, Math.min(t, hit), true);
    return spotAt(still, px, py, depth);
  }

  /** Something between the lamps and the cat, `far` away and at most `wide`. */
  private shade(near: number, far: number, wide: number, over: Vec3, lamps: readonly Vector3[] = [SUN, RIM]): void {
    lamps.forEach((from, i) => {
      const cloak = this.cloaks[i]!;
      cloak.visible = near > 0;
      cloak.position.set(...over).addScaledVector(from, far);
      cloak.scale.setScalar(lerp(0.15, wide, near));
    });
  }

  private wearSink(t: number, hit: number): void {
    const { basin } = this;
    basin.visible = true;
    const wobble = sway(t - hit, 3.2, 0.34);
    mount(basin, this.cat.joints.head.matrixWorld, [0, 0.845, 0.0], [0.13 + 0.1 * sway(t - hit, 2.6, 0.3), 0.16, 0.05 + 0.2 * wobble], SINK_SIZE);
  }

  private wearCone(t: number, hit: number): void {
    this.cone.visible = true;
    const snap = t < hit ? 1.62 : 1 + 0.62 * Math.exp(-(t - hit) / 0.05) + 0.1 * sway(t - hit, 5.2, 0.2);
    mount(this.cone, this.cat.joints.chest.matrixWorld, [0, HEAD[1] - 0.8 - 0.02, 0.03], [0.72 + 0.1 * sway(t - hit, 4.4, 0.24), 0, 0.05 * sway(t - hit, 5, 0.3)], snap);
  }

  private rimDrop(t: number, times: readonly number[], floor: number, forward: number): readonly Speck[] {
    const from = new Vector3(0.02, 0.36, 0.56).applyMatrix4(this.basin.matrixWorld);
    from.z += forward;
    return times.flatMap((at) => dripping(t, at, from, floor));
  }

  private sinkScene(t: number, specks: { dust: Speck[]; petals: Speck[]; drops: Speck[] }): void {
    const { hit } = SINK;
    const depth = 11.2;
    playWord(this.words.think, t, { from: -1, slip: SINK.slip, hit }, this.pin(t, hit, 540, 585, depth), 800, 4);
    const { basin } = this;
    if (t < hit) {
      const k = inQuad(ramp(t, hit - 0.46, hit));
      basin.visible = t > hit - 0.46;
      basin.position.set(0.02, lerp(13, 1.95, k), 0.02);
      basin.rotation.set(0.1 + 0.5 * (1 - k), 0.16, 0.9 * (1 - k));
      basin.scale.setScalar(SINK_SIZE);
      return;
    }
    this.wearSink(t, hit);
    basin.updateMatrixWorld(true);
    specks.dust.push(...dustRing(t - hit, [0, 0, 0], 1.55, 0.5, 3));
    specks.petals.push(...flurry(t - hit, [0, 0.5, -0.4], 2.4, 1.5, PETALS, 12, 34));
    specks.drops.push(...this.rimDrop(t, SINK.drips, 1.33, 0.02));
    WIND.blast.value.set(0, 0, t - hit, 0.5);
  }

  private vetScene(t: number, specks: { dust: Speck[]; petals: Speck[]; drops: Speck[] }): void {
    const { from, slip, hit } = VET;
    playWord(this.words.wet, t, { from: from + 0.02, slip, hit }, this.pin(Math.min(t, VET.panic), hit, 540, 330, 11), 620, 9);
    this.wearSink(t, 0);
    this.basin.updateMatrixWorld(true);
    if (t > hit - 0.3 && t < hit) {
      this.wearCone(t, hit);
      this.cone.position.y += 9 * (1 - inQuad(ramp(t, hit - 0.3, hit)));
    }
    if (t < hit) return;
    this.wearCone(t, hit);
    specks.dust.push(...dustRing(t - hit, [0, 0, 0], 1.2, 0.34, 6, 14));
    specks.drops.push(...this.rimDrop(t, VET.drips, 1.02, 0.12));
    WIND.blast.value.set(0, 0, t - hit, 0.25);
  }

  private whaleScene(t: number, specks: { dust: Speck[]; petals: Speck[]; drops: Speck[] }): void {
    const { from, slip, shadow, hit, spout, flag } = WHALE;
    playWord(this.words.veil, t, { from: from + 0.02, slip, hit }, this.pin(t, hit, 540, 320, 13), 800, 15);
    this.dropWhale(t);
    if (t < hit) {
      this.wearSink(t, 0);
      this.wearCone(t, 0);
      // The shade of what is coming: small and faint first, then everywhere.
      this.shade(go(t, shadow, hit - 0.12, (k) => k ** 1.5), 9, 4.6, [0, 0, -0.4]);
      this.holdBrolly(t);
      return;
    }
    const age = t - hit;
    this.knockOff(age);
    specks.dust.push(...dustRing(age, [0, 0, 0.6], 5.2, 1.35, 21, 30), ...dustRing(age - 0.06, [0, 0, 1.2], 3.8, 0.8, 22, 22));
    // None of them may cross what is written on the flag.
    const free = t < flag ? 0 : 1;
    specks.petals.push(...flurry(age, [0, 0.6, 0.8], 5.4, 4.6, PETALS, 31, 130).filter(({ at: [x, y, z] }) => !free || z < 1.4 || Math.abs(x) > 1.15 || y < 0.7 || y > 3));
    const blow = new Vector3(...BLOW).applyMatrix4(this.whale.group.matrixWorld);
    specks.drops.push(...fountain(t, spout, spout + 0.75, blow, 9.4, 120));
    WIND.blast.value.set(0, 0, age, 1.6);
    this.raiseFlag(t);
  }

  /** Out of the sky, flat as a pancake, then a jelly that opens its eyes. */
  private dropWhale(t: number): void {
    const { hit, grin, flag } = WHALE;
    const { group, lids } = this.whale;
    const falling = ramp(t, hit - 0.34, hit);
    if (falling <= 0) return;
    group.visible = true;
    const age = t - hit;
    const flat = age < 0 ? 1.12 : 1 - 0.36 * Math.exp(-age / 0.17) * Math.cos(age * 2 * Math.PI * 2.7) + 0.012 * Math.sin(t * 3);
    const wide = 1 / Math.sqrt(flat);
    group.position.set(WHALE_AT[0], age < 0 ? lerp(24, 0.1, inQuad(falling)) : -0.05, WHALE_AT[2]);
    group.rotation.set(age < 0 ? 0.06 : 0, 0.09, 0.05 * sway(age, 2.2, 0.35));
    group.scale.set(wide, flat, wide);
    const shut = 1 - go(t, grin - 0.12, grin + 0.06, outBack) + Math.max(0, 1 - Math.abs(t - flag - 0.42) / 0.09);
    for (const lid of lids) {
      lid.visible = shut > 0.03;
      lid.scale.set(1, clamp(shut, 0.02, 1), 1);
    }
    group.updateMatrixWorld(true);
  }

  private holdBrolly(t: number): void {
    const { umbrella: opens } = WHALE;
    if (t <= opens - 0.14) return;
    const { group, roof } = this.brolly;
    group.visible = true;
    const hand = new Vector3(-0.73, 0.93, 0.1).sub(new Vector3(-0.64, 0.925, 0.02)).applyMatrix4(this.cat.joints.handR.matrixWorld);
    group.position.copy(hand);
    group.rotation.set(0.06, 0, 0.3 + 0.12 * sway(t - opens, 3, 0.25));
    group.scale.setScalar(BROLLY_SIZE * go(t, opens - 0.14, opens, outBack));
    const open = t < opens ? 0.16 : lerp(0.16, 1, outElastic(ramp(t, opens, opens + 0.55)));
    roof.scale.set(open, lerp(1.35, 1, clamp(open)), open);
    roof.position.y = -0.28 * (1 - clamp(open));
  }

  /** What he was wearing flies off to both sides. */
  private knockOff(age: number): void {
    this.basin.visible = true;
    this.basin.scale.setScalar(SINK_SIZE);
    thrown(this.basin, age, new Vector3(0.3, 1.6, 1.4), [1.55, 5.2, 1.35], 0.42, new Quaternion(), [2.55, 0.5, 0.25], 1);
    this.cone.visible = true;
    this.cone.scale.setScalar(0.92);
    thrown(this.cone, age, new Vector3(-0.3, 1.2, 1.4), [-1.75, 4.6, 1.5], 0.98, new Quaternion(), [1.75, -0.5, 0.3], 1);
    this.brolly.group.visible = age < 1.6;
    this.brolly.group.scale.setScalar(BROLLY_SIZE);
    this.brolly.roof.scale.setScalar(1);
    this.brolly.roof.position.y = 0;
    this.brolly.group.position.set(-0.9 - 0.9 * age, 1.6 + 6.2 * age - 1.7 * age * age, 1.7 + 0.4 * age);
    this.brolly.group.rotation.set(0.5 * Math.sin(age * 4), age * 7, 0.6 * Math.sin(age * 3.1));
  }

  private raiseFlag(t: number): void {
    const { flag } = WHALE;
    if (t <= flag - 0.02) return;
    const { group: pole } = this.flag;
    pole.visible = true;
    const hand = new Vector3(-0.09, 0, 0.05).applyMatrix4(this.cat.joints.handR.matrixWorld);
    pole.position.copy(hand);
    const wave = 0.13 * Math.sin((t - flag) * 9) * go(t, flag + 0.25, flag + 0.4) * (1 - 0.75 * go(t, flag + 0.5, flag + 0.9));
    pole.rotation.set(0.05, 0.08, 0.1 - wave + 1.3 * (1 - go(t, flag, flag + 0.3, outBack)));
    pole.scale.setScalar(0.92 * go(t, flag, flag + 0.2, outBack));
    this.flag.wave(t, 1 - 0.45 * go(t, flag + 0.4, flag + 0.9));
  }

  /** The plaster lies on his cheek. */
  private patch(): void {
    const [x, y] = [-0.415, 1.265];
    const [here, right, above] = [onFace(x, y), onFace(x + 0.03, y), onFace(x, y + 0.03)].map((p) => new Vector3(...p)) as [Vector3, Vector3, Vector3];
    const out = right.sub(here).cross(above.sub(here)).normalize();
    here.addScaledVector(out, 0.03);
    this.plaster.visible = true;
    mount(this.plaster, this.cat.joints.head.matrixWorld, [here.x - HEAD[0], here.y - HEAD[1], here.z - HEAD[2]], [-Math.asin(out.y), Math.atan2(out.x, out.z), 0], 1);
  }

  private lessonScene(t: number, specks: { petals: Speck[]; stars: Speck[]; dust: Speck[] }): void {
    const { hiss, gold } = LESSON;
    this.patch();
    // The breath between tongue and teeth, letter by letter.
    const mouth = new Vector3(0, 1.16 - HEAD[1], 0.56).applyMatrix4(this.cat.joints.head.matrixWorld);
    this.breath.forEach((pair, i) => {
      const age = t - lerp(hiss[0], hiss[1] - 0.08, i / (this.breath.length - 1));
      const k = clamp(age / 0.75);
      pair.visible = age > 0 && k < 1;
      const side = (i % 2 ? 1 : -1) * (0.62 + 0.13 * i);
      pair.position.set(mouth.x + side * outCubic(k), mouth.y - 0.12 * k + (0.35 - 0.16 * (i % 3)) * k * k, mouth.z + 1.15 * k);
      pair.rotation.set(0, -0.25 * side, side * 0.35 * k + 0.12 * Math.sin(age * 14));
      pair.scale.setScalar(Math.max(0.001, lerp(0.07, 0.26, outCubic(k)) * (1 - ramp(k, 0.72, 1) ** 2)));
    });
    if (t < gold - 0.01) return;
    playGold(this.gold, rowOf(this.gold.map((l) => l.width)), t, gold, this.pin(LESSON.gold + 0.5, 99, 540, 345, 7.2), 800);
    const spot = spotAt(this.camera, 540, 345, 7);
    for (let i = 0; i < 14; i += 1) {
      const age = t - gold - 0.04 * i;
      const k = clamp(age / 0.6);
      const [x, y] = [120 + ((i * 397) % 840), 190 + ((i * 211) % 330)];
      const p = spotAt(this.camera, x, y, 6.9);
      specks.stars.push({ at: [p.at.x, p.at.y, p.at.z], size: (0.34 + 0.22 * ((i * 0.618) % 1)) * Math.sin(k * Math.PI) * (300 / spot.pixelsPerUnit), turn: [0, 0, 0.4 * k] });
    }
    specks.petals.push(...flurry(t - gold, [0, 0.9, -1.4], 2.4, 1.7, PETALS, 51, 34));
  }

  private flightScene(t: number, specks: { petals: Speck[]; stars: Speck[]; dust: Speck[] }): void {
    this.patch();
    const { basin } = this;
    basin.visible = true;
    basin.position.set(0.02, -0.02, 0.05);
    basin.rotation.set(0, 0.32, 0);
    basin.scale.setScalar(0.95);
    const { leap, coin: taken, land } = FLIGHT;
    const [from] = flightAt(leap);
    this.tag.visible = true;
    this.tag.position.set(0.02, 1.36 + 0.03 * Math.sin(t * 3), 0.1);
    this.tag.scale.setScalar(0.24);
    this.tag.rotation.set(0, 0, 0.03 * Math.sin(t * 2.2));
    // The coin of the sound hangs where his paws come by.
    const [cx, cy, cz] = [flightAt(taken)[0] + 0.86, flightAt(taken)[1] - 0.12, 0.34];
    const since = t - taken;
    this.coin.visible = since < 0.16;
    this.coin.position.set(cx, cy + 0.04 * Math.sin(t * 3.4) + 0.5 * Math.max(0, since), cz);
    this.coin.rotation.set(0, 0.5 * Math.sin(t * 2.6) + 14 * Math.max(0, since), 0);
    this.coin.scale.setScalar(1.15 * (since < 0 ? 1 : Math.max(0.001, (1 + 2.4 * since) * (1 - ramp(since, 0.06, 0.16)))));
    if (since > 0 && since < 0.6)
      for (let i = 0; i < 9; i += 1) {
        const a = (i / 9) * 2 * Math.PI + 0.3;
        const out = 0.85 * outCubic(since / 0.6);
        specks.stars.push({ at: [cx + Math.cos(a) * out, cy + Math.sin(a) * out, cz + 0.2], size: 0.55 * Math.sin(clamp(since / 0.6) * Math.PI) * (i % 2 ? 0.7 : 1), turn: [0, 0, a] });
      }
    specks.dust.push(...dustRing(t - leap, [from, 0, 0.1], 1.1, 0.42, 61), ...dustRing(t - land, [flightAt(land)[0], 0, 0.1], 1.4, 0.5, 62));
    // A tail of stars behind him, slower than he is.
    for (let i = 0; i < 30; i += 1) {
      const born = leap + 0.05 + (land - leap - 0.1) * (i / 30);
      const age = t - born;
      if (age < 0 || age > 0.95) continue;
      const [x, y, z] = flightAt(born);
      const [a, b, c] = [((i * 0.618) % 1) - 0.5, ((i * 0.382) % 1) - 0.5, (i * 0.27) % 1];
      specks.stars.push({ at: [x - 0.75 + a * 0.8, y + b * 1.25 - 0.3 * age, z - 0.35 + 0.5 * c], size: 0.6 * Math.sin(clamp(age / 0.95) * Math.PI) * (0.55 + 0.7 * c), turn: [0, 0, 0.7 * age] });
    }
    specks.petals.push(...flurry(t - leap - 0.02, [from + 0.2, 0.35, -0.3], 2.4, 2.2, PETALS, 71, 60));
  }

  private phoneScene(t: number, specks: { dust: Speck[]; stars: Speck[] }): void {
    const { from } = PHONE;
    this.patch();
    const drop = ramp(t, from - 0.05, from + 0.18);
    const age = t - from - 0.18;
    this.cat.group.visible = t > from + 0.24;
    this.plaster.visible = this.cat.group.visible;
    this.phone.visible = true;
    this.phone.position.set(0, lerp(7, 0, inQuad(drop)), 0);
    this.phone.scale.set(1, age < 0 ? 1.04 : 1 - 0.07 * Math.exp(-age / 0.14) * Math.cos(age * 2 * Math.PI * 3.6), 1);
    this.phone.rotation.set(-0.035, 0, 0.03 * sway(age, 2.6, 0.24));
    specks.dust.push(...dustRing(age, [0, 0, 0.2], 1.9, 0.5, 81));
    WIND.blast.value.set(0, 0, Math.max(0, age), 0.4);
    const frame = this.footage[Math.max(0, Math.min(this.footage.length - 1, Math.round((t - from) * FPS)))];
    if (frame) {
      const canvas = this.glass.image as HTMLCanvasElement;
      const pen = canvas.getContext('2d')!;
      // The page begins under the status bar, whose colour is that of its first row.
      pen.drawImage(frame, 0, 0, canvas.width, 1, 0, 0, canvas.width, STATUS_BAR + 1);
      pen.drawImage(frame, 0, STATUS_BAR, canvas.width, canvas.height);
      this.glass.needsUpdate = true;
    }
  }

  private endScene(t: number): void {
    this.patch();
    const { notice } = END;
    this.shade(go(t, notice, notice + 0.85, (k) => k ** 1.3), 7, 1.15, [0, 1.1, 0], [SUN]);
  }
}

