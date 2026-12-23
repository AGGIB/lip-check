import { BufferAttribute, BufferGeometry, Color, Mesh, MeshPhysicalMaterial, type Material, type MeshPhysicalMaterialParameters } from 'three';
import { solid, type Sdf, type Solid, type Vec3 } from './sdf';

export function geometryOf({ positions, normals, index }: Solid): BufferGeometry {
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(positions, 3));
  geometry.setAttribute('normal', new BufferAttribute(normals, 3));
  geometry.setIndex(new BufferAttribute(index, 1));
  return geometry;
}

export function solidMesh(geometry: BufferGeometry, material: Material): Mesh {
  const mesh = new Mesh(geometry, material);
  [mesh.castShadow, mesh.receiveShadow, mesh.frustumCulled] = [true, true, false];
  return mesh;
}

/** A thing modelled as a distance function, ready to stand in the scene. */
export const clay = (shape: Sdf, lo: Vec3, hi: Vec3, cell: number, material: Material): Mesh => solidMesh(geometryOf(solid(shape, lo, hi, cell)), material);

/** Paint of a toy: a colour with a sheen. `wrap` lets light around the edge, for soft things. */
export function paint(color: string, roughness: number, { wrap = 0, ...more }: MeshPhysicalMaterialParameters & { readonly wrap?: number } = {}): MeshPhysicalMaterial {
  const material = new MeshPhysicalMaterial({ color, roughness, ...more });
  if (wrap > 0) material.defines = { ...material.defines, WRAP: wrap.toFixed(3) };
  return material;
}

/** Paints a material by position: `glsl` sees the point as \`p\` and changes \`color\`. */
export function painted(material: MeshPhysicalMaterial, name: string, helpers: string, glsl: string): MeshPhysicalMaterial {
  material.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vRest;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvRest = position;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\nvarying vec3 vRest;\n${helpers}`)
      .replace('#include <color_fragment>', `#include <color_fragment>\n{ vec3 p = vRest; vec3 color = diffuseColor.rgb;\n${glsl}\ndiffuseColor.rgb = color; }`);
  };
  material.customProgramCacheKey = () => `painted-${name}`;
  return material;
}

/** A colour as GLSL reads it, in linear light. */
export function glslColor(hex: string): string {
  const { r, g, b } = new Color(hex);
  return `vec3( ${[r, g, b].map((v) => v.toFixed(5)).join(', ')} )`;
}
