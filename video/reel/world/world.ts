import { Color, Fog, Group, Scene } from 'three';
import { growth, type Growth } from './growth';
import { meadow, WIND } from './grass';
import { ground, groundAt, mountains } from './land';
import { Dome, GOLDEN, type Weather } from './sky';
import { yurt } from './yurt';

/** The world of the game, in the round. */
export class World {
  readonly scene = new Scene();
  private readonly dome = new Dome();
  private readonly growth: Growth = growth();

  constructor() {
    const camp = new Group();
    for (const [x, z, size, turn] of [[-3.6, -9.5, 1.05, 0.55], [5.2, -17, 1.15, -0.5], [-9.5, -24, 1.2, 0.3]] as const) {
      const home = yurt();
      home.position.set(x, groundAt(x, z) - 0.02, z);
      home.rotation.y = turn;
      home.scale.setScalar(size);
      camp.add(home);
    }
    this.scene.add(this.dome.mesh, ground(), mountains(), meadow(), this.growth.group, this.growth.clouds, camp);
    this.scene.fog = new Fog(new Color('#ffffff'), 16, 330);
  }

  show(weather: Weather, t: number): void {
    this.dome.show(weather, t);
    (this.scene.fog as Fog).color.set(weather.horizon).lerp(new Color(weather.middle), 0.35);
    WIND.time.value = t;
    // In the golden light the camera lies in the grass beside the road.
    this.growth.part(weather === GOLDEN);
    this.growth.clouds.position.x = t * 0.12;
  }
}
