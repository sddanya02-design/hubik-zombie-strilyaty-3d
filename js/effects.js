import * as THREE from "three";
import { terrain } from "./config.js";
import { ACID, HONEY } from "./combat.js";

const drop = new THREE.IcosahedronGeometry(1, 0);
const transform = new THREE.Object3D();
const color = new THREE.Color();
const poolMaterial = new THREE.ShaderMaterial({
  transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2,
  uniforms: { honey: { value: 0 }, time: { value: 0 }, fade: { value: 1 } },
  vertexShader: `
    varying vec2 p;
    void main() {
      p = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
    }`,
  fragmentShader: `
    varying vec2 p;
    uniform float time, fade, honey;
    void main() {
      float d = length(p);
      if (d > 1.) discard;
      float ripples = sin(23.*d - 5.*time + sin(p.x*12.) + cos(p.y*9.));
      vec3 acid = mix(vec3(.11,.42,.015), vec3(.54,.96,.04), .45+.3*ripples);
      acid = mix(acid, vec3(.84,1.,.24), smoothstep(.9,1.,d));
      vec3 amber = mix(vec3(.91,.31,.01), vec3(1.,.79,.09), .46+.25*ripples+.3*smoothstep(.84,1.,d));
      gl_FragColor = vec4(mix(acid, amber, honey), fade * .84);
      #include <colorspace_fragment>
    }`,
});

function createPool(x, z, r) {
  const width = 2 * Math.ceil(r) + 2;
  const geo = new THREE.PlaneGeometry(width, width, width, width).rotateX(-Math.PI / 2);
  const { position, uv } = geo.attributes;
  for (let i = 0; i < position.count; i++) {
    const px = Math.floor(x) + position.getX(i), pz = Math.floor(z) + position.getZ(i);
    position.setXYZ(i, px, terrain.heightAt(px, pz) + 0.012, pz);
    uv.setXY(i, (px - x) / r, (pz - z) / r);
  }
  return new THREE.Mesh(geo, poolMaterial.clone());
}

function particles(count, opacity) {
  const mat = new THREE.MeshBasicMaterial({ transparent: true, opacity, depthWrite: false });
  const mesh = new THREE.InstancedMesh(drop, mat, count);
  mesh.frustumCulled = false;
  mesh.count = 0;
  return mesh;
}

function put(mesh, x, y, z, r, hex, length = r) {
  const i = mesh.count++;
  transform.position.set(x, y, z);
  transform.scale.set(r, r, length);
  transform.updateMatrix();
  mesh.setMatrixAt(i, transform.matrix);
  mesh.setColorAt(i, color.setHex(hex));
}

function upload(mesh) {
  mesh.visible = mesh.count > 0;
  if (!mesh.visible) return;
  mesh.instanceMatrix.needsUpdate = true;
  mesh.instanceColor.needsUpdate = true;
}

export function createEffects(scene) {
  const pools = [];
  const splashes = [];
  const jet = particles(44, 0.58);
  const sparks = particles(900, 0.87);
  scene.add(jet, sparks);

  function removePool(index) {
    const { mesh } = pools.splice(index, 1)[0];
    scene.remove(mesh);
    mesh.geometry.dispose();
    mesh.material.dispose();
  }

  return {
    startFrame(dt) {
      jet.visible = false;
      for (let i = pools.length - 1; i >= 0; i--) {
        const pool = pools[i];
        pool.life -= dt;
        if (pool.life <= 0) removePool(i);
        else {
          const uniforms = pool.mesh.material.uniforms;
          uniforms.time.value += dt;
          uniforms.fade.value = Math.min(1, pool.life);
        }
      }
    },
    reset() {
      while (pools.length) removePool(0);
      splashes.length = 0;
      jet.visible = sparks.visible = false;
    },
    impact(pos, type) {
      const { x, y, z } = pos;
      if (type === "acid" || type === "honey") {
        const { life, radius } = type === "honey" ? HONEY : ACID;
        const mesh = createPool(x, z, radius);
        mesh.material.uniforms.honey.value = Number(type === "honey");
        scene.add(mesh);
        pools.push({ x, z, mesh, life, radius, type });
      }
      splashes.push({ x, y, z, type, age: 0 });
    },
    inPool(pos, type = "acid") {
      return pools.some(p => p.type === type && (pos.x - p.x) ** 2 + (pos.z - p.z) ** 2 <= p.radius ** 2)
        && pos.y <= terrain.heightAt(pos.x, pos.z) + 0.12;
    },
    flame(start, direction, length, time) {
      jet.position.copy(start);
      jet.lookAt(start.x + direction.x, start.y + direction.y, start.z + direction.z);
      jet.count = 0;
      for (let i = 0; i < 44; i++) {
        const t = (i + (time * 24) % 1) / 44;
        const phase = i * 2.4 + time * 11;
        const r = (0.05 + 0.38 * t) * (0.85 + 0.18 * Math.cos(phase));
        const hex = i % 3 === 0 ? 0xff4e09 : t < 0.4 ? 0xfff59c : 0xff9d16;
        put(jet, r * Math.sin(phase) * 0.45, r * Math.cos(phase) * 0.6,
          t * length, r, hex, Math.min(length * 0.05, 0.25 + r));
      }
      upload(jet);
    },
    update(dt, time, zombies) {
      sparks.count = 0;
      for (let i = splashes.length - 1; i >= 0; i--) {
        const s = splashes[i];
        s.age += dt;
        if (s.age >= 0.42) {
          splashes.splice(i, 1);
          continue;
        }
        const acid = s.type === "acid";
        for (let j = 0; j < 24 && sparks.count < 900; j++) {
          const radius = s.age * (acid ? 11 : 5) * (0.6 + (j % 4) * 0.13);
          const y = s.y + s.age * (2 + j % 5 - 14 * s.age);
          put(sparks, s.x + Math.sin(2.4 * j) * radius, y, s.z + Math.cos(2.4 * j) * radius,
            0.09 * (1 - s.age / 0.42), acid ? 0xc2ff32 : s.type === "honey" ? 0xffbb16 : 0x75dfff);
        }
      }
      for (const z of zombies) {
        if (!z.visible) continue;
        const { burn, poison, puddle, slow, sticky, honey, offset } = z.userData;
        if (!(burn || poison || puddle || slow || sticky || honey)) continue;
        for (let j = 0; j < 12 && sparks.count < 900; j++) {
          const fire = burn && (j % 2 || !(poison || puddle));
          const phase = (time * (fire ? 1.8 : 0.95) + offset + j / 12) % 1;
          const angle = j * 2.4 + time;
          const size = z.scale.x;
          const tint = fire ? (j % 3 ? 0xff7419 : 0xffdb45) : poison || puddle ? 0xbaff25 : sticky || honey ? 0xffb718 : 0x65dbff;
          put(sparks, z.position.x + Math.sin(angle) * 0.44 * size,
            z.position.y + (0.18 + phase * 1.9) * size, z.position.z + Math.cos(angle) * 0.44 * size,
            (fire ? 0.15 : 0.085) * (1 - phase) * size, tint);
        }
      }
      upload(sparks);
    },
  };
}
