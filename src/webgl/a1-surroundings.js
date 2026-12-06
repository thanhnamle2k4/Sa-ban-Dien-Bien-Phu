import * as THREE from 'three';
import { fetchModelJson, modelUrl } from '../assets.js';

export async function createA1Surroundings(scene, nearGround) {
  const textureLoader = new THREE.TextureLoader();
  const [layers, earth, sky] = await Promise.all([
    fetchModelJson('a1-surroundings.json'),
    textureLoader.loadAsync(modelUrl('a1-context-earth.jpg')),
    textureLoader.loadAsync(modelUrl('a1-context-sky.jpg')),
  ]);

  earth.colorSpace = THREE.SRGBColorSpace;
  earth.wrapS = earth.wrapT = THREE.MirroredRepeatWrapping;
  earth.anisotropy = 6;
  sky.mapping = THREE.EquirectangularReflectionMapping;
  sky.colorSpace = THREE.SRGBColorSpace;

  const group = new THREE.Group();
  group.name = 'Chi tiết mặt đất quanh đồi A1';
  const groundMaterials = [];
  nearGround?.traverse((node) => {
    if (!node.isMesh) return;
    const original = node.material;
    const rich = original.clone();
    rich.roughness = 0.94;
    rich.metalness = 0;
    rich.onBeforeCompile = (shader) => {
      shader.uniforms.contextEarth = { value: earth };
      shader.vertexShader =
        'varying vec3 earthPosition;\n' +
        shader.vertexShader.replace(
          '#include <worldpos_vertex>',
          '#include <worldpos_vertex>\nearthPosition = (modelMatrix * vec4(transformed,1.0)).xyz;'
        );
      shader.fragmentShader =
        'varying vec3 earthPosition;\nuniform sampler2D contextEarth;\n' +
        shader.fragmentShader.replace(
          '#include <map_fragment>',
          `#include <map_fragment>
        vec2 xy = vec2(earthPosition.x, -earthPosition.z);
        vec2 rim = max(vec2(-16.0,-74.0285)-xy, xy-vec2(8.0,-50.0611));
        float edgeMix = smoothstep(0.08, 3.8, max(rim.x,rim.y));
        float nearMix = 1.0 - smoothstep(18.0,135.0,length(cameraPosition-earthPosition));
        vec3 grain = texture2D(contextEarth,xy*vec2(0.74,0.87)).rgb;
        vec3 patches = texture2D(contextEarth,vec2(xy.x+xy.y, xy.y-xy.x)*0.071).rgb;
        float detailGain = clamp(0.65+grain.r*2.75, 0.54, 1.30);
        float stain = clamp(0.76+patches.g*3.6, 0.68, 1.14);
        vec3 newEarth = diffuseColor.rgb * detailGain * stain;
        diffuseColor.rgb = mix(diffuseColor.rgb, newEarth, edgeMix*nearMix);`
        );
    };
    rich.customProgramCacheKey = () => 'a1-context-earth-v1';
    node.receiveShadow = true;
    groundMaterials.push({ node, original, rich });
  });

  for (const { kind, color, positions } of layers) {
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute(
      'position',
      new THREE.BufferAttribute(new Float32Array(positions), 3)
    );
    geometry.computeVertexNormals();
    const material = new THREE.MeshStandardMaterial({
      color,
      roughness: 0.96,
      side: kind === 'brush' ? THREE.DoubleSide : THREE.FrontSide,
    });
    const scatter = new THREE.Mesh(geometry, material);
    scatter.castShadow = kind !== 'brush';
    scatter.receiveShadow = true;
    group.add(scatter);
  }
  group.visible = false;
  scene.add(group);
  return {
    toggle(visible) {
      group.visible = visible;
      for (const { node, original, rich } of groundMaterials)
        node.material = visible ? rich : original;
      scene.background = visible ? sky : null;
    },
  };
}
