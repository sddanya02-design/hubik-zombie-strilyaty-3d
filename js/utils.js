import * as THREE from "three";
import { FARM } from "./apiary.js";
import { CONFIG, terrain } from "./config.js";

function mergeBufferGeometries(geos, colorHexes = null) {
  const normalized = [];
  let totalVerts = 0;

  for (let i = 0; i < geos.length; i++) {
    const geo = geos[i];
    const g = geo.index ? geo.toNonIndexed() : geo.clone();
    if (!g.attributes.normal) g.computeVertexNormals();
    const posAttr = g.attributes.position;
    if (!posAttr) {
      g.dispose();
      continue;
    }
    if (!g.attributes.uv) {
      g.setAttribute(
        "uv",
        new THREE.BufferAttribute(new Float32Array(posAttr.count * 2), 2),
      );
    }
    normalized.push({ g, colorHex: colorHexes ? colorHexes[i] : null });
    totalVerts += posAttr.count;
  }

  const positions = new Float32Array(totalVerts * 3);
  const normals = new Float32Array(totalVerts * 3);
  const uvs = new Float32Array(totalVerts * 2);
  const colors = colorHexes ? new Float32Array(totalVerts * 3) : null;
  const tmpColor = colorHexes ? new THREE.Color() : null;

  let offset3 = 0;
  let offset2 = 0;
  for (const { g, colorHex } of normalized) {
    const pos = g.attributes.position.array;
    const norm = g.attributes.normal.array;
    const uv = g.attributes.uv.array;
    positions.set(pos, offset3);
    normals.set(norm, offset3);
    uvs.set(uv, offset2);
    if (colors) {
      tmpColor.setHex(colorHex);
      const r = tmpColor.r, gr = tmpColor.g, b = tmpColor.b;
      for (let k = 0; k < pos.length; k += 3) {
        colors[offset3 + k] = r;
        colors[offset3 + k + 1] = gr;
        colors[offset3 + k + 2] = b;
      }
    }
    offset3 += pos.length;
    offset2 += uv.length;
    g.dispose();
  }

  const merged = new THREE.BufferGeometry();
  merged.setAttribute("position", new THREE.BufferAttribute(positions, 3));
  merged.setAttribute("normal", new THREE.BufferAttribute(normals, 3));
  merged.setAttribute("uv", new THREE.BufferAttribute(uvs, 2));
  if (colors) {
    merged.setAttribute("color", new THREE.BufferAttribute(colors, 3));
  }
  merged.computeBoundingSphere();
  return merged;
}

function addPart(parent, geo, mat, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) {
  const m = new THREE.Mesh(geo, mat);
  m.position.set(x, y, z);
  if (rx || ry || rz) m.rotation.set(rx, ry, rz);
  parent.add(m);
  return m;
}

export function optimizeStaticGroup(group, options = {}) {
  const skipSet = new Set(options.skipSubtrees || []);
  const keepObjects = new Set(options.keepObjects || []);
  group.updateMatrixWorld(true);
  const invRoot = new THREE.Matrix4().copy(group.matrixWorld).invert();

  const isInsideSkip = (obj) => {
    let cur = obj;
    while (cur && cur !== group) {
      if (skipSet.has(cur)) return true;
      cur = cur.parent;
    }
    return false;
  };

  const buckets = {
    matte: { geos: [], colors: [] },
    metal: { geos: [], colors: [] },
    glow: { geos: [], colors: [] },
  };
  const keptMeshes = [];

  const toVisit = [...group.children];
  const collectMeshes = (obj) => {
    if (skipSet.has(obj) || keepObjects.has(obj)) return;
    if (obj.isMesh) {
      const mat = obj.material;
      const relMat = invRoot.clone().multiply(obj.matrixWorld);
      if (
        Array.isArray(mat) ||
        mat.transparent ||
        mat.map ||
        mat.polygonOffset
      ) {
        relMat.decompose(obj.position, obj.quaternion, obj.scale);
        keptMeshes.push(obj);
      } else {
        const g = obj.geometry.clone();
        g.applyMatrix4(relMat);
        if (
          mat.isMeshBasicMaterial ||
          (mat.emissive && (mat.emissiveIntensity ?? 1) >= 0.45 && mat.emissive.getHex() > 0x111111)
        ) {
          const hex = mat.isMeshBasicMaterial ? mat.color.getHex() : mat.emissive.getHex();
          buckets.glow.geos.push(g);
          buckets.glow.colors.push(hex);
        } else if ((mat.metalness ?? 0) >= 0.5) {
          buckets.metal.geos.push(g);
          buckets.metal.colors.push(mat.color.getHex());
        } else {
          buckets.matte.geos.push(g);
          buckets.matte.colors.push(mat.color.getHex());
        }
        obj.geometry.dispose();
      }
      return;
    }
    for (const child of [...obj.children]) {
      collectMeshes(child);
    }
  };

  for (const child of toVisit) {
    if (!isInsideSkip(child)) collectMeshes(child);
  }

  for (const child of [...group.children]) {
    if (!skipSet.has(child) && !keepObjects.has(child)) {
      group.remove(child);
    }
  }
  for (const m of keptMeshes) group.add(m);

  const useLambert = options.useLambert ?? false;
  if (buckets.matte.geos.length > 0) {
    const geo = mergeBufferGeometries(buckets.matte.geos, buckets.matte.colors);
    buckets.matte.geos.forEach((g) => g.dispose());
    group.add(new THREE.Mesh(geo, new THREE.MeshLambertMaterial({ vertexColors: true })));
  }
  if (buckets.metal.geos.length > 0) {
    const geo = mergeBufferGeometries(buckets.metal.geos, buckets.metal.colors);
    buckets.metal.geos.forEach((g) => g.dispose());
    const mat = useLambert
      ? new THREE.MeshLambertMaterial({ vertexColors: true })
      : new THREE.MeshPhongMaterial({
          vertexColors: true,
          shininess: 75,
          specular: 0xd0d0d0,
        });
    group.add(new THREE.Mesh(geo, mat));
  }
  if (buckets.glow.geos.length > 0) {
    const geo = mergeBufferGeometries(buckets.glow.geos, buckets.glow.colors);
    buckets.glow.geos.forEach((g) => g.dispose());
    group.add(new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ vertexColors: true })));
  }
}

const WEAPON_TEMPLATE_CACHE = {};

export function createWeaponMesh(idx) {
  if (WEAPON_TEMPLATE_CACHE[idx]) {
    return WEAPON_TEMPLATE_CACHE[idx].clone();
  }
  const metalMat = new THREE.MeshStandardMaterial({
    color: 0x262626,
    roughness: 0.28,
    metalness: 0.92,
  });
  const metalLightMat = new THREE.MeshStandardMaterial({
    color: 0x5c5c5c,
    roughness: 0.3,
    metalness: 0.85,
  });
  const chromeMat = new THREE.MeshStandardMaterial({
    color: 0xa8a8a8,
    roughness: 0.15,
    metalness: 0.96,
  });
  const brassMat = new THREE.MeshStandardMaterial({
    color: 0xd4a024,
    roughness: 0.25,
    metalness: 0.9,
  });
  const woodMat = new THREE.MeshStandardMaterial({
    color: 0x7b3f00,
    roughness: 0.82,
  });
  const woodDarkMat = new THREE.MeshStandardMaterial({
    color: 0x4f2600,
    roughness: 0.9,
  });
  const blackMat = new THREE.MeshStandardMaterial({
    color: 0x101010,
    roughness: 0.55,
  });
  const rubberMat = new THREE.MeshStandardMaterial({
    color: 0x181818,
    roughness: 0.92,
  });
  const boreMat = new THREE.MeshBasicMaterial({ color: 0x050505 });
  const redShellMat = new THREE.MeshStandardMaterial({
    color: 0xb51a1a,
    roughness: 0.5,
  });
  const sightGlowMat = new THREE.MeshBasicMaterial({ color: 0x44ff66 });
  const oliveMat = new THREE.MeshStandardMaterial({
    color: 0x2c3f2c,
    roughness: 0.78,
    metalness: 0.3,
  });
  const hazardMat = new THREE.MeshStandardMaterial({
    color: 0xcc8811,
    roughness: 0.6,
  });
  const glassMat = new THREE.MeshPhongMaterial({
    color: 0x2a5588,
    shininess: 95,
    specular: 0xaad4ff,
    transparent: true,
    opacity: 0.78,
  });
  const group = new THREE.Group();

  const muzzle = new THREE.Object3D();
  muzzle.name = "muzzle";

  if (idx === 1) {
    addPart(group, new THREE.BoxGeometry(0.056, 0.055, 0.28), metalMat, 0, 0.015, 0);
    addPart(group, new THREE.BoxGeometry(0.044, 0.012, 0.276), metalMat, 0, 0.046, 0);
    addPart(group, new THREE.BoxGeometry(0.032, 0.014, 0.055), chromeMat, 0.014, 0.044, -0.02);
    addPart(group, new THREE.BoxGeometry(0.01, 0.02, 0.052), blackMat, 0.026, 0.028, -0.02);
    for (let s = 0; s < 5; s++) {
      addPart(group, new THREE.BoxGeometry(0.06, 0.038, 0.005), blackMat, 0, 0.016, 0.075 + s * 0.011);
    }
    addPart(group, new THREE.CylinderGeometry(0.014, 0.014, 0.04, 10), chromeMat, 0, 0.012, -0.142, -Math.PI / 2);
    addPart(group, new THREE.CylinderGeometry(0.009, 0.009, 0.006, 8), boreMat, 0, 0.012, -0.161, -Math.PI / 2);
    addPart(group, new THREE.CylinderGeometry(0.007, 0.007, 0.02, 8), metalLightMat, 0, -0.008, -0.138, -Math.PI / 2);
    addPart(group, new THREE.BoxGeometry(0.05, 0.024, 0.245), blackMat, 0, -0.02, 0.012);
    for (let r = 0; r < 3; r++) {
      addPart(group, new THREE.BoxGeometry(0.046, 0.006, 0.008), metalLightMat, 0, -0.035, -0.095 + r * 0.018);
    }
    addPart(group, new THREE.BoxGeometry(0.042, 0.024, 0.07), metalMat, 0, -0.048, -0.075);
    addPart(group, new THREE.CylinderGeometry(0.009, 0.009, 0.01, 8), glassMat, 0, -0.048, -0.112, -Math.PI / 2);
    addPart(group, new THREE.BoxGeometry(0.052, 0.12, 0.074), blackMat, 0, -0.086, 0.082, 0.17);
    addPart(group, new THREE.BoxGeometry(0.056, 0.08, 0.048), rubberMat, 0, -0.085, 0.082, 0.17);
    addPart(group, new THREE.BoxGeometry(0.058, 0.014, 0.08), metalLightMat, 0, -0.146, 0.094, 0.17);
    addPart(group, new THREE.BoxGeometry(0.008, 0.01, 0.025), metalLightMat, -0.028, -0.01, 0.03);
    addPart(group, new THREE.BoxGeometry(0.008, 0.012, 0.014), metalLightMat, -0.028, -0.035, 0.06);
    addPart(group, new THREE.TorusGeometry(0.023, 0.006, 6, 10, Math.PI), blackMat, 0, -0.03, 0.036, 0, 0, Math.PI);
    addPart(group, new THREE.BoxGeometry(0.007, 0.024, 0.009), metalLightMat, 0, -0.039, 0.028, -0.25);
    addPart(group, new THREE.BoxGeometry(0.008, 0.014, 0.014), metalMat, 0, 0.057, -0.125);
    addPart(group, new THREE.BoxGeometry(0.004, 0.005, 0.004), sightGlowMat, 0, 0.059, -0.12);
    addPart(group, new THREE.BoxGeometry(0.01, 0.012, 0.012), metalMat, -0.012, 0.056, 0.125);
    addPart(group, new THREE.BoxGeometry(0.01, 0.012, 0.012), metalMat, 0.012, 0.056, 0.125);
    addPart(group, new THREE.BoxGeometry(0.004, 0.004, 0.004), sightGlowMat, -0.012, 0.057, 0.13);
    addPart(group, new THREE.BoxGeometry(0.004, 0.004, 0.004), sightGlowMat, 0.012, 0.057, 0.13);

    muzzle.position.set(0, 0.012, -0.165);
  } else if (idx === 2) {
    for (const bx of [0, 0.04]) {
      addPart(group, new THREE.CylinderGeometry(0.026, 0.028, 0.86, 12), metalMat, bx, 0, -0.03, -Math.PI / 2);
      addPart(group, new THREE.CylinderGeometry(0.029, 0.029, 0.03, 12), metalLightMat, bx, 0, -0.445, -Math.PI / 2);
      addPart(group, new THREE.CylinderGeometry(0.019, 0.019, 0.008, 10), boreMat, bx, 0, -0.46, -Math.PI / 2);
    }
    addPart(group, new THREE.BoxGeometry(0.088, 0.052, 0.035), metalLightMat, 0.02, 0, -0.34);
    addPart(group, new THREE.BoxGeometry(0.022, 0.007, 0.82), metalLightMat, 0.02, 0.036, -0.04);
    for (let p = 0; p < 5; p++) {
      addPart(group, new THREE.BoxGeometry(0.012, 0.012, 0.018), metalMat, 0.02, 0.026, -0.38 + p * 0.16);
    }
    addPart(group, new THREE.SphereGeometry(0.008, 8, 8), brassMat, 0.02, 0.044, -0.44);
    addPart(group, new THREE.BoxGeometry(0.012, 0.012, 0.34), chromeMat, -0.015, -0.028, 0.25);
    addPart(group, new THREE.BoxGeometry(0.012, 0.012, 0.34), chromeMat, 0.055, -0.028, 0.25);
    addPart(group, new THREE.CylinderGeometry(0.043, 0.043, 0.24, 12), woodMat, 0.02, -0.005, 0.2, -Math.PI / 2);
    for (let g = 0; g < 7; g++) {
      addPart(group, new THREE.CylinderGeometry(0.045, 0.045, 0.01, 12), woodDarkMat, 0.02, -0.005, 0.1 + g * 0.032, -Math.PI / 2);
    }
    addPart(group, new THREE.BoxGeometry(0.104, 0.096, 0.24), metalMat, 0.02, 0, 0.45);
    addPart(group, new THREE.BoxGeometry(0.01, 0.032, 0.085), chromeMat, 0.071, 0.015, 0.43);
    addPart(group, new THREE.BoxGeometry(0.07, 0.02, 0.11), chromeMat, 0.02, -0.046, 0.43);
    addPart(group, new THREE.BoxGeometry(0.018, 0.012, 0.025), metalLightMat, 0.02, 0.052, 0.54);
    addPart(group, new THREE.TorusGeometry(0.025, 0.006, 6, 10, Math.PI), blackMat, 0.02, -0.055, 0.51, 0, Math.PI / 2, Math.PI);
    addPart(group, new THREE.BoxGeometry(0.008, 0.026, 0.01), chromeMat, 0.02, -0.062, 0.5, -0.2);
    addPart(group, new THREE.BoxGeometry(0.012, 0.05, 0.13), blackMat, -0.036, 0.005, 0.45);
    for (let sh = 0; sh < 4; sh++) {
      const sz = 0.405 + sh * 0.03;
      addPart(group, new THREE.CylinderGeometry(0.01, 0.01, 0.052, 8), redShellMat, -0.044, 0.008, sz);
      addPart(group, new THREE.CylinderGeometry(0.0105, 0.0105, 0.016, 8), brassMat, -0.044, -0.012, sz);
    }
    addPart(group, new THREE.BoxGeometry(0.068, 0.105, 0.14), woodMat, 0.02, -0.01, 0.61, 0.18);
    addPart(group, new THREE.BoxGeometry(0.066, 0.125, 0.31), woodMat, 0.02, 0.005, 0.78);
    addPart(group, new THREE.BoxGeometry(0.07, 0.07, 0.1), woodDarkMat, 0.02, 0.005, 0.74);
    addPart(group, new THREE.BoxGeometry(0.068, 0.135, 0.035), rubberMat, 0.02, 0.005, 0.94);

    muzzle.position.set(0.02, 0, -0.465);
  } else if (idx === 3) {
    addPart(group, new THREE.CylinderGeometry(0.135, 0.135, 0.56, 16), metalMat, 0, 0, 0, -Math.PI / 2);
    for (let f = 0; f < 7; f++) {
      addPart(group, new THREE.CylinderGeometry(0.146, 0.146, 0.016, 16), metalLightMat, 0, 0, -0.22 + f * 0.072, -Math.PI / 2);
    }
    addPart(group, new THREE.CylinderGeometry(0.045, 0.045, 0.36, 10), blackMat, -0.135, 0.05, 0.02, -Math.PI / 2);
    addPart(group, new THREE.CylinderGeometry(0.138, 0.138, 0.04, 16), hazardMat, 0, 0, 0.22, -Math.PI / 2);
    addPart(group, new THREE.CylinderGeometry(0.145, 0.145, 0.07, 16), blackMat, 0, 0, 0.31, -Math.PI / 2);
    addPart(group, new THREE.CylinderGeometry(0.145, 0.145, 0.045, 16), metalLightMat, 0, 0, -0.3, -Math.PI / 2);
    const barrelsGroup = new THREE.Group();
    for (let i = 0; i < 6; i++) {
      const angle = (i * Math.PI) / 3;
      const cx = Math.cos(angle) * 0.068;
      const cy = Math.sin(angle) * 0.068;
      addPart(barrelsGroup, new THREE.CylinderGeometry(0.016, 0.016, 0.86, 8), metalMat, cx, cy, -0.43, -Math.PI / 2);
      addPart(barrelsGroup, new THREE.CylinderGeometry(0.019, 0.019, 0.045, 8), metalLightMat, cx, cy, -0.86, -Math.PI / 2);
      addPart(barrelsGroup, new THREE.CylinderGeometry(0.011, 0.011, 0.008, 8), boreMat, cx, cy, -0.884, -Math.PI / 2);
    }
    for (const clampZ of [-0.42, -0.62, -0.8]) {
      addPart(barrelsGroup, new THREE.CylinderGeometry(0.095, 0.095, 0.026, 12), metalLightMat, 0, 0, clampZ, -Math.PI / 2);
    }
    group.add(barrelsGroup);
    addPart(group, new THREE.BoxGeometry(0.025, 0.1, 0.03), metalLightMat, -0.14, 0.13, 0);
    addPart(group, new THREE.BoxGeometry(0.025, 0.1, 0.03), metalLightMat, 0.14, 0.13, 0);
    addPart(group, new THREE.CylinderGeometry(0.024, 0.024, 0.34, 10), rubberMat, 0, 0.185, 0, 0, 0, Math.PI / 2);
    addPart(group, new THREE.BoxGeometry(0.055, 0.15, 0.06), blackMat, 0, -0.2, 0.12, 0.15);
    addPart(group, new THREE.BoxGeometry(0.018, 0.04, 0.02), redShellMat, 0, -0.17, 0.08);
    addPart(group, new THREE.BoxGeometry(0.19, 0.14, 0.17), oliveMat, 0.21, -0.07, 0.08);
    addPart(group, new THREE.BoxGeometry(0.2, 0.025, 0.18), metalLightMat, 0.21, 0.005, 0.08);
    for (let b = 0; b < 5; b++) {
      addPart(group, new THREE.CylinderGeometry(0.008, 0.008, 0.05, 6), brassMat, 0.17 - b * 0.018, 0.02 + b * 0.012, 0.05, 0, 0, 0.5);
    }

    muzzle.position.set(0, 0, -0.9);
  } else if (idx === 4) {
    addPart(group, new THREE.CylinderGeometry(0.015, 0.016, 0.69, 10), metalMat, 0, 0.004, -0.29, -Math.PI / 2);
    addPart(group, new THREE.CylinderGeometry(0.005, 0.005, 0.52, 6), metalLightMat, 0, -0.016, -0.35, -Math.PI / 2);
    addPart(group, new THREE.CylinderGeometry(0.022, 0.019, 0.075, 10), metalLightMat, 0, 0.004, -0.66, -Math.PI / 2);
    addPart(group, new THREE.CylinderGeometry(0.012, 0.012, 0.008, 8), boreMat, 0, 0.004, -0.698, -Math.PI / 2);
    addPart(group, new THREE.BoxGeometry(0.036, 0.044, 0.055), metalMat, 0, 0.025, -0.3, 0.3);
    addPart(group, new THREE.CylinderGeometry(0.012, 0.012, 0.34, 8), metalMat, 0, 0.048, -0.14, -Math.PI / 2);
    addPart(group, new THREE.BoxGeometry(0.068, 0.052, 0.25), woodMat, 0, -0.004, -0.15);
    addPart(group, new THREE.BoxGeometry(0.058, 0.034, 0.22), woodDarkMat, 0, 0.044, -0.15);
    addPart(group, new THREE.BoxGeometry(0.075, 0.065, 0.022), metalLightMat, 0, 0.012, -0.275);
    addPart(group, new THREE.BoxGeometry(0.076, 0.068, 0.024), metalLightMat, 0, 0.012, -0.132);
    addPart(group, new THREE.BoxGeometry(0.072, 0.078, 0.32), metalMat, 0, 0, 0.03);
    addPart(group, new THREE.BoxGeometry(0.066, 0.018, 0.29), metalLightMat, 0, 0.046, 0.03);
    for (let r = 0; r < 6; r++) {
      addPart(group, new THREE.BoxGeometry(0.069, 0.008, 0.012), metalMat, 0, 0.054, -0.08 + r * 0.04);
    }
    addPart(group, new THREE.BoxGeometry(0.04, 0.014, 0.022), chromeMat, 0.048, 0.02, -0.02);
    addPart(group, new THREE.BoxGeometry(0.008, 0.016, 0.12), metalLightMat, 0.04, 0.01, 0.06, 0.08);
    addPart(group, new THREE.BoxGeometry(0.046, 0.1, 0.072), metalMat, 0, -0.08, -0.055, 0.1);
    addPart(group, new THREE.BoxGeometry(0.045, 0.095, 0.072), blackMat, 0, -0.165, -0.075, 0.28);
    addPart(group, new THREE.BoxGeometry(0.044, 0.08, 0.072), metalMat, 0, -0.235, -0.105, 0.46);
    addPart(group, new THREE.BoxGeometry(0.05, 0.016, 0.078), metalLightMat, 0, -0.275, -0.125, 0.46);
    addPart(group, new THREE.BoxGeometry(0.042, 0.125, 0.058), woodDarkMat, 0, -0.095, 0.13, 0.26);
    addPart(group, new THREE.TorusGeometry(0.02, 0.005, 6, 8, Math.PI), metalMat, 0, -0.045, 0.06, 0, Math.PI / 2, Math.PI);
    addPart(group, new THREE.BoxGeometry(0.05, 0.095, 0.31), woodMat, 0, -0.015, 0.33, -0.06);
    addPart(group, new THREE.BoxGeometry(0.052, 0.11, 0.024), metalLightMat, 0, -0.024, 0.485, -0.06);
    addPart(group, new THREE.BoxGeometry(0.032, 0.016, 0.055), metalLightMat, 0, 0.058, -0.08);
    addPart(group, new THREE.BoxGeometry(0.03, 0.042, 0.032), metalMat, 0, 0.022, -0.58);
    addPart(group, new THREE.BoxGeometry(0.006, 0.018, 0.006), metalLightMat, 0, 0.052, -0.58);
    addPart(group, new THREE.BoxGeometry(0.005, 0.024, 0.018), metalMat, -0.012, 0.054, -0.58);
    addPart(group, new THREE.BoxGeometry(0.005, 0.024, 0.018), metalMat, 0.012, 0.054, -0.58);

    muzzle.position.set(0, 0.004, -0.705);
  } else if (idx === 5) {
    addPart(group, new THREE.CylinderGeometry(0.018, 0.021, 0.92, 12), metalMat, 0, 0, -0.36, -Math.PI / 2);
    addPart(group, new THREE.BoxGeometry(0.052, 0.036, 0.09), metalLightMat, 0, 0, -0.84);
    addPart(group, new THREE.BoxGeometry(0.056, 0.016, 0.014), blackMat, 0, 0, -0.83);
    addPart(group, new THREE.BoxGeometry(0.056, 0.016, 0.014), blackMat, 0, 0, -0.855);
    addPart(group, new THREE.CylinderGeometry(0.014, 0.014, 0.008, 8), boreMat, 0, 0, -0.886, -Math.PI / 2);
    addPart(group, new THREE.BoxGeometry(0.07, 0.082, 0.36), metalMat, 0, 0, 0.01);
    addPart(group, new THREE.BoxGeometry(0.012, 0.032, 0.095), chromeMat, 0.035, 0.018, 0.02);
    addPart(group, new THREE.CylinderGeometry(0.009, 0.009, 0.09, 8), chromeMat, 0.075, 0.01, 0.07, 0, 0, Math.PI / 2);
    addPart(group, new THREE.SphereGeometry(0.02, 10, 10), blackMat, 0.12, 0.01, 0.07);
    addPart(group, new THREE.BoxGeometry(0.044, 0.17, 0.085), blackMat, 0, -0.1, 0.02);
    addPart(group, new THREE.BoxGeometry(0.048, 0.016, 0.09), metalLightMat, 0, -0.185, 0.02);
    addPart(group, new THREE.TorusGeometry(0.022, 0.006, 6, 8, Math.PI), blackMat, 0, -0.05, 0.1, 0, Math.PI / 2, Math.PI);
    addPart(group, new THREE.BoxGeometry(0.058, 0.088, 0.39), woodMat, 0, -0.005, 0.36);
    addPart(group, new THREE.BoxGeometry(0.062, 0.036, 0.2), rubberMat, 0, 0.065, 0.34);
    addPart(group, new THREE.CylinderGeometry(0.007, 0.007, 0.04, 6), chromeMat, 0, 0.045, 0.28);
    addPart(group, new THREE.CylinderGeometry(0.007, 0.007, 0.04, 6), chromeMat, 0, 0.045, 0.4);
    addPart(group, new THREE.BoxGeometry(0.062, 0.125, 0.036), rubberMat, 0, -0.005, 0.565);
    addPart(group, new THREE.BoxGeometry(0.044, 0.13, 0.058), blackMat, 0, -0.1, 0.16, 0.22);
    addPart(group, new THREE.BoxGeometry(0.066, 0.068, 0.36), blackMat, 0, -0.004, -0.22);
    addPart(group, new THREE.BoxGeometry(0.068, 0.026, 0.052), metalMat, 0, -0.046, -0.37);
    addPart(group, new THREE.CylinderGeometry(0.014, 0.014, 0.076, 8), metalLightMat, 0, -0.056, -0.37, 0, 0, Math.PI / 2);
    addPart(group, new THREE.CylinderGeometry(0.009, 0.009, 0.24, 6), metalLightMat, -0.062, -0.165, -0.37, 0, 0, -0.28);
    addPart(group, new THREE.CylinderGeometry(0.009, 0.009, 0.24, 6), metalLightMat, 0.062, -0.165, -0.37, 0, 0, 0.28);
    addPart(group, new THREE.CylinderGeometry(0.016, 0.022, 0.024, 8), rubberMat, -0.096, -0.278, -0.37);
    addPart(group, new THREE.CylinderGeometry(0.016, 0.022, 0.024, 8), rubberMat, 0.096, -0.278, -0.37);
    addPart(group, new THREE.BoxGeometry(0.052, 0.014, 0.26), metalLightMat, 0, 0.048, -0.01);
    for (const rz of [-0.08, 0.06]) {
      addPart(group, new THREE.TorusGeometry(0.036, 0.009, 6, 12), metalLightMat, 0, 0.092, rz);
      addPart(group, new THREE.BoxGeometry(0.058, 0.025, 0.028), metalMat, 0, 0.06, rz);
    }
    addPart(group, new THREE.CylinderGeometry(0.032, 0.032, 0.34, 14), blackMat, 0, 0.092, -0.01, -Math.PI / 2);
    addPart(group, new THREE.CylinderGeometry(0.044, 0.032, 0.095, 14), blackMat, 0, 0.092, -0.21, -Math.PI / 2);
    addPart(group, new THREE.CylinderGeometry(0.032, 0.036, 0.07, 14), blackMat, 0, 0.092, 0.17, -Math.PI / 2);
    addPart(group, new THREE.CylinderGeometry(0.038, 0.038, 0.01, 14), glassMat, 0, 0.092, -0.256, -Math.PI / 2);
    addPart(group, new THREE.CylinderGeometry(0.028, 0.028, 0.01, 14), glassMat, 0, 0.092, 0.205, -Math.PI / 2);
    addPart(group, new THREE.CylinderGeometry(0.016, 0.016, 0.032, 10), metalLightMat, 0, 0.132, -0.01);
    addPart(group, new THREE.CylinderGeometry(0.014, 0.014, 0.03, 10), metalLightMat, 0.038, 0.092, -0.01, 0, 0, Math.PI / 2);

    muzzle.position.set(0, 0, -0.89);
  } else if (idx === 6) {
    addPart(group, new THREE.CylinderGeometry(0.088, 0.088, 1.44, 18), oliveMat, 0, 0, 0, -Math.PI / 2);
    for (const bandZ of [-0.66, -0.2, 0.2, 0.66]) {
      addPart(group, new THREE.CylinderGeometry(0.098, 0.098, 0.045, 18), metalMat, 0, 0, bandZ, -Math.PI / 2);
    }
    addPart(group, new THREE.CylinderGeometry(0.092, 0.092, 0.03, 18), hazardMat, 0, 0, 0.56, -Math.PI / 2);
    addPart(group, new THREE.CylinderGeometry(0.118, 0.088, 0.2, 18), blackMat, 0, 0, -0.8, -Math.PI / 2);
    addPart(group, new THREE.TorusGeometry(0.116, 0.012, 8, 18), metalLightMat, 0, 0, -0.895);
    addPart(group, new THREE.CylinderGeometry(0.072, 0.072, 0.08, 14), boreMat, 0, 0, -0.86, -Math.PI / 2);
    addPart(group, new THREE.CylinderGeometry(0.045, 0.055, 0.14, 12), oliveMat, 0, 0, -0.86, -Math.PI / 2);
    addPart(group, new THREE.ConeGeometry(0.048, 0.14, 12), redShellMat, 0, 0, -0.96, -Math.PI / 2);
    addPart(group, new THREE.CylinderGeometry(0.075, 0.118, 0.14, 16), blackMat, 0, 0, 0.78, -Math.PI / 2);
    addPart(group, new THREE.CylinderGeometry(0.068, 0.068, 0.02, 14), boreMat, 0, 0, 0.85, -Math.PI / 2);
    addPart(group, new THREE.BoxGeometry(0.065, 0.09, 0.09), metalMat, 0.105, 0.045, -0.34);
    addPart(group, new THREE.CylinderGeometry(0.026, 0.026, 0.13, 12), blackMat, 0.13, 0.085, -0.34, -Math.PI / 2);
    addPart(group, new THREE.CylinderGeometry(0.022, 0.022, 0.01, 10), glassMat, 0.13, 0.085, -0.405, -Math.PI / 2);
    addPart(group, new THREE.BoxGeometry(0.02, 0.08, 0.02), metalLightMat, 0.04, 0.11, -0.68);
    addPart(group, new THREE.BoxGeometry(0.052, 0.16, 0.06), rubberMat, 0, -0.155, -0.12, 0.18);
    addPart(group, new THREE.BoxGeometry(0.052, 0.16, 0.06), rubberMat, 0, -0.155, 0.24, 0.22);
    addPart(group, new THREE.BoxGeometry(0.09, 0.045, 0.11), metalMat, 0, -0.08, 0.22);
    addPart(group, new THREE.TorusGeometry(0.02, 0.005, 6, 8, Math.PI), metalLightMat, 0, -0.11, 0.2, 0, Math.PI / 2, Math.PI);
    addPart(group, new THREE.BoxGeometry(0.11, 0.04, 0.24), rubberMat, 0, -0.098, 0.48);

    muzzle.position.set(0, 0, -0.92);
  } else if (idx >= 7 && idx <= 10) {
    const honey = idx === 10, acid = idx === 7, flame = idx === 9;
    const paint = new THREE.MeshLambertMaterial({
      color: honey ? 0xcd660c : acid ? 0x608b1b : flame ? 0xb83215 : 0x0873bc,
    });
    const glow = new THREE.MeshBasicMaterial({
      color: honey ? 0xffcc28 : acid ? 0xc2ff35 : flame ? 0xff962e : 0x69edff,
    });
    const tube = (mat, radius, length, z, x = 0, y = 0) =>
      addPart(group, new THREE.CylinderGeometry(radius, radius, length, 12), mat, x, y, z, -Math.PI / 2);
    addPart(group, new THREE.BoxGeometry(0.15, 0.15, 0.43), metalMat, 0, 0, -0.02);
    addPart(group, new THREE.BoxGeometry(0.07, 0.18, 0.08), rubberMat, 0, -0.14, 0.08, 0.24);
    addPart(group, new THREE.BoxGeometry(0.085, 0.14, 0.09), blackMat, 0, -0.1, -0.28, -0.1);
    tube(metalLightMat, 0.05, 0.48, -0.45);
    for (const side of [-1, 1]) {
      addPart(group, new THREE.BoxGeometry(0.03, 0.12, 0.34), paint, side * 0.076, 0, -0.02);
      for (let i = 0; i < 4; i++) {
        addPart(group, new THREE.BoxGeometry(0.01, 0.05, 0.018), glow, side * 0.092, 0, -0.13 + i * 0.04, 0.28);
      }
    }
    if (flame) {
      for (const side of [-1, 1]) {
        tube(paint, 0.07, 0.34, -0.02, side * 0.082, 0.09);
        for (const z of [-0.18, 0.14]) tube(metalLightMat, 0.075, 0.035, z, side * 0.082, 0.09);
        tube(brassMat, 0.014, 0.47, -0.405, side * 0.055, 0.04);
      }
      tube(blackMat, 0.084, 0.19, -0.64);
      for (let i = 0; i < 5; i++) tube(i === 4 ? glow : brassMat, 0.089, 0.013, -0.56 - 0.04 * i);
      tube(brassMat, 0.016, 0.14, -0.7, 0, -0.083);
      addPart(group, new THREE.ConeGeometry(0.02, 0.075, 6), glow, 0, -0.06, -0.77, -0.55);
    } else {
      const r = acid ? 0.086 : 0.071;
      tube(glow, r, 0.32, -0.04, 0, 0.105);
      for (const z of [-0.21, 0.13]) tube(paint, r + 0.012, 0.065, z, 0, 0.105);
      for (const z of [-0.13, 0.05]) tube(metalLightMat, r + 0.005, 0.02, z, 0, 0.105);
      tube(blackMat, 0.039, 0.02, 0.17, 0, 0.105);
      tube(glow, 0.027, 0.021, 0.172, 0, 0.105);
      tube(paint, 0.075, 0.21, -0.34);
      if (honey) {
        for (let i = 0; i < 6; i++) tube(i % 2 ? glow : blackMat, 0.085, 0.043, -0.43 - i * 0.045);
        for (const side of [-1, 1]) {
          addPart(group, new THREE.CylinderGeometry(0.072, 0.072, 0.028, 6), glow, side * 0.083, 0, -0.07, 0, 0, Math.PI / 2);
        }
      } else if (acid) {
        for (let i = 0; i < 4; i++) tube(i % 2 ? hazardMat : blackMat, 0.08, 0.03, -0.31 - i * 0.03);
        addPart(group, new THREE.CylinderGeometry(0.105, 0.055, 0.18, 12), paint, 0, 0, -0.615, -Math.PI / 2);
      } else {
        for (let i = 0; i < 5; i++) tube(i % 2 ? glow : chromeMat, 0.06, 0.023, -0.48 - 0.04 * i);
      }
      tube(glow, acid ? 0.108 : 0.065, 0.025, -0.7);
      tube(boreMat, acid ? 0.085 : 0.044, 0.02, -0.71);
    }
    muzzle.position.set(0, 0, -0.75);
  }

  group.add(muzzle);
  optimizeStaticGroup(group, { keepObjects: [muzzle] });
  WEAPON_TEMPLATE_CACHE[idx] = group;
  return group.clone();
}

export function createFPSHands() {
  const glovesMat = new THREE.MeshStandardMaterial({
    color: 0x1b1b1b,
    roughness: 0.65,
  });
  const knuckleMat = new THREE.MeshStandardMaterial({
    color: 0x333333,
    roughness: 0.4,
    metalness: 0.5,
  });
  const sleevesMat = new THREE.MeshStandardMaterial({
    color: 0x263859,
    roughness: 0.78,
  });
  const cuffMat = new THREE.MeshStandardMaterial({
    color: 0x1b2840,
    roughness: 0.85,
  });
  const watchBandMat = new THREE.MeshStandardMaterial({ color: 0x111111, roughness: 0.6 });
  const watchDialMat = new THREE.MeshBasicMaterial({ color: 0x00ddaa });

  const group = new THREE.Group();

  const lForearm = addPart(group, new THREE.BoxGeometry(0.082, 0.082, 0.23), sleevesMat, -0.16, -0.1, 0.09, 0, -0.22, 0);
  addPart(lForearm, new THREE.BoxGeometry(0.088, 0.088, 0.032), cuffMat, 0, 0, -0.105);
  addPart(lForearm, new THREE.BoxGeometry(0.086, 0.086, 0.024), watchBandMat, 0, 0, -0.128);
  addPart(lForearm, new THREE.BoxGeometry(0.028, 0.01, 0.02), watchDialMat, 0, 0.044, -0.128);

  const lHand = addPart(group, new THREE.BoxGeometry(0.072, 0.068, 0.1), glovesMat, -0.17, -0.1, -0.04, 0, -0.22, 0);
  addPart(lHand, new THREE.BoxGeometry(0.074, 0.018, 0.032), knuckleMat, 0, 0.035, -0.02);
  for (let f = 0; f < 4; f++) {
    addPart(lHand, new THREE.BoxGeometry(0.015, 0.045, 0.045), glovesMat, -0.025 + f * 0.017, -0.008, -0.062, 0.35);
  }
  addPart(lHand, new THREE.BoxGeometry(0.024, 0.042, 0.03), glovesMat, -0.045, 0.015, -0.01, 0, 0, -0.35);

  const rForearm = addPart(group, new THREE.BoxGeometry(0.082, 0.082, 0.23), sleevesMat, 0.16, -0.1, 0.09, 0, 0.22, 0);
  addPart(rForearm, new THREE.BoxGeometry(0.088, 0.088, 0.032), cuffMat, 0, 0, -0.105);

  const rHand = addPart(group, new THREE.BoxGeometry(0.072, 0.068, 0.1), glovesMat, 0.17, -0.1, -0.04, 0, 0.22, 0);
  addPart(rHand, new THREE.BoxGeometry(0.074, 0.018, 0.032), knuckleMat, 0, 0.035, -0.02);
  for (let f = 0; f < 4; f++) {
    addPart(rHand, new THREE.BoxGeometry(0.015, 0.045, 0.045), glovesMat, -0.025 + f * 0.017, -0.008, -0.062, 0.35);
  }
  addPart(rHand, new THREE.BoxGeometry(0.024, 0.042, 0.03), glovesMat, 0.045, 0.015, -0.01, 0, 0, 0.35);

  optimizeStaticGroup(group, { useLambert: true });
  return group;
}

export function createZombieLabel(name) {
  const canvas = document.createElement("canvas");
  const ctx = canvas.getContext("2d");
  ctx.font = "bold 30px Arial";
  canvas.width = Math.max(298, Math.ceil(ctx.measureText(name).width) + 48);
  canvas.height = 88;
  ctx.fillStyle = "rgba(9,15,20,0.88)";
  ctx.beginPath();
  ctx.roundRect(0, 0, canvas.width, 86, 13);
  ctx.fill();
  ctx.font = "bold 30px Arial";
  ctx.textAlign = "center";
  ctx.fillStyle = "#fff";
  ctx.fillText(name, canvas.width / 2, 34);
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.generateMipmaps = false;
  map.minFilter = THREE.LinearFilter;
  const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map, depthWrite: false, fog: false }));
  sprite.center.set(0.5, 0);
  sprite.userData.aspect = canvas.width / canvas.height;
  return sprite;
}

export function updateZombieLabel(sprite, hp, maxHp) {
  const map = sprite.material.map;
  const ctx = map.image.getContext("2d");
  const value = Math.ceil(hp);
  if (sprite.userData.hp === value) return;
  sprite.userData.hp = value;
  const pct = THREE.MathUtils.clamp(hp / maxHp, 0, 1);
  const width = map.image.width;
  const barWidth = width - 128;
  ctx.fillStyle = "#111c24";
  ctx.fillRect(10, 42, width - 20, 37);
  ctx.fillStyle = "#39434a";
  ctx.fillRect(18, 52, barWidth, 17);
  ctx.fillStyle = pct > 0.5 ? "#63e56c" : pct > 0.2 ? "#ffc849" : "#ff584d";
  ctx.fillRect(18, 52, barWidth * pct, 17);
  ctx.font = "bold 26px Arial";
  ctx.fillStyle = "#fff";
  ctx.fillText(value + " HP", width - 55, 70);
  map.needsUpdate = true;
}

export function createHealthSprite(hpValue) {
  const canvas = document.createElement("canvas");
  canvas.width = 128;
  canvas.height = 32;
  const ctx = canvas.getContext("2d");
  ctx.fillStyle = "#555";
  ctx.fillRect(0, 10, 128, 12);
  const pct = Math.max(0, hpValue / 100);
  if (pct > 0.5) ctx.fillStyle = "#0f0";
  else if (pct > 0.25) ctx.fillStyle = "#ff0";
  else ctx.fillStyle = "#f00";
  ctx.fillRect(2, 12, 124 * pct, 8);
  ctx.fillStyle = "#fff";
  ctx.font = "bold 20px Arial";
  ctx.textAlign = "center";
  ctx.fillText(Math.ceil(hpValue), 64, 20);
  const tex = new THREE.CanvasTexture(canvas);
  const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex }));
  sprite.scale.set(2, 0.5, 1);
  sprite.position.y = 2.4;
  return sprite;
}

export function updateHealthSprite(sprite, hpValue, maxHp) {
  if (!sprite) return;
  const ctx = sprite.material.map.image.getContext("2d");
  ctx.clearRect(0, 0, 128, 32);
  ctx.fillStyle = "rgba(0,0,0,0.5)";
  ctx.fillRect(0, 8, 128, 16);
  const pct = Math.max(0, hpValue / (maxHp || 100));
  if (pct > 0.5) ctx.fillStyle = "#0f0";
  else if (pct > 0.2) ctx.fillStyle = "#ff0";
  else ctx.fillStyle = "#f00";
  ctx.fillRect(2, 10, 124 * pct, 12);
  ctx.fillStyle = "#fff";
  ctx.font = "bold 24px Arial";
  ctx.textAlign = "center";
  ctx.fillText(Math.ceil(hpValue), 64, 25);
  sprite.material.map.needsUpdate = true;
}

const ZOMBIE_GEO_CACHE = {};

const ZOMBIE_STATIC_COLORS = {
  socket: 0x120606,
  sole: 0x0d0d0d,
  white: 0xdddddd,
  sclera: 0xeeeeee,
  hair: 0x3b1c08,
  blush: 0xdd6655,
  stubble: 0x5c4232,
  cigFilter: 0xd48b3b,
  beerLiquid: 0xd48811,
  beerLabel: 0xf0ebd6,
  beerRim: 0xbb2211,
  beerCap: 0xaaaaaa,
  stoneDark: 0x5c5c5c,
  stoneLight: 0x999999,
  moss: 0x3b5932,
  char: 0x1c0b05,
  patchRed: 0xdd1111,
  patchWhite: 0xffffff,
  patchInk: 0x111111,
};

function getZombieGeoCache(type, opts) {
  const key = type || "normal";
  if (ZOMBIE_GEO_CACHE[key]) return ZOMBIE_GEO_CACHE[key];

  const makeBuckets = () => ({});
  const buckets = {
    body: makeBuckets(),
    lArm: makeBuckets(),
    rArm: makeBuckets(),
    lLeg: makeBuckets(),
    rLeg: makeBuckets(),
  };

  const pushGeo = (partKey, matKey, geo) => {
    if (!buckets[partKey][matKey]) buckets[partKey][matKey] = [];
    buckets[partKey][matKey].push(geo);
  };

  const addBox = (partKey, matKey, w, h, d, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) => {
    const raw = new THREE.BoxGeometry(w, h, d);
    pushGeo(partKey, matKey, transformedGeo(raw, x, y, z, rx, ry, rz));
    raw.dispose();
  };

  const addCyl = (partKey, matKey, rt, rb, h, seg, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) => {
    const raw = new THREE.CylinderGeometry(rt, rb, h, seg);
    pushGeo(partKey, matKey, transformedGeo(raw, x, y, z, rx, ry, rz));
    raw.dispose();
  };

  const addCone = (partKey, matKey, r, h, seg, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) => {
    const raw = new THREE.ConeGeometry(r, h, seg);
    pushGeo(partKey, matKey, transformedGeo(raw, x, y, z, rx, ry, rz));
    raw.dispose();
  };

  const addDodeca = (partKey, matKey, r, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) => {
    const raw = new THREE.DodecahedronGeometry(r, 0);
    pushGeo(partKey, matKey, transformedGeo(raw, x, y, z, rx, ry, rz));
    raw.dispose();
  };

  addBox("body", "clothes", 0.62, 0.82, 0.32, 0, 1.22, 0);
  addBox("body", "worn", 0.64, 0.07, 0.34, 0, 0.84, 0);
  addBox("body", "bone", 0.12, 0.09, 0.04, 0, 0.84, 0.175);

  if (key === "sanya") {
    addBox("body", "white", 0.18, 0.65, 0.03, 0, 1.24, 0.16);
    addBox("body", "worn", 0.08, 0.55, 0.04, -0.14, 1.3, 0.16, 0, 0, -0.12);
    addBox("body", "worn", 0.08, 0.55, 0.04, 0.14, 1.3, 0.16, 0, 0, 0.12);
    addBox("body", "worn", 0.16, 0.12, 0.24, -0.18, 1.62, 0);
    addBox("body", "worn", 0.16, 0.12, 0.24, 0.18, 1.62, 0);
  } else {
    addBox("body", "skin", 0.24, 0.28, 0.335, 0.13, 1.14, 0);
    addBox("body", "blood", 0.26, 0.3, 0.02, 0.13, 1.14, 0.168);
    for (let r = 0; r < 3; r++) {
      addBox("body", "bone", 0.18, 0.032, 0.03, 0.13, 1.06 + r * 0.075, 0.178);
    }
    addBox("body", "blood", 0.18, 0.16, 0.04, -0.16, 1.36, 0.16);
    addBox("body", "worn", 0.14, 0.14, 0.05, -0.2, 0.75, 0.15);
    addBox("body", "worn", 0.16, 0.12, 0.05, 0.16, 0.76, -0.15);
  }

  addBox("body", "skin", 0.19, 0.16, 0.19, 0, 1.6, 0);
  addBox("body", "skin", 0.42, 0.42, 0.38, 0, 1.82, 0);
  addBox("body", "skin", 0.44, 0.07, 0.08, 0, 1.96, 0.17);
  addBox("body", "skin", 0.06, 0.09, 0.06, 0, 1.8, 0.21);
  addBox("body", "skin", 0.045, 0.09, 0.07, -0.22, 1.84, 0);
  addBox("body", "skin", 0.045, 0.09, 0.07, 0.22, 1.84, 0);
  addBox("body", "socket", 0.22, 0.065, 0.06, 0, 1.68, 0.18);

  if (key === "sanya") {
    addBox("body", "sclera", 0.085, 0.05, 0.03, -0.1, 1.88, 0.188);
    addBox("body", "sclera", 0.085, 0.05, 0.03, 0.1, 1.88, 0.188);
    addBox("body", "eye", 0.04, 0.04, 0.03, -0.1, 1.88, 0.198);
    addBox("body", "eye", 0.04, 0.04, 0.03, 0.1, 1.88, 0.198);
    addBox("body", "hair", 0.1, 0.025, 0.03, -0.1, 1.93, 0.194, 0, 0, -0.12);
    addBox("body", "hair", 0.1, 0.025, 0.03, 0.1, 1.93, 0.194, 0, 0, 0.12);

    addBox("body", "blush", 0.07, 0.08, 0.07, 0, 1.8, 0.215);
    addBox("body", "blush", 0.08, 0.05, 0.02, -0.13, 1.77, 0.192);
    addBox("body", "blush", 0.08, 0.05, 0.02, 0.13, 1.77, 0.192);
    addBox("body", "stubble", 0.43, 0.11, 0.4, 0, 1.66, 0);

    addBox("body", "hair", 0.46, 0.11, 0.42, 0, 2.04, 0);
    addBox("body", "hair", 0.45, 0.16, 0.12, 0, 1.94, -0.16);
    addBox("body", "hair", 0.14, 0.08, 0.1, -0.1, 2.02, 0.17, 0, 0, -0.2);
    addBox("body", "hair", 0.14, 0.07, 0.1, 0.12, 2.01, 0.17, 0, 0, 0.25);

    addCyl("body", "cigFilter", 0.015, 0.015, 0.035, 6, 0.06, 1.68, 0.235, Math.PI / 2);
    addCyl("body", "white", 0.015, 0.015, 0.07, 6, 0.06, 1.68, 0.285, Math.PI / 2);
    addCyl("body", "cigAsh", 0.016, 0.016, 0.02, 6, 0.06, 1.68, 0.325, Math.PI / 2);
  } else {
    addBox("body", "socket", 0.1, 0.08, 0.04, -0.1, 1.88, 0.182);
    addBox("body", "socket", 0.1, 0.08, 0.04, 0.1, 1.88, 0.182);
    addBox("body", "eye", 0.065, 0.05, 0.04, -0.1, 1.88, 0.196);
    addBox("body", "eye", 0.065, 0.05, 0.04, 0.1, 1.88, 0.196);

    addBox("body", "bone", 0.04, 0.035, 0.03, -0.07, 1.7, 0.205);
    addBox("body", "bone", 0.04, 0.04, 0.03, 0.01, 1.695, 0.205);
    addBox("body", "bone", 0.04, 0.03, 0.03, 0.08, 1.7, 0.205);
    addBox("body", "bone", 0.04, 0.03, 0.03, -0.04, 1.655, 0.205);
    addBox("body", "bone", 0.04, 0.035, 0.03, 0.05, 1.655, 0.205);
    addBox("body", "blood", 0.04, 0.13, 0.015, -0.14, 1.86, 0.196, 0, 0, 0.2);
    addBox("body", "blood", 0.11, 0.05, 0.015, 0.07, 1.76, 0.196, 0, 0, -0.3);
    addBox("body", "worn", 0.24, 0.05, 0.28, -0.05, 2.04, -0.03);
    addBox("body", "blood", 0.14, 0.04, 0.16, 0.1, 2.035, 0.05);
  }

  addBox("lArm", "skin", 0.2, 0.68, 0.22, 0, -0.34, 0);
  addBox("lArm", "clothes", 0.23, 0.2, 0.24, 0, -0.06, 0);
  addBox("rArm", "skin", 0.2, 0.68, 0.22, 0, -0.34, 0);
  addBox("rArm", "clothes", 0.23, 0.2, 0.24, 0, -0.06, 0);

  if (key === "sanya") {
    addBox("lArm", "clothes", 0.22, 0.66, 0.23, 0, -0.32, 0);
    addBox("lArm", "white", 0.02, 0.46, 0.04, -0.109, -0.403, -0.03);
    addBox("lArm", "white", 0.02, 0.46, 0.04, -0.109, -0.403, 0.03);

    addBox("rArm", "clothes", 0.22, 0.66, 0.23, 0, -0.32, 0);
    addBox("rArm", "white", 0.02, 0.46, 0.04, 0.109, -0.403, -0.03);
    addBox("rArm", "white", 0.02, 0.46, 0.04, 0.109, -0.403, 0.03);

    const mBottle = composeMatrix(0, -0.75, 0.1, Math.PI / 2, 0, 0);
    const addBottlePart = (raw, matKey, lx = 0, ly = 0, lz = 0) => {
      const g = raw.clone();
      g.applyMatrix4(mBottle.clone().multiply(composeMatrix(lx, ly, lz)));
      pushGeo("rArm", matKey, g);
      raw.dispose();
    };
    addBottlePart(new THREE.CylinderGeometry(0.08, 0.08, 0.3, 10), "beer");
    addBottlePart(new THREE.CylinderGeometry(0.065, 0.065, 0.22, 8), "beerLiquid", 0, -0.03, 0);
    addBottlePart(new THREE.CylinderGeometry(0.082, 0.082, 0.12, 10), "beerLabel");
    addBottlePart(new THREE.CylinderGeometry(0.083, 0.083, 0.025, 10), "beerRim", 0, 0.045, 0);
    addBottlePart(new THREE.CylinderGeometry(0.03, 0.08, 0.15, 10), "beer", 0, 0.225, 0);
    addBottlePart(new THREE.CylinderGeometry(0.034, 0.034, 0.025, 10), "beerCap", 0, 0.305, 0);
  } else {
    for (let c = -1; c <= 1; c++) {
      addBox("lArm", "bone", 0.04, 0.1, 0.04, c * 0.06, -0.71, 0.06, 0.3);
      addBox("rArm", "bone", 0.04, 0.1, 0.04, c * 0.06, -0.71, 0.06, 0.3);
    }
    addBox("rArm", "bone", 0.205, 0.06, 0.1, 0, -0.69, 0.04);
    const mark = new THREE.Shape();
    mark.moveTo(-0.04, 0.045);
    mark.lineTo(0.04, 0.045);
    mark.lineTo(0.04, 0.028);
    mark.lineTo(-0.013, -0.026);
    mark.lineTo(0.04, -0.026);
    mark.lineTo(0.04, -0.045);
    mark.lineTo(-0.04, -0.045);
    mark.lineTo(-0.04, -0.028);
    mark.lineTo(0.013, 0.026);
    mark.lineTo(-0.04, 0.026);
    mark.closePath();
    for (const [armKey, xSign] of [["lArm", -1], ["rArm", 1]]) {
      addBox(armKey, "patchRed", 0.22, 0.18, 0.24, 0, -0.26, 0);
      addBox(armKey, "patchWhite", 0.012, 0.13, 0.13, xSign * 0.114, -0.26, 0);
      const ink = new THREE.ShapeGeometry(mark);
      ink.rotateY(xSign * Math.PI / 2).rotateX(Math.PI / 2).translate(xSign * 0.124, -0.26, 0);
      pushGeo(armKey, "patchInk", ink);
    }
  }

  for (const [partKey, isLeft] of [["lLeg", true], ["rLeg", false]]) {
    addBox(partKey, "clothes", 0.22, 0.82, 0.22, 0, -0.41, 0);
    if (key === "sanya") {
      addBox(partKey, "white", 0.02, 0.72, 0.04, isLeft ? -0.105 : 0.105, -0.38, -0.02);
    } else if (isLeft) {
      addBox(partKey, "skin", 0.24, 0.18, 0.24, 0, -0.56, 0);
      addBox(partKey, "blood", 0.245, 0.04, 0.245, 0, -0.47, 0);
    } else {
      addBox(partKey, "skin", 0.23, 0.11, 0.23, 0, -0.32, 0);
    }
    addBox(partKey, "worn", 0.24, 0.12, 0.31, 0, -0.75, 0.04);
    addBox(partKey, "sole", 0.25, 0.035, 0.32, 0, -0.805, 0.04);
  }

  if (key === "stone") {
    addDodeca("body", "stoneDark", 0.26, -0.44, 1.52, -0.02, 0.4, 0.2, 0.3);
    addDodeca("body", "stoneLight", 0.28, 0.44, 1.53, -0.01, -0.3, 0.6, 0.2);
    addDodeca("body", "stoneDark", 0.2, 0, 1.48, -0.22, 0.5, 0.2, 0);
    addDodeca("body", "stoneLight", 0.18, 0.1, 1.15, -0.22, 0.2, 0.8, 0.3);
    addDodeca("body", "stoneDark", 0.22, -0.1, 1.32, 0.18, 0.2, 0.4, 0.1);
    addDodeca("body", "stoneDark", 0.17, 0.04, 2.05, 0.02, 0.3, 0.7, 0.2);
    addDodeca("body", "moss", 0.12, -0.46, 1.65, 0.02, 0.2, 0.5, 0);
    addDodeca("body", "moss", 0.11, 0.14, 1.52, -0.24, 0.1, 0.2, 0.4);
    addDodeca("lArm", "stoneLight", 0.16, 0, -0.58, 0.02, 0.4, 0.3, 0.2);
    addDodeca("rArm", "stoneDark", 0.16, 0, -0.58, 0.02, 0.2, 0.8, 0.4);
  } else if (key === "fire") {
    addDodeca("body", "char", 0.2, -0.38, 1.48, 0);
    addDodeca("body", "char", 0.2, 0.38, 1.48, 0);
    addBox("body", "magma", 0.14, 0.34, 0.34, -0.05, 1.25, 0.01);
    addBox("body", "magma", 0.38, 0.08, 0.34, 0, 1.25, 0.01);
    for (const [fx, fy, fz, h] of [
      [-0.1, 2.15, 0, 0.35],
      [0.1, 2.18, 0.04, 0.42],
      [0, 2.22, -0.06, 0.45],
      [-0.42, 1.72, 0, 0.36],
      [0.42, 1.74, 0, 0.36],
    ]) {
      addCone("body", "flame", 0.11, h, 5, fx, fy, fz);
      addCone("body", "flameCore", 0.06, h * 0.7, 5, fx, fy - 0.03, fz);
    }
  } else if (key === "ice") {
    addCone("body", "iceCrystal", 0.14, 0.55, 5, -0.45, 1.65, -0.06, -0.2, 0, 0.45);
    addCone("body", "iceDeep", 0.1, 0.4, 5, -0.36, 1.62, 0.12, 0.3, 0, 0.35);
    addCone("body", "iceCrystal", 0.15, 0.6, 5, 0.46, 1.66, -0.04, -0.15, 0, -0.45);
    addCone("body", "iceCrystal", 0.13, 0.5, 5, 0.12, 1.55, -0.25, -0.7, 0.2, -0.1);
    addCone("body", "iceDeep", 0.11, 0.42, 5, -0.14, 1.38, -0.24, -0.8, -0.3, 0.2);
    addCone("body", "iceCrystal", 0.09, 0.36, 5, 0.08, 2.15, -0.04, -0.2, 0, -0.25);
    addCone("body", "iceDeep", 0.07, 0.28, 5, -0.12, 2.1, 0.04, 0.1, 0, 0.3);
    addCone("rArm", "iceCrystal", 0.08, 0.34, 5, 0.12, -0.45, 0, 0, 0, -Math.PI / 3);
    addCone("lLeg", "iceDeep", 0.08, 0.28, 5, -0.12, -0.45, 0, 0, 0, Math.PI / 3);
  } else if (key === "wood") {
    for (let i = -2; i <= 2; i++) {
      addBox("body", i % 2 ? "skin" : "worn", 0.112, 0.68, 0.08, i * 0.126, 1.24, 0.2, 0, 0, i * 0.026);
    }
    for (const s of [-1, 1]) {
      addCyl("body", "skin", 0.045, 0.083, 0.5, 6, s * 0.21, 2.12, 0, 0, 0, -s * 0.56);
      addDodeca("body", "moss", 0.2, s * 0.39, 1.58, -0.05);
      addDodeca("body", "clothes", 0.13, s * 0.37, 2.3, 0);
      addDodeca("body", "moss", 0.1, s * 0.23, 2.32, 0.04);
    }
    addCyl("body", "bone", 0.12, 0.12, 0.06, 8, 0, 1.28, 0.26, Math.PI / 2);
    addCyl("body", "skin", 0.07, 0.07, 0.07, 8, 0, 1.28, 0.26, Math.PI / 2);
  } else if (key === "slime") {
    for (const [x, y, z, r] of [[0, 2, 0, .19], [.17, 1.93, .08, .13], [-.24, 1.48, .06, .16], [.25, 1.22, .1, .13], [-.14, 1.95, .16, .085]]) {
      const bubble = new THREE.IcosahedronGeometry(r, 1);
      pushGeo("body", r < .1 ? "bone" : "skin", transformedGeo(bubble, x, y, z, 0, 0, 0));
      bubble.dispose();
    }
    for (const x of [-.2, .06, .18]) addCone("body", "skin", .07, .31, 6, x, 1.27, .2, Math.PI);
  } else if (key === "wind") {
    for (let i = 0; i < 3; i++) {
      const ring = new THREE.TorusGeometry(0.4 + i * 0.09, 0.022, 4, 18, Math.PI * 1.65);
      pushGeo("body", i === 1 ? "bone" : "skin",
        transformedGeo(ring, 0, 0.45 + i * 0.37, 0, Math.PI / 2, i * 1.5, 0.27));
      ring.dispose();
      addCone("body", "bone", 0.095, 0.6, 5, (i - 1) * 0.13, 2.08, -0.18, -1.1);
    }
  } else if (["iron", "aluminium", "tungsten"].includes(key)) {
    const heavy = key === "tungsten", light = key === "aluminium";
    addBox("body", "clothes", 0.49, heavy ? 0.22 : 0.12, 0.46, 0, heavy ? 2.04 : 2, 0);
    addBox("body", "bone", 0.5, 0.036, 0.47, 0, 1.948, 0);
    for (let i = 0; i < 3; i++) {
      addBox("body", "skin", 0.62 - i * 0.04, 0.18, 0.42, 0, 1.46 - i * 0.2, 0);
      addBox("body", "blood", 0.24, 0.035, 0.024, 0, 1.46 - i * 0.2, 0.213);
    }
    for (const s of [-1, 1]) {
      addBox("body", "clothes", heavy ? 0.44 : 0.32, light ? 0.14 : 0.28, 0.43, s * 0.44, 1.55, -0.03, 0, 0, -s * 0.18);
      addBox("body", "bone", 0.25, 0.04, 0.44, s * 0.44, 1.55, -0.03, 0, 0, -s * 0.18);
      if (heavy) addBox("body", "skin", 0.22, 0.34, 0.36, s * 0.49, 1.72, -0.14);
      if (light) addCone("body", "skin", 0.106, 0.48, 4, s * 0.44, 1.62, -0.19, -1.1);
      for (const y of [1.06, 1.46]) addCyl("body", "bone", 0.03, 0.03, 0.04, 6, s * 0.22, y, 0.21, Math.PI / 2);
      addBox(s < 0 ? "lArm" : "rArm", "clothes", 0.25, 0.23, 0.25, 0, -0.55, 0);
    }
  }

  const isSanya = key === "sanya";
  const separateKeys = new Set([
    "beer",
    "cigAsh",
    "magma",
    "flame",
    "flameCore",
    "iceCrystal",
    "iceDeep",
  ]);
  if (!isSanya) separateKeys.add("eye");

  const colorPalette = {
    ...ZOMBIE_STATIC_COLORS,
    skin: opts.skin,
    eye: opts.eye,
    clothes: opts.clothes,
    worn: opts.clothesWorn,
    blood: opts.blood,
    bone: opts.bone,
  };

  const merged = {};
  for (const partKey of Object.keys(buckets)) {
    merged[partKey] = {};
    const detailGeos = [];
    const detailColors = [];
    const flameGeos = [];
    const flameColors = [];
    const iceGeos = [];
    const iceColors = [];

    for (const [matKey, geoList] of Object.entries(buckets[partKey])) {
      if (matKey === "flame" || matKey === "flameCore") {
        const hex = matKey === "flameCore" ? 0xffff55 : 0xffaa00;
        for (const g of geoList) {
          flameGeos.push(g);
          flameColors.push(hex);
        }
      } else if (matKey === "iceCrystal" || matKey === "iceDeep") {
        const hex = matKey === "iceDeep" ? 0x3399ff : 0x99e2ff;
        for (const g of geoList) {
          iceGeos.push(g);
          iceColors.push(hex);
        }
      } else if (separateKeys.has(matKey)) {
        merged[partKey][matKey] = mergeBufferGeometries(geoList);
      } else {
        const hex = colorPalette[matKey];
        for (const g of geoList) {
          detailGeos.push(g);
          detailColors.push(hex);
        }
      }
    }

    if (detailGeos.length > 0) {
      merged[partKey].detail = mergeBufferGeometries(detailGeos, detailColors);
    }
    if (flameGeos.length > 0) {
      merged[partKey].flame = mergeBufferGeometries(flameGeos, flameColors);
    }
    if (iceGeos.length > 0) {
      merged[partKey].iceCrystal = mergeBufferGeometries(iceGeos, iceColors);
    }
    for (const geoList of Object.values(buckets[partKey])) {
      geoList.forEach((g) => g.dispose());
    }
  }

  ZOMBIE_GEO_CACHE[key] = merged;
  return merged;
}

const SHARED_ZOMBIE_DETAIL_MAT = new THREE.MeshLambertMaterial({ vertexColors: true });
const SHARED_ZOMBIE_HIT_MAT = new THREE.MeshLambertMaterial({
  vertexColors: true,
  emissive: 0xff0000,
});
SHARED_ZOMBIE_DETAIL_MAT.userData.isSharedStatic = true;
SHARED_ZOMBIE_HIT_MAT.userData.isSharedStatic = true;

export function getZombieDetailMaterial() {
  return SHARED_ZOMBIE_DETAIL_MAT;
}

export function getZombieHitMaterial() {
  return SHARED_ZOMBIE_HIT_MAT;
}

const SHARED_ZOMBIE_EYE_MATS = {};
function getSharedEyeMaterial(colorHex, emissiveHex) {
  const k = `${colorHex}_${emissiveHex}`;
  if (!SHARED_ZOMBIE_EYE_MATS[k]) {
    const m = new THREE.MeshLambertMaterial({
      color: colorHex,
      emissive: emissiveHex,
    });
    m.userData.isSharedStatic = true;
    SHARED_ZOMBIE_EYE_MATS[k] = m;
  }
  return SHARED_ZOMBIE_EYE_MATS[k];
}

const SHARED_ZOMBIE_STATIC_MATS = {
  cigAsh: new THREE.MeshBasicMaterial({ color: 0xff5500 }),
  beer: new THREE.MeshLambertMaterial({ color: 0x115511, transparent: true, opacity: 0.84 }),
  magma: new THREE.MeshBasicMaterial({ color: 0xff6600 }),
  flame: new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.88 }),
  iceCrystal: new THREE.MeshLambertMaterial({ vertexColors: true, transparent: true, opacity: 0.8 }),
};
Object.values(SHARED_ZOMBIE_STATIC_MATS).forEach((m) => {
  m.userData.isSharedStatic = true;
});

function buildZombie(opts, type = null) {
  const matEye = getSharedEyeMaterial(opts.eye, opts.eyeEmissive ?? 0x880000);

  const mats = {
    ...SHARED_ZOMBIE_STATIC_MATS,
    detail: SHARED_ZOMBIE_DETAIL_MAT,
    eye: matEye,
  };

  const cached = getZombieGeoCache(type, opts);
  const group = new THREE.Group();
  const detailMeshes = [];

  const populatePart = (target, geoMap) => {
    for (const [matKey, geo] of Object.entries(geoMap)) {
      const m = new THREE.Mesh(geo, mats[matKey]);
      if (matKey === "detail") detailMeshes.push(m);
      target.add(m);
    }
  };

  populatePart(group, cached.body);

  const lArmGroup = new THREE.Group();
  lArmGroup.position.set(-0.41, 1.4, 0);
  lArmGroup.rotation.x = -1.5;
  populatePart(lArmGroup, cached.lArm);
  group.add(lArmGroup);

  const rArmGroup = new THREE.Group();
  rArmGroup.position.set(0.41, 1.4, 0);
  rArmGroup.rotation.x = -1.5;
  populatePart(rArmGroup, cached.rArm);
  group.add(rArmGroup);

  const lLegGroup = new THREE.Group();
  lLegGroup.position.set(-0.2, 0.82, 0);
  populatePart(lLegGroup, cached.lLeg);
  group.add(lLegGroup);

  const rLegGroup = new THREE.Group();
  rLegGroup.position.set(0.2, 0.82, 0);
  populatePart(rLegGroup, cached.rLeg);
  group.add(rLegGroup);

  return {
    mesh: group,
    parts: {
      lLeg: lLegGroup,
      rLeg: rLegGroup,
      lArm: lArmGroup,
      rArm: rArmGroup,
    },
    detailMeshes,
    materials: { clothes: SHARED_ZOMBIE_DETAIL_MAT },
  };
}

export function createZombieModel(skinHex = 0x558855) {
  return buildZombie(
    {
      skin: skinHex,
      clothes: 0x2a2a2a,
      clothesWorn: 0x1a1a1a,
      blood: 0x6b0000,
      bone: 0xd4c9a8,
      eye: 0xff2200,
      eyeEmissive: 0x880000,
    },
    `normal_${skinHex.toString(16)}`,
  );
}

export function createStoneZombieModel() {
  return buildZombie(
    {
      skin: 0x888888,
      clothes: 0x444444,
      clothesWorn: 0x222222,
      blood: 0x333333,
      bone: 0xaaaaaa,
      eye: 0x555555,
      eyeEmissive: 0x333333,
    },
    "stone",
  );
}

export function createFireZombieModel() {
  return buildZombie(
    {
      skin: 0xaa3300,
      clothes: 0x441100,
      clothesWorn: 0x220000,
      blood: 0xff8800,
      bone: 0x000000,
      eye: 0xffff00,
      eyeEmissive: 0xffaa00,
    },
    "fire",
  );
}

export function createIceZombieModel() {
  return buildZombie(
    {
      skin: 0x88ccff,
      clothes: 0x224488,
      clothesWorn: 0x112255,
      blood: 0x0044ff,
      bone: 0xccffff,
      eye: 0x00ffff,
      eyeEmissive: 0x0088ff,
    },
    "ice",
  );
}

export function createSanyaZombieModel() {
  return buildZombie(
    {
      skin: 0xffccaa,
      clothes: 0x334466,
      clothesWorn: 0x223355,
      blood: 0xaa0000,
      bone: 0xffffff,
      eye: 0x000000,
      eyeEmissive: 0x000000,
    },
    "sanya",
  );
}

const variantColors = {
  slime:     [0x72ff47, 0x23c16d, 0x087758, 0xc81d88, 0xd6ff8b],
  iron:      [0x83919a, 0x444951, 0x332f29, 0xff8c25, 0xffbe52],
  aluminium: [0xe0ebf1, 0x86a6bb, 0x537890, 0x14f4ff, 0xffffff],
  tungsten:  [0x504c69, 0x282537, 0x171321, 0xf04dff, 0xb8a4db],
  wood:      [0x985924, 0x76ae38, 0x583018, 0xafff43, 0xf6c576],
  wind:      [0x9eede6, 0x44918c, 0x28607f, 0x8affff, 0xf2ffff],
};

export function createVariantModel(type) {
  const [skin, clothes, clothesWorn, eye, bone] = variantColors[type];
  return buildZombie({ skin, clothes, clothesWorn, blood: eye, bone, eye, eyeEmissive: eye }, type);
}

export function createPlayerModel() {
  const matSkin = new THREE.MeshStandardMaterial({ color: 0xd4956a, roughness: 0.75 });
  const matClothes = new THREE.MeshStandardMaterial({ color: 0x1e3a5f, roughness: 0.8 });
  const matClothesDark = new THREE.MeshStandardMaterial({ color: 0x142740, roughness: 0.85 });
  const matVest = new THREE.MeshStandardMaterial({ color: 0x3b3f3a, roughness: 0.75 });
  const matVestLight = new THREE.MeshStandardMaterial({ color: 0x4f544d, roughness: 0.7 });
  const matBelt = new THREE.MeshStandardMaterial({ color: 0x261a0a, roughness: 0.7 });
  const matMetal = new THREE.MeshStandardMaterial({ color: 0x777777, metalness: 0.85, roughness: 0.3 });
  const matBoots = new THREE.MeshStandardMaterial({ color: 0x18120c, roughness: 0.8 });
  const matSole = new THREE.MeshStandardMaterial({ color: 0x0c0c0c, roughness: 0.95 });
  const matHelmet = new THREE.MeshStandardMaterial({ color: 0x2a3b2a, roughness: 0.7 });
  const matHelmetDark = new THREE.MeshStandardMaterial({ color: 0x1c261c, roughness: 0.8 });
  const matMask = new THREE.MeshStandardMaterial({ color: 0x1e2226, roughness: 0.9 });
  const matEye = new THREE.MeshBasicMaterial({ color: 0x111111 });
  const matVisor = new THREE.MeshStandardMaterial({
    color: 0x1e4477,
    roughness: 0.1,
    metalness: 0.35,
    transparent: true,
    opacity: 0.72,
  });
  const matPack = new THREE.MeshStandardMaterial({ color: 0x364430, roughness: 0.85 });

  const group = new THREE.Group();

  addPart(group, new THREE.BoxGeometry(0.62, 0.82, 0.34), matClothes, 0, 0.82, 0);
  addPart(group, new THREE.BoxGeometry(0.58, 0.6, 0.4), matVest, 0, 0.91, 0);
  addPart(group, new THREE.BoxGeometry(0.46, 0.44, 0.43), matVestLight, 0, 0.92, -0.01);
  addPart(group, new THREE.BoxGeometry(0.42, 0.11, 0.36), matVest, 0, 1.22, 0);
  addPart(group, new THREE.BoxGeometry(0.12, 0.06, 0.38), matVestLight, -0.2, 1.24, 0);
  addPart(group, new THREE.BoxGeometry(0.12, 0.06, 0.38), matVestLight, 0.2, 1.24, 0);
  addPart(group, new THREE.BoxGeometry(0.08, 0.15, 0.06), matMask, -0.22, 1.07, -0.22);
  addPart(group, new THREE.CylinderGeometry(0.008, 0.008, 0.2, 6), matMetal, -0.24, 1.22, -0.22);
  for (let p = -1; p <= 1; p++) {
    addPart(group, new THREE.BoxGeometry(0.12, 0.18, 0.06), matVest, p * 0.15, 0.82, -0.22);
    addPart(group, new THREE.BoxGeometry(0.125, 0.05, 0.065), matVestLight, p * 0.15, 0.88, -0.225);
  }
  addPart(group, new THREE.BoxGeometry(0.66, 0.09, 0.38), matBelt, 0, 0.61, 0);
  addPart(group, new THREE.BoxGeometry(0.12, 0.095, 0.03), matMetal, 0, 0.61, -0.195);
  addPart(group, new THREE.BoxGeometry(0.08, 0.18, 0.14), matBelt, 0.35, 0.54, -0.02);
  addPart(group, new THREE.BoxGeometry(0.1, 0.14, 0.14), matPack, -0.35, 0.56, 0.02);

  addPart(group, new THREE.BoxGeometry(0.46, 0.52, 0.2), matPack, 0, 0.94, 0.28);
  addPart(group, new THREE.BoxGeometry(0.48, 0.14, 0.22), matVest, 0, 1.16, 0.28);
  addPart(group, new THREE.CylinderGeometry(0.08, 0.08, 0.44, 10), matHelmetDark, 0, 0.66, 0.28, 0, 0, Math.PI / 2);
  addPart(group, new THREE.BoxGeometry(0.06, 0.4, 0.03), matBelt, -0.14, 0.94, 0.39);
  addPart(group, new THREE.BoxGeometry(0.06, 0.4, 0.03), matBelt, 0.14, 0.94, 0.39);

  addPart(group, new THREE.BoxGeometry(0.18, 0.14, 0.18), matSkin, 0, 1.32, 0);
  addPart(group, new THREE.BoxGeometry(0.42, 0.42, 0.38), matSkin, 0, 1.56, 0);
  addPart(group, new THREE.BoxGeometry(0.436, 0.18, 0.396), matMask, 0, 1.43, 0);
  addPart(group, new THREE.BoxGeometry(0.428, 0.15, 0.1), matHelmetDark, 0, 1.58, 0.155);
  addPart(group, new THREE.BoxGeometry(0.06, 0.05, 0.05), matSkin, 0, 1.54, -0.2);
  addPart(group, new THREE.BoxGeometry(0.07, 0.045, 0.02), matEye, -0.1, 1.58, -0.195);
  addPart(group, new THREE.BoxGeometry(0.07, 0.045, 0.02), matEye, 0.1, 1.58, -0.195);

  addPart(group, new THREE.CylinderGeometry(0.075, 0.075, 0.06, 10), matMask, -0.23, 1.57, 0, 0, 0, Math.PI / 2);
  addPart(group, new THREE.CylinderGeometry(0.075, 0.075, 0.06, 10), matMask, 0.23, 1.57, 0, 0, 0, Math.PI / 2);
  addPart(group, new THREE.BoxGeometry(0.02, 0.02, 0.16), matMetal, -0.22, 1.47, -0.1, 0.25, -0.35, 0);

  addPart(group, new THREE.BoxGeometry(0.48, 0.2, 0.44), matHelmet, 0, 1.76, 0);
  addPart(group, new THREE.BoxGeometry(0.42, 0.08, 0.38), matHelmet, 0, 1.88, 0);
  addPart(group, new THREE.BoxGeometry(0.51, 0.055, 0.47), matHelmetDark, 0, 1.67, 0);
  addPart(group, new THREE.BoxGeometry(0.46, 0.045, 0.12), matHelmetDark, 0, 1.66, -0.25);
  addPart(group, new THREE.BoxGeometry(0.09, 0.09, 0.04), matMetal, 0, 1.76, -0.23);
  addPart(group, new THREE.BoxGeometry(0.495, 0.07, 0.455), matMask, 0, 1.68, 0.005);
  addPart(group, new THREE.BoxGeometry(0.36, 0.12, 0.04), matMask, 0, 1.58, -0.205);
  addPart(group, new THREE.BoxGeometry(0.31, 0.085, 0.03), matVisor, 0, 1.58, -0.22);

  const lArmGroup = new THREE.Group();
  lArmGroup.position.set(-0.42, 1.05, 0);
  lArmGroup.rotation.order = "YXZ";
  addPart(lArmGroup, new THREE.BoxGeometry(0.25, 0.22, 0.25), matVest, -0.01, -0.1, 0);
  addPart(lArmGroup, new THREE.BoxGeometry(0.21, 0.68, 0.21), matClothes, 0, -0.36, 0);
  addPart(lArmGroup, new THREE.BoxGeometry(0.23, 0.12, 0.23), matClothesDark, 0, -0.34, 0);
  addPart(lArmGroup, new THREE.BoxGeometry(0.23, 0.06, 0.23), matMask, 0, -0.66, 0);
  addPart(lArmGroup, new THREE.BoxGeometry(0.19, 0.14, 0.19), matBelt, 0, -0.75, 0);
  addPart(lArmGroup, new THREE.BoxGeometry(0.2, 0.05, 0.08), matMask, 0, -0.74, -0.07);
  group.add(lArmGroup);

  const rArmGroup = new THREE.Group();
  rArmGroup.position.set(0.42, 1.05, 0);
  rArmGroup.rotation.order = "YXZ";
  addPart(rArmGroup, new THREE.BoxGeometry(0.25, 0.22, 0.25), matVest, 0.01, -0.1, 0);
  addPart(rArmGroup, new THREE.BoxGeometry(0.21, 0.68, 0.21), matClothes, 0, -0.36, 0);
  addPart(rArmGroup, new THREE.BoxGeometry(0.23, 0.12, 0.23), matClothesDark, 0, -0.34, 0);
  addPart(rArmGroup, new THREE.BoxGeometry(0.19, 0.14, 0.19), matBelt, 0, -0.75, 0);
  addPart(rArmGroup, new THREE.BoxGeometry(0.2, 0.05, 0.08), matMask, 0, -0.74, -0.07);
  group.add(rArmGroup);

  const makeLeg = (xSign) => {
    const legGroup = new THREE.Group();
    legGroup.position.set(xSign * 0.2, 0.41, 0);
    addPart(legGroup, new THREE.BoxGeometry(0.24, 0.72, 0.24), matClothes, 0, -0.36, 0);
    addPart(legGroup, new THREE.BoxGeometry(0.04, 0.18, 0.16), matClothesDark, xSign * 0.13, -0.22, 0);
    addPart(legGroup, new THREE.BoxGeometry(0.22, 0.14, 0.05), matMask, 0, -0.38, -0.13);
    addPart(legGroup, new THREE.BoxGeometry(0.25, 0.04, 0.25), matBelt, 0, -0.38, 0);
    addPart(legGroup, new THREE.BoxGeometry(0.26, 0.18, 0.28), matBoots, 0, -0.72, -0.01);
    addPart(legGroup, new THREE.BoxGeometry(0.27, 0.11, 0.34), matBoots, 0, -0.76, -0.04);
    addPart(legGroup, new THREE.BoxGeometry(0.28, 0.045, 0.35), matSole, 0, -0.81, -0.04);
    return legGroup;
  };

  const lLeg = makeLeg(-1);
  const rLeg = makeLeg(1);
  group.add(lLeg);
  group.add(rLeg);

  [lArmGroup, rArmGroup, lLeg, rLeg].forEach((limb) => optimizeStaticGroup(limb, { useLambert: true }));
  optimizeStaticGroup(group, { skipSubtrees: [lArmGroup, rArmGroup, lLeg, rLeg], useLambert: true });

  group.children.forEach((c) => (c.position.y += 0.42));

  return {
    mesh: group,
    parts: { lLeg, rLeg, lArm: lArmGroup, rArm: rArmGroup },
  };
}

export function createGround() {
  const { size, heights } = terrain;
  const geo = new THREE.PlaneGeometry(size, size, size, size).rotateX(-Math.PI / 2);
  const colors = new THREE.BufferAttribute(new Float32Array(heights.length * 3), 3);
  const low = new THREE.Color(0x467946), high = new THREE.Color(0xacc765);
  const tint = new THREE.Color();
  const pos = geo.attributes.position;
  for (let i = 0; i < heights.length; i++) {
    pos.setY(i, heights[i]);
    const patch = Math.sin(pos.getX(i) * 0.46) * Math.cos(pos.getZ(i) * 0.32);
    tint.lerpColors(low, high, THREE.MathUtils.clamp(0.42 + heights[i] * 0.09 + patch * 0.11, 0, 1));
    colors.setXYZ(i, tint.r, tint.g, tint.b);
  }
  geo.setAttribute("color", colors);
  geo.computeVertexNormals();

  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 256;
  const ctx = canvas.getContext("2d");
  ctx.fillStyle = "#ddd";
  ctx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 18000; i++) {
    const x = Math.random() * 256, y = Math.random() * 256;
    ctx.strokeStyle = i % 2 ? "#ffffff99" : "#36402855";
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + Math.random() * 4 - 2, y + Math.random() * 4);
    ctx.stroke();
  }
  const grass = new THREE.CanvasTexture(canvas);
  grass.colorSpace = THREE.SRGBColorSpace;
  grass.wrapS = grass.wrapT = THREE.RepeatWrapping;
  grass.repeat.set(60, 60);
  grass.anisotropy = 4;
  return new THREE.Mesh(geo, new THREE.MeshLambertMaterial({ map: grass, vertexColors: true }));
}

export function createBarrier() {
  const mat = new THREE.MeshLambertMaterial({
    color: 0x00ffff,
    emissive: 0x0088ff,
    emissiveIntensity: 1.0,
    transparent: true,
    opacity: 0.65,
    side: THREE.FrontSide,
    depthWrite: false,
  });
  const group = new THREE.Group();
  const size = 300;
  const height = 25;
  const half = size / 2;
  const wallGeo = new THREE.PlaneGeometry(size, height);

  const specs = [
    { x: 0, z: -half, ry: 0 },
    { x: 0, z: half, ry: Math.PI },
    { x: -half, z: 0, ry: Math.PI / 2 },
    { x: half, z: 0, ry: -Math.PI / 2 },
  ];
  for (const s of specs) {
    const mesh = new THREE.Mesh(wallGeo, mat);
    mesh.position.set(s.x, height / 2 - 0.05, s.z);
    mesh.rotation.y = s.ry;
    group.add(mesh);
  }
  return group;
}

export function generateClouds(scene) {
  const mat = new THREE.MeshBasicMaterial({
    color: 0xffffff,
    transparent: true,
    opacity: 0.8,
    depthWrite: false,
    fog: false,
    side: THREE.DoubleSide,
  });
  const cloudPositions = [];
  const clouds = [];
  for (let i = 0; i < 30; i++) {
    let attempts = 0,
      valid = false,
      x,
      z,
      size;
    while (!valid && attempts < 100) {
      attempts++;
      x = (Math.random() - 0.5) * 500;
      z = (Math.random() - 0.5) * 500;
      size = 40 + Math.random() * 60;
      valid = true;
      for (let cp of cloudPositions) {
        if (Math.hypot(x - cp.x, z - cp.z) < size / 2 + cp.size / 2 + 10) {
          valid = false;
          break;
        }
      }
    }
    if (valid) {
      const geo = new THREE.PlaneGeometry(size, size * 0.7);
      const cloud = new THREE.Mesh(geo, mat);
      cloud.position.set(x, 60 + Math.random() * 40, z);
      cloud.rotation.x = -Math.PI / 2;
      cloud.rotation.z = Math.random() * Math.PI;
      scene.add(cloud);
      cloudPositions.push({ x, z, size });
      clouds.push({
        mesh: cloud,
        speedX: 0.5 + Math.random() * 1.5,
        speedZ: (Math.random() - 0.5) * 0.5,
      });
    }
  }
  return clouds;
}

function composeMatrix(x, y, z, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1) {
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz));
  m.compose(new THREE.Vector3(x, y, z), q, new THREE.Vector3(sx, sy, sz));
  return m;
}

function transformedGeo(geo, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1) {
  const g = geo.clone();
  g.applyMatrix4(composeMatrix(x, y, z, rx, ry, rz, sx, sy, sz));
  return g;
}

function makeCurvedBladeGeo(baseW, midW, h1, h2, tilt1, tilt2) {
  const y1 = h1 * Math.cos(tilt1);
  const x1 = h1 * Math.sin(tilt1);
  const y2 = y1 + h2 * Math.cos(tilt2);
  const x2 = x1 + h2 * Math.sin(tilt2);

  const positions = new Float32Array([
    0, 0, -baseW,   0, 0, baseW,     x1, y1, midW,
    0, 0, -baseW,   x1, y1, midW,    x1, y1, -midW,
    x1, y1, -midW,  x1, y1, midW,    x2, y2, 0,
  ]);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.BufferAttribute(positions, 3));
  geo.computeVertexNormals();
  geo.setAttribute("uv", new THREE.BufferAttribute(new Float32Array(9 * 2), 2));
  return geo;
}

function addChunkedInstanced(
  scene,
  areaSize,
  gridDivs,
  entries,
  layers,
  outChunks = null,
  maxVisDist = 112,
) {
  if (entries.length === 0) return;
  const half = areaSize / 2;
  const cellSize = areaSize / gridDivs;
  const maxDistSq = (maxVisDist + Math.SQRT2 * (cellSize * 0.5)) ** 2;
  const buckets = Array.from({ length: gridDivs * gridDivs }, () => []);
  for (const e of entries) {
    const cx = Math.min(gridDivs - 1, Math.max(0, Math.floor(((e.x + half) / areaSize) * gridDivs)));
    const cz = Math.min(gridDivs - 1, Math.max(0, Math.floor(((e.z + half) / areaSize) * gridDivs)));
    buckets[cz * gridDivs + cx].push(e);
  }
  for (let cz = 0; cz < gridDivs; cz++) {
    for (let cx = 0; cx < gridDivs; cx++) {
      const items = buckets[cz * gridDivs + cx];
      if (items.length === 0) continue;
      const centerX = -half + (cx + 0.5) * cellSize;
      const centerZ = -half + (cz + 0.5) * cellSize;
      for (const [geo, material, useColor] of layers) {
        const im = new THREE.InstancedMesh(geo, material, items.length);
        for (let i = 0; i < items.length; i++) {
          im.setMatrixAt(i, items[i].matrix);
          items[i].instances?.push({ mesh: im, index: i });
          if (useColor && items[i].color) im.setColorAt(i, items[i].color);
        }
        im.instanceMatrix.needsUpdate = true;
        if (im.instanceColor) im.instanceColor.needsUpdate = true;
        im.computeBoundingBox();
        im.computeBoundingSphere();
        im.matrixAutoUpdate = false;
        im.updateMatrix();
        scene.add(im);
        if (outChunks) {
          outChunks.push({ mesh: im, cx: centerX, cz: centerZ, maxDistSq });
        }
      }
    }
  }
}

export function createVegetation(scene, areaSize) {
  const treeColliders = [];
  const vegChunks = [];
  const dummy = new THREE.Object3D();

  const isInShopArea = (vx, vz) => {
    const dx = vx - CONFIG.shopPos.x;
    const dz = vz - CONFIG.shopPos.z;
    return dx * dx + dz * dz < 196;
  };
  const isNearBarrier = (vx, vz) =>
    Math.abs(vx) > areaSize / 2 - 4 || Math.abs(vz) > areaSize / 2 - 4;

  const inStation = (x, z) => Math.hypot(x - FARM.nest.x, z - FARM.nest.z) < 1.65 ||
    Math.hypot(x - FARM.hive.x, z - FARM.hive.z) < 1.65;

  const grassClumps = 1850;
  const grassParts = [];
  const grassColors = [];

  for (let b = 0; b < 4; b++) {
    const angle = (b / 4) * Math.PI * 2 + (b % 2) * 0.3;
    const dist = 0.035 + (b % 2) * 0.03;
    const tilt = 0.22 + (b % 2) * 0.16;
    const hScale = 0.85 + (b % 3) * 0.16;
    const blade = makeCurvedBladeGeo(0.056, 0.032, 0.37 * hScale, 0.35 * hScale, tilt, tilt * 1.85);
    grassParts.push(transformedGeo(blade, Math.cos(angle) * dist, 0, Math.sin(angle) * dist, 0, -angle, 0));
    grassColors.push(0x359135);
    blade.dispose();
  }

  for (let s = 0; s < 2; s++) {
    const angle = s * Math.PI + 0.7;
    const tilt = 0.15 + s * 0.16;
    const hs = 0.88 + s * 0.26;
    const shoot = makeCurvedBladeGeo(0.04, 0.022, 0.35 * hs, 0.33 * hs, tilt, tilt * 1.5);
    grassParts.push(transformedGeo(shoot, Math.cos(angle) * 0.04, 0, Math.sin(angle) * 0.04, 0, -angle, 0));
    grassColors.push(0x62c44e);
    shoot.dispose();
  }
  const seedGeo = new THREE.ConeGeometry(0.036, 0.14, 3, 1, true);
  grassParts.push(transformedGeo(seedGeo, 0.18, 0.68, 0.02, 0, 0, -0.35));
  grassColors.push(0x88cf62);
  seedGeo.dispose();

  const grassGeo = mergeBufferGeometries(grassParts, grassColors);
  grassParts.forEach((g) => g.dispose());
  const grassMat = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide });

  const grassEntries = [];
  for (let i = 0; i < grassClumps; i++) {
    let x, z;
    let tries = 0;
    do {
      x = (Math.random() - 0.5) * areaSize;
      z = (Math.random() - 0.5) * areaSize;
      tries++;
    } while ((isInShopArea(x, z) || isNearBarrier(x, z) || inStation(x, z)) && tries < 12);
    if (isInShopArea(x, z) || isNearBarrier(x, z) || inStation(x, z)) continue;

    const scale = 0.78 + Math.random() * 0.65;
    dummy.position.set(x, terrain.heightAt(x, z), z);
    dummy.rotation.set(
      (Math.random() - 0.5) * 0.12,
      Math.random() * Math.PI * 2,
      (Math.random() - 0.5) * 0.12,
    );
    dummy.scale.set(scale, scale * (0.85 + Math.random() * 0.35), scale);
    dummy.updateMatrix();
    grassEntries.push({ x, z, matrix: dummy.matrix.clone() });
  }
  addChunkedInstanced(scene, areaSize, 8, grassEntries, [[grassGeo, grassMat]], vegChunks, 82);

  const flowerCount = 220;
  const fGreenParts = [];
  const fStemBot = new THREE.CylinderGeometry(0.018, 0.025, 0.34, 4, 1, true);
  fStemBot.translate(0, 0.17, 0);
  const fStemTop = new THREE.CylinderGeometry(0.014, 0.018, 0.28, 4, 1, true);
  fStemTop.translate(0, 0.14, 0);
  fGreenParts.push(transformedGeo(fStemBot, 0, 0, 0, 0, 0, 0.04));
  fGreenParts.push(transformedGeo(fStemTop, -0.012, 0.32, 0, 0.08, 0, -0.06));
  const leafBlade = new THREE.OctahedronGeometry(0.085, 0);
  fGreenParts.push(transformedGeo(leafBlade, 0.07, 0.16, 0, 0, 0, -0.55, 1.35, 0.18, 0.55));
  fGreenParts.push(transformedGeo(leafBlade, -0.06, 0.24, 0.03, 0.2, 0.8, 0.6, 1.2, 0.18, 0.5));
  const sepalGeo = new THREE.ConeGeometry(0.055, 0.07, 4, 1, true);
  fGreenParts.push(transformedGeo(sepalGeo, 0.004, 0.56, 0.02, Math.PI, 0, 0));
  fStemBot.dispose();
  fStemTop.dispose();
  leafBlade.dispose();
  sepalGeo.dispose();

  const flowerStemGeo = mergeBufferGeometries(fGreenParts);
  fGreenParts.forEach((g) => g.dispose());

  const petalParts = [];
  const rawPetal = new THREE.OctahedronGeometry(0.085, 0);
  for (let p = 0; p < 5; p++) {
    const a = (p / 5) * Math.PI * 2;
    const px = 0.004 + Math.cos(a) * 0.105;
    const pz = 0.02 + Math.sin(a) * 0.105;
    petalParts.push(transformedGeo(rawPetal, px, 0.59, pz, 0.28, -a, 0, 1.32, 0.22, 0.72));
  }
  for (let p = 0; p < 4; p++) {
    const a = (p / 4) * Math.PI * 2 + 0.35;
    const px = 0.004 + Math.cos(a) * 0.065;
    const pz = 0.02 + Math.sin(a) * 0.065;
    petalParts.push(transformedGeo(rawPetal, px, 0.608, pz, 0.5, -a, 0, 0.9, 0.22, 0.55));
  }
  rawPetal.dispose();
  const flowerHeadGeo = mergeBufferGeometries(petalParts);
  petalParts.forEach((g) => g.dispose());

  const flowerCenterGeo = new THREE.CylinderGeometry(0.045, 0.035, 0.035, 6);
  flowerCenterGeo.translate(0.004, 0.605, 0.02);

  const flowerBaseGeo = mergeBufferGeometries([flowerStemGeo, flowerCenterGeo], [0x268226, 0xffaa11]);
  flowerStemGeo.dispose();
  flowerCenterGeo.dispose();

  const flowerBaseMat = new THREE.MeshLambertMaterial({ vertexColors: true });
  const petalWhiteMat = new THREE.MeshLambertMaterial({ color: 0xffffff });
  const colors = [0xee2233, 0xffee22, 0x9933ff, 0x22aaff, 0xff77aa, 0xffffff].map(
    (c) => new THREE.Color(c),
  );
  const flowerEntries = [];

  for (let i = 0; i < flowerCount; i++) {
    let x, z;
    let tries = 0;
    do {
      x = (Math.random() - 0.5) * areaSize;
      z = (Math.random() - 0.5) * areaSize;
      tries++;
    } while ((isInShopArea(x, z) || isNearBarrier(x, z) || inStation(x, z)) && tries < 12);
    if (isInShopArea(x, z) || isNearBarrier(x, z) || inStation(x, z)) continue;

    const scale = 0.85 + Math.random() * 0.45;
    dummy.position.set(x, terrain.heightAt(x, z), z);
    dummy.rotation.set(0, Math.random() * Math.PI * 2, 0);
    dummy.scale.set(scale, scale, scale);
    dummy.updateMatrix();
    flowerEntries.push({
      x,
      z,
      matrix: dummy.matrix.clone(),
      color: colors[flowerEntries.length % colors.length],
    });
  }
  addChunkedInstanced(scene, areaSize, 6, flowerEntries, [
    [flowerBaseGeo, flowerBaseMat, false],
    [flowerHeadGeo, petalWhiteMat, true],
  ], vegChunks, 88);

  const treeCount = 85;
  const treeMat = new THREE.MeshLambertMaterial({ vertexColors: true });

  const pineBarkParts = [];
  const pTrunk = new THREE.CylinderGeometry(0.14, 0.52, 6.2, 7, 1, true);
  pineBarkParts.push(transformedGeo(pTrunk, 0, 3.1, 0));
  pTrunk.dispose();
  const rootCyl = new THREE.CylinderGeometry(0.11, 0.22, 1.25, 5, 1, true);
  for (let r = 0; r < 6; r++) {
    const a = (r / 6) * Math.PI * 2;
    pineBarkParts.push(
      transformedGeo(rootCyl, Math.cos(a) * 0.45, 0.22, Math.sin(a) * 0.45, 0, -a, -0.95),
    );
  }
  rootCyl.dispose();
  const pBranchCyl = new THREE.CylinderGeometry(0.04, 0.1, 1.35, 4, 1, true);
  for (let tier = 0; tier < 3; tier++) {
    for (let b = 0; b < 4; b++) {
      const a = (b / 4) * Math.PI * 2 + tier * 0.7;
      const y = 2.2 + tier * 1.35;
      pineBarkParts.push(
        transformedGeo(pBranchCyl, Math.cos(a) * 0.55, y, Math.sin(a) * 0.55, 0, -a, -1.25, 1, 1 - tier * 0.2, 1),
      );
    }
  }
  pBranchCyl.dispose();
  const pineConeFruit = new THREE.OctahedronGeometry(0.09, 0);
  for (let c = 0; c < 6; c++) {
    const a = (c / 6) * Math.PI * 2 + 0.3;
    pineBarkParts.push(transformedGeo(pineConeFruit, Math.cos(a) * 1.35, 1.75, Math.sin(a) * 1.35, 0, 0, 0, 0.8, 1.6, 0.8));
  }
  pineConeFruit.dispose();
  const pineBarkGeo = mergeBufferGeometries(pineBarkParts);
  pineBarkParts.forEach((g) => g.dispose());

  const pineDarkParts = [];
  const pineLightParts = [];
  const boughCone = new THREE.ConeGeometry(0.95, 1.85, 5, 1, true);
  const tiers = [
    { y: 2.9, r: 1.75, spread: 1.32, count: 6, scale: 1.2 },
    { y: 4.3, r: 1.45, spread: 1.12, count: 6, scale: 1.05 },
    { y: 5.7, r: 1.15, spread: 0.88, count: 5, scale: 0.88 },
    { y: 7.0, r: 0.82, spread: 0.6, count: 5, scale: 0.7 },
  ];
  tiers.forEach((tier, tIdx) => {
    const mainCone = new THREE.ConeGeometry(tier.r, 2.5, 6);
    (tIdx % 2 === 0 ? pineDarkParts : pineLightParts).push(
      transformedGeo(mainCone, 0, tier.y, 0, 0, tIdx * 0.5, 0),
    );
    mainCone.dispose();
    for (let i = 0; i < tier.count; i++) {
      const a = (i / tier.count) * Math.PI * 2 + tIdx * 0.55;
      const bx = Math.cos(a) * tier.spread;
      const bz = Math.sin(a) * tier.spread;
      const list = i % 2 === 0 ? pineLightParts : pineDarkParts;
      list.push(transformedGeo(boughCone, bx, tier.y - 0.32, bz, 0, -a, -0.58, tier.scale, tier.scale, tier.scale));
    }
  });
  const topSpire = new THREE.ConeGeometry(0.7, 2.2, 6);
  pineLightParts.push(transformedGeo(topSpire, 0, 8.35, 0));
  topSpire.dispose();
  boughCone.dispose();
  const pineDarkGeo = mergeBufferGeometries(pineDarkParts);
  const pineLightGeo = mergeBufferGeometries(pineLightParts);
  pineDarkParts.forEach((g) => g.dispose());
  pineLightParts.forEach((g) => g.dispose());

  const oakBarkParts = [];
  const oTrunk = new THREE.CylinderGeometry(0.45, 0.76, 3.0, 8, 1, true);
  oakBarkParts.push(transformedGeo(oTrunk, 0, 1.5, 0));
  oTrunk.dispose();
  const oRoot = new THREE.CylinderGeometry(0.14, 0.28, 1.4, 5, 1, true);
  for (let r = 0; r < 6; r++) {
    const a = (r / 6) * Math.PI * 2 + 0.2;
    oakBarkParts.push(
      transformedGeo(oRoot, Math.cos(a) * 0.62, 0.28, Math.sin(a) * 0.62, 0, -a, -0.95),
    );
  }
  oRoot.dispose();
  const oLimb = new THREE.CylinderGeometry(0.16, 0.28, 2.0, 5, 1, true);
  const oTwig = new THREE.CylinderGeometry(0.07, 0.13, 1.35, 4, 1, true);
  for (let b = 0; b < 5; b++) {
    const a = (b / 5) * Math.PI * 2;
    oakBarkParts.push(
      transformedGeo(oLimb, Math.cos(a) * 0.72, 2.95, Math.sin(a) * 0.72, 0, -a, -0.78),
    );
    oakBarkParts.push(
      transformedGeo(oTwig, Math.cos(a + 0.3) * 1.45, 3.7, Math.sin(a + 0.3) * 1.45, 0, -(a + 0.3), -0.45),
    );
    oakBarkParts.push(
      transformedGeo(oTwig, Math.cos(a - 0.3) * 1.35, 3.55, Math.sin(a - 0.3) * 1.35, 0, -(a - 0.3), -0.95),
    );
  }
  oLimb.dispose();
  oTwig.dispose();
  const oakBarkGeo = mergeBufferGeometries(oakBarkParts);
  oakBarkParts.forEach((g) => g.dispose());

  const oakDarkParts = [];
  const oakLightParts = [];
  const leafBlob = new THREE.IcosahedronGeometry(1.0, 0);
  const oakClusters = [
    { pos: [0, 4.15, 0], r: 1.75, light: false },
    { pos: [1.55, 3.75, 0.35], r: 1.4, light: false },
    { pos: [-1.6, 3.85, 0.55], r: 1.38, light: false },
    { pos: [0.35, 3.75, 1.6], r: 1.35, light: false },
    { pos: [-0.45, 3.85, -1.6], r: 1.4, light: false },
    { pos: [1.3, 3.55, -1.15], r: 1.15, light: false },
    { pos: [-1.25, 3.6, -1.1], r: 1.15, light: false },
    { pos: [1.3, 4.85, -0.9], r: 1.25, light: true },
    { pos: [-1.25, 4.95, -0.75], r: 1.22, light: true },
    { pos: [0.95, 4.95, 1.15], r: 1.2, light: true },
    { pos: [-0.9, 4.75, 1.35], r: 1.18, light: true },
    { pos: [0.15, 5.55, 0.15], r: 1.38, light: true },
    { pos: [-0.8, 5.35, -0.4], r: 1.0, light: true },
    { pos: [0.85, 5.25, 0.35], r: 1.0, light: true },
    { pos: [2.15, 4.1, 0.85], r: 0.9, light: true },
    { pos: [-2.1, 4.15, -0.35], r: 0.92, light: true },
  ];
  oakClusters.forEach((cl, idx) => {
    (cl.light ? oakLightParts : oakDarkParts).push(
      transformedGeo(leafBlob, cl.pos[0], cl.pos[1], cl.pos[2], idx * 0.4, idx * 0.9, 0, cl.r, cl.r * 0.82, cl.r),
    );
  });
  leafBlob.dispose();
  const oakDarkGeo = mergeBufferGeometries(oakDarkParts);
  const oakLightGeo = mergeBufferGeometries(oakLightParts);
  oakDarkParts.forEach((g) => g.dispose());
  oakLightParts.forEach((g) => g.dispose());

  const pineFullGeo = mergeBufferGeometries(
    [pineBarkGeo, pineDarkGeo, pineLightGeo],
    [0x462b22, 0x163d24, 0x245e36],
  );
  const oakFullGeo = mergeBufferGeometries(
    [oakBarkGeo, oakDarkGeo, oakLightGeo],
    [0x462b22, 0x327d36, 0x55b058],
  );
  [pineBarkGeo, pineDarkGeo, pineLightGeo, oakBarkGeo, oakDarkGeo, oakLightGeo].forEach((g) =>
    g.dispose(),
  );

  for (let i = 0; i < treeCount; i++) {
    let x,
      z,
      validPosition = false,
      attempts = 0;
    while (!validPosition && attempts < 100) {
      attempts++;
      x = (Math.random() - 0.5) * areaSize;
      z = (Math.random() - 0.5) * areaSize;
      if (x * x + z * z < 225) continue;
      if (isInShopArea(x, z) || isNearBarrier(x, z)) continue;
      let overlap = false;
      for (const otherTree of treeColliders) {
        const dx = x - otherTree.x;
        const dz = z - otherTree.z;
        if (dx * dx + dz * dz < 36.0) {
          overlap = true;
          break;
        }
      }
      if (!overlap) validPosition = true;
    }

    const isOak = Math.random() > 0.55;
    const scale = 0.8 + Math.random() * 0.7;
    const trunkRadius = isOak ? 0.45 * scale : 0.3 * scale;
    const treeHp = CONFIG.treeBaseHp * scale;

    if (validPosition) {
      const treeObj = new THREE.Group();
      treeObj.position.set(x, terrain.heightAt(x, z), z);
      treeObj.rotation.set(0, Math.random() * Math.PI * 2, 0);
      treeObj.scale.set(scale, scale, scale);
      treeObj.updateMatrix();
      treeObj.matrixAutoUpdate = false;

      const mTree = new THREE.Mesh(isOak ? oakFullGeo : pineFullGeo, treeMat);
      mTree.matrixAutoUpdate = false;
      treeObj.add(mTree);

      scene.add(treeObj);

      const treeData = {
        x,
        z,
        y: treeObj.position.y,
        height: (isOak ? 3.5 : 6.2) * scale,
        radius: trunkRadius,
        type: isOak ? "oak" : "pine",
        hp: treeHp,
        maxHp: treeHp,
        alive: true,
        respawnTimer: 0,
        meshGroup: treeObj,
      };

      const hpSprite = createHealthSprite(treeHp);
      hpSprite.position.y += isOak ? 6.8 : 9.0;
      hpSprite.visible = false;
      treeObj.add(hpSprite);
      treeData.hpSprite = hpSprite;

      treeColliders.push(treeData);
    }
  }

  treeColliders.flowers = flowerEntries;
  treeColliders.chunks = vegChunks;
  return treeColliders;
}

export function createBushes(scene, areaSize, treeColliders = []) {
  const bushList = [];
  const bushCount = 72;
  const thornyChance = CONFIG.thornyBushChance ?? 0.3;

  const isInShopArea = (vx, vz) => {
    const dx = vx - CONFIG.shopPos.x;
    const dz = vz - CONFIG.shopPos.z;
    return dx * dx + dz * dz < 225;
  };
  const isNearBarrier = (vx, vz) =>
    Math.abs(vx) > areaSize / 2 - 5 || Math.abs(vz) > areaSize / 2 - 5;

  const normWoodParts = [];
  const normInnerParts = [];
  const normOuterParts = [];
  const normBerryParts = [];

  const stemRaw = new THREE.CylinderGeometry(0.05, 0.09, 1.3, 4, 1, true);
  for (let s = 0; s < 5; s++) {
    const a = (s / 5) * Math.PI * 2;
    normWoodParts.push(transformedGeo(stemRaw, Math.cos(a) * 0.35, 0.4, Math.sin(a) * 0.35, 0, -a, -0.65));
  }
  stemRaw.dispose();

  const puffRaw = new THREE.DodecahedronGeometry(1.0, 0);
  const coreLobes = [
    [0, 0.72, 0, 1.15],
    [0.62, 0.55, 0.45, 0.88],
    [-0.58, 0.56, -0.5, 0.88],
  ];
  coreLobes.forEach(([x, y, z, r], i) => {
    normInnerParts.push(transformedGeo(puffRaw, x, y, z, i * 0.5, i * 0.8, 0, r, r * 0.85, r));
  });
  const outerLobes = [
    [1.05, 0.48, 0.1, 0.76],
    [-1.05, 0.5, -0.15, 0.76],
    [0.15, 0.46, 1.05, 0.78],
    [-0.2, 0.48, -1.05, 0.76],
    [0.72, 0.48, -0.78, 0.72],
    [-0.75, 0.48, 0.78, 0.72],
    [0, 1.3, 0.05, 0.7],
  ];
  outerLobes.forEach(([x, y, z, r], i) => {
    normOuterParts.push(transformedGeo(puffRaw, x, y, z, i * 0.7, i * 1.1, 0, r, r * 0.82, r));
  });
  puffRaw.dispose();

  const berryRaw = new THREE.OctahedronGeometry(0.09, 0);
  for (let b = 0; b < 12; b++) {
    const a = (b / 12) * Math.PI * 2 + (b % 3) * 0.4;
    const elev = 0.45 + (b % 3) * 0.42;
    const rad = elev > 1.0 ? 0.7 : 1.38 - (elev - 0.45) * 0.45;
    normBerryParts.push(transformedGeo(berryRaw, Math.cos(a) * rad, elev, Math.sin(a) * rad));
  }
  berryRaw.dispose();

  const normWoodGeo = mergeBufferGeometries(normWoodParts);
  const normInnerGeo = mergeBufferGeometries(normInnerParts);
  const normOuterGeo = mergeBufferGeometries(normOuterParts);
  const normBerryGeo = mergeBufferGeometries(normBerryParts);
  [normWoodParts, normInnerParts, normOuterParts, normBerryParts].forEach((arr) => arr.forEach((g) => g.dispose()));

  const thornBranchParts = [];
  const thornLeafParts = [];
  const thornSpikeParts = [];
  const thornTipParts = [];

  const caneSeg = new THREE.CylinderGeometry(0.045, 0.08, 1.8, 4, 1, true);
  for (let c = 0; c < 7; c++) {
    const a = (c / 7) * Math.PI * 2;
    const tilt = 0.75 + (c % 2) * 0.35;
    thornBranchParts.push(
      transformedGeo(caneSeg, Math.cos(a) * 0.65, 0.65, Math.sin(a) * 0.65, 0, -a, -tilt),
    );
  }
  caneSeg.dispose();

  const jaggedLeaf = new THREE.IcosahedronGeometry(0.95, 0);
  const thornLobes = [
    [0, 0.7, 0, 1.12],
    [0.85, 0.52, 0.25, 0.84],
    [-0.85, 0.5, 0.35, 0.82],
    [0.25, 0.52, 0.88, 0.84],
    [-0.3, 0.52, -0.88, 0.82],
    [0.65, 0.5, -0.7, 0.78],
    [0, 1.15, 0.02, 0.7],
  ];
  thornLobes.forEach(([x, y, z, r], i) => {
    thornLeafParts.push(transformedGeo(jaggedLeaf, x, y, z, i * 0.6, i * 0.9, i * 0.3, r, r * 0.78, r));
  });
  jaggedLeaf.dispose();

  const spikeGeo = new THREE.ConeGeometry(0.072, 0.52, 4, 1, true);
  spikeGeo.translate(0, 0.26, 0);
  const crimsonConeGeo = new THREE.ConeGeometry(0.06, 0.24, 4, 1, true);
  crimsonConeGeo.translate(0, 0.12, 0);

  for (let sp = 0; sp < 24; sp++) {
    const a = sp * 2.39996;
    const h = 0.3 + (sp / 24) * 1.16;
    const rad = h > 1.1 ? 0.52 : 1.38 - (h - 0.3) * 0.55;
    const sx = Math.cos(a) * rad;
    const sz = Math.sin(a) * rad;
    const outDir = new THREE.Vector3(sx, Math.max(0.25, h - 0.35), sz).normalize();
    const quat = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), outDir);
    const euler = new THREE.Euler().setFromQuaternion(quat);
    const sc = 0.9 + (sp % 3) * 0.22;

    thornSpikeParts.push(transformedGeo(spikeGeo, sx * 0.85, h, sz * 0.85, euler.x, euler.y, euler.z, sc, sc, sc));
    const tipPos = new THREE.Vector3(sx * 0.85, h, sz * 0.85).addScaledVector(outDir, 0.35 * sc);
    thornTipParts.push(transformedGeo(crimsonConeGeo, tipPos.x, tipPos.y, tipPos.z, euler.x, euler.y, euler.z, sc, sc, sc));
  }
  spikeGeo.dispose();
  crimsonConeGeo.dispose();

  const thornBranchGeo = mergeBufferGeometries(thornBranchParts);
  const thornLeafGeo = mergeBufferGeometries(thornLeafParts);
  const thornSpikeGeo = mergeBufferGeometries(thornSpikeParts);
  const thornTipGeo = mergeBufferGeometries(thornTipParts);
  [thornBranchParts, thornLeafParts, thornSpikeParts, thornTipParts].forEach((arr) => arr.forEach((g) => g.dispose()));

  const normWoodBerryGeo = mergeBufferGeometries([normWoodGeo, normBerryGeo], [0x5c3e26, 0xff3366]);
  const normFoliageGeo = mergeBufferGeometries([normInnerGeo, normOuterGeo], [0x227332, 0x43a845]);
  [normWoodGeo, normBerryGeo, normInnerGeo, normOuterGeo].forEach((g) => g.dispose());

  const thornWoodSpikesGeo = mergeBufferGeometries(
    [thornBranchGeo, thornSpikeGeo, thornTipGeo],
    [0x381e15, 0xd8ccb4, 0xa81c1c],
  );
  [thornBranchGeo, thornSpikeGeo, thornTipGeo].forEach((g) => g.dispose());

  const normWoodBerryMat = new THREE.MeshLambertMaterial({ vertexColors: true });
  const normFoliageMat = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide });

  const thornWoodSpikesMat = new THREE.MeshLambertMaterial({ vertexColors: true });
  const thornLeafMat = new THREE.MeshLambertMaterial({ color: 0x2f4725, side: THREE.DoubleSide });

  const normalEntries = [];
  const thornyEntries = [];
  const dummy = new THREE.Object3D();

  for (let i = 0; i < bushCount; i++) {
    const scale = 0.95 + Math.random() * 0.4;
    const radius = 1.65 * scale;
    let x, z, valid = false, attempts = 0;
    while (!valid && attempts < 80) {
      attempts++;
      x = (Math.random() - 0.5) * areaSize;
      z = (Math.random() - 0.5) * areaSize;
      if (x * x + z * z < 144) continue;
      if (isInShopArea(x, z) || isNearBarrier(x, z)) continue;

      let overlap = false;
      for (const t of treeColliders) {
        const dx = x - t.x;
        const dz = z - t.z;
        const minR = t.radius + radius + 0.6;
        if (dx * dx + dz * dz < minR * minR) {
          overlap = true;
          break;
        }
      }
      if (!overlap) {
        for (const b of bushList) {
          const dx = x - b.x;
          const dz = z - b.z;
          const minR = b.radius + radius + 0.8;
          if (dx * dx + dz * dz < minR * minR) {
            overlap = true;
            break;
          }
        }
      }
      if (!overlap) valid = true;
    }
    if (!valid) continue;

    const isThorny = Math.random() < thornyChance;
    const rotY = Math.random() * Math.PI * 2;
    dummy.position.set(x, terrain.heightAt(x, z), z);
    dummy.rotation.set(0, rotY, 0);
    dummy.scale.set(scale, scale, scale);
    dummy.updateMatrix();

    const hp = CONFIG.bushBaseHp * scale;
    const entry = {
      x, z, y: dummy.position.y, matrix: dummy.matrix.clone(), instances: [],
      type: "bush", radius, height: 1.8 * scale, isThorny,
      hp, maxHp: hp, alive: true, respawnTimer: 0,
    };
    if (isThorny) thornyEntries.push(entry);
    else normalEntries.push(entry);

    bushList.push(entry);
  }

  const bushChunks = [];
  addChunkedInstanced(
    scene,
    areaSize,
    4,
    normalEntries,
    [
      [normWoodBerryGeo, normWoodBerryMat],
      [normFoliageGeo, normFoliageMat],
    ],
    bushChunks,
    114,
  );

  addChunkedInstanced(
    scene,
    areaSize,
    4,
    thornyEntries,
    [
      [thornWoodSpikesGeo, thornWoodSpikesMat],
      [thornLeafGeo, thornLeafMat],
    ],
    bushChunks,
    114,
  );

  bushList.chunks = bushChunks;
  return bushList;
}

const TREE_VISIBLE_DIST_SQ = 122 * 122;

export function updateWorldVisibility(playerPos, treeColliders, chunks) {
  const px = playerPos.x;
  const pz = playerPos.z;
  if (chunks) {
    for (let i = 0; i < chunks.length; i++) {
      const c = chunks[i];
      const dx = c.cx - px;
      const dz = c.cz - pz;
      c.mesh.visible = dx * dx + dz * dz <= c.maxDistSq;
    }
  }
  if (treeColliders) {
    for (let i = 0; i < treeColliders.length; i++) {
      const t = treeColliders[i];
      if (!t.alive) continue;
      const dx = t.x - px;
      const dz = t.z - pz;
      t.meshGroup.visible = dx * dx + dz * dz <= TREE_VISIBLE_DIST_SQ;
    }
  }
}

const hiddenPlant = new THREE.Matrix4().makeScale(0, 0, 0);

export function setPlantAlive(plant, alive) {
  plant.alive = alive;
  if (plant.meshGroup) {
    plant.meshGroup.visible = alive;
    plant.hpSprite.visible = false;
  } else {
    for (const { mesh, index } of plant.instances) {
      mesh.setMatrixAt(index, alive ? plant.matrix : hiddenPlant);
      mesh.instanceMatrix.needsUpdate = true;
    }
  }
}

export function createShop(radius) {
  const group = new THREE.Group();
  const kioskGroup = new THREE.Group();

  const woodMat = new THREE.MeshStandardMaterial({
    color: 0x7b3f00,
    roughness: 0.85,
  });
  const woodDarkMat = new THREE.MeshStandardMaterial({
    color: 0x5c2e00,
    roughness: 0.9,
  });
  const metalMat = new THREE.MeshStandardMaterial({
    color: 0x333333,
    roughness: 0.4,
    metalness: 0.6,
  });
  const roofMat = new THREE.MeshStandardMaterial({
    color: 0x1a1a1a,
    roughness: 0.7,
  });
  const glassMat = new THREE.MeshPhongMaterial({
    color: 0x334466,
    shininess: 90,
    specular: 0x99ccff,
    transparent: true,
    opacity: 0.5,
  });
  const concreteMat = new THREE.MeshStandardMaterial({
    color: 0x888888,
    roughness: 0.9,
  });
  const trimMat = new THREE.MeshStandardMaterial({
    color: 0x222222,
    roughness: 0.5,
    metalness: 0.5,
  });

  const foundation = new THREE.Mesh(
    new THREE.BoxGeometry(8.8, 0.3, 7.8),
    concreteMat,
  );
  foundation.position.y = 0.15;
  kioskGroup.add(foundation);

  const base = new THREE.Mesh(new THREE.BoxGeometry(7.5, 5.2, 6.5), woodMat);
  base.position.y = 2.9;
  kioskGroup.add(base);

  for (let i = 0; i < 5; i++) {
    const y = 1.0 + i * 0.85;
    const plankF = new THREE.Mesh(
      new THREE.BoxGeometry(7.6, 0.08, 0.04),
      woodDarkMat,
    );
    plankF.position.set(0, y, 3.27);
    kioskGroup.add(plankF);

    const plankB = new THREE.Mesh(
      new THREE.BoxGeometry(7.6, 0.08, 0.04),
      woodDarkMat,
    );
    plankB.position.set(0, y, -3.27);
    kioskGroup.add(plankB);

    const plankR = new THREE.Mesh(
      new THREE.BoxGeometry(0.04, 0.08, 6.6),
      woodDarkMat,
    );
    plankR.position.set(3.77, y, 0);
    kioskGroup.add(plankR);

    if (y > 2.7) {
      const plankL = new THREE.Mesh(
        new THREE.BoxGeometry(0.04, 0.08, 6.6),
        woodDarkMat,
      );
      plankL.position.set(-3.77, y, 0);
      kioskGroup.add(plankL);
    } else {
      const plankL1 = new THREE.Mesh(
        new THREE.BoxGeometry(0.04, 0.08, 1.22),
        woodDarkMat,
      );
      plankL1.position.set(-3.77, y, 2.68);
      kioskGroup.add(plankL1);
      const plankL2 = new THREE.Mesh(
        new THREE.BoxGeometry(0.04, 0.08, 4.22),
        woodDarkMat,
      );
      plankL2.position.set(-3.77, y, -1.19);
      kioskGroup.add(plankL2);
    }
  }

  const trim1 = new THREE.Mesh(
    new THREE.BoxGeometry(7.6, 0.15, 0.08),
    metalMat,
  );
  trim1.position.set(0, 5.35, 3.24);
  kioskGroup.add(trim1);

  const trim2 = new THREE.Mesh(
    new THREE.BoxGeometry(7.6, 0.15, 0.08),
    metalMat,
  );
  trim2.position.set(0, 0.45, 3.24);
  kioskGroup.add(trim2);

  const windowFrame = new THREE.Mesh(
    new THREE.BoxGeometry(5.2, 2.2, 0.18),
    metalMat,
  );
  windowFrame.position.set(0, 2.1, 3.26);
  kioskGroup.add(windowFrame);

  const windowGlass = new THREE.Mesh(
    new THREE.BoxGeometry(4.8, 1.8, 0.08),
    glassMat,
  );
  windowGlass.position.set(0, 2.1, 3.29);
  kioskGroup.add(windowGlass);

  const counter = new THREE.Mesh(
    new THREE.BoxGeometry(5, 0.12, 0.8),
    woodDarkMat,
  );
  counter.position.set(0, 1.15, 2.8);
  kioskGroup.add(counter);

  const counterFront = new THREE.Mesh(
    new THREE.BoxGeometry(5, 1.1, 0.12),
    woodMat,
  );
  counterFront.position.set(0, 0.6, 3.26);
  kioskGroup.add(counterFront);

  const doorMat = new THREE.MeshStandardMaterial({
    color: 0x5c2e00,
    roughness: 0.9,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
  });
  const door = new THREE.Mesh(new THREE.BoxGeometry(0.06, 2.3, 1.15), doorMat);
  door.position.set(-3.76, 1.55, 1.5);
  kioskGroup.add(door);

  const doorFrameMat = new THREE.MeshStandardMaterial({
    color: 0x333333,
    roughness: 0.4,
    metalness: 0.6,
    polygonOffset: true,
    polygonOffsetFactor: -4,
    polygonOffsetUnits: -4,
  });
  const doorFrame = new THREE.Mesh(
    new THREE.BoxGeometry(0.04, 2.45, 1.32),
    doorFrameMat,
  );
  doorFrame.position.set(-3.77, 1.55, 1.5);
  kioskGroup.add(doorFrame);

  const doorKnob = new THREE.Mesh(
    new THREE.SphereGeometry(0.08, 8, 8),
    new THREE.MeshStandardMaterial({
      color: 0xffcc00,
      metalness: 1,
      roughness: 0.2,
    }),
  );
  doorKnob.position.set(-3.74, 1.5, 1.1);
  kioskGroup.add(doorKnob);

  const roofBase = new THREE.Mesh(
    new THREE.BoxGeometry(8.2, 0.3, 7.2),
    roofMat,
  );
  roofBase.position.y = 5.5;
  kioskGroup.add(roofBase);

  const roofCone = new THREE.Mesh(new THREE.ConeGeometry(6.5, 2.8, 4), roofMat);
  roofCone.position.y = 7.05;
  roofCone.rotation.y = Math.PI / 4;
  kioskGroup.add(roofCone);

  const chimney = new THREE.Mesh(
    new THREE.BoxGeometry(0.4, 1.5, 0.4),
    concreteMat,
  );
  chimney.position.set(1.5, 7.8, -1.5);
  kioskGroup.add(chimney);

  const chimneyTop = new THREE.Mesh(
    new THREE.BoxGeometry(0.55, 0.15, 0.55),
    metalMat,
  );
  chimneyTop.position.set(1.5, 8.6, -1.5);
  kioskGroup.add(chimneyTop);

  const flowerPotMat = new THREE.MeshStandardMaterial({
    color: 0xcc6633,
    roughness: 0.8,
  });
  const soilMat = new THREE.MeshStandardMaterial({ color: 0x3a2414, roughness: 0.95 });
  const potLeafMat = new THREE.MeshLambertMaterial({ color: 0x2d8a2d });
  const flowerMat1 = new THREE.MeshLambertMaterial({ color: 0xff4488 });
  const flowerMat2 = new THREE.MeshLambertMaterial({ color: 0xffff44 });
  const flowerCenterMat = new THREE.MeshLambertMaterial({ color: 0xffaa00 });
  for (let side = -1; side <= 1; side += 2) {
    const px = side * 2.8;
    const pz = 3.65;
    addPart(kioskGroup, new THREE.CylinderGeometry(0.3, 0.22, 0.4, 10), flowerPotMat, px, 0.5, pz);
    addPart(kioskGroup, new THREE.CylinderGeometry(0.33, 0.31, 0.08, 10), flowerPotMat, px, 0.68, pz);
    addPart(kioskGroup, new THREE.CylinderGeometry(0.24, 0.275, 0.032, 10), soilMat, px, 0.732, pz);
    for (let l = 0; l < 5; l++) {
      const a = (l / 5) * Math.PI * 2;
      addPart(kioskGroup, new THREE.ConeGeometry(0.12, 0.34, 4), potLeafMat, px + Math.cos(a) * 0.16, 0.85, pz + Math.sin(a) * 0.16, 0, -a, -0.55);
    }
    const petalMat = side === -1 ? flowerMat1 : flowerMat2;
    for (let p = 0; p < 6; p++) {
      const a = (p / 6) * Math.PI * 2;
      addPart(kioskGroup, new THREE.DodecahedronGeometry(0.16, 0), petalMat, px + Math.cos(a) * 0.22, 1.06, pz + Math.sin(a) * 0.22);
    }
    addPart(kioskGroup, new THREE.DodecahedronGeometry(0.14, 0), flowerCenterMat, px, 1.13, pz);
  }

  const signGroup = new THREE.Group();
  signGroup.position.set(0, 4.58, 3.3);

  const signBackMat = new THREE.MeshStandardMaterial({
    color: 0x052810,
    roughness: 0.75,
    metalness: 0.25,
  });
  const signNeonBorderMat = new THREE.MeshStandardMaterial({
    color: 0x00ff44,
    emissive: 0x00ee44,
    emissiveIntensity: 0.9,
    roughness: 0.3,
  });
  const letterFrontMat = new THREE.MeshStandardMaterial({
    color: 0x33ff66,
    emissive: 0x00ff44,
    emissiveIntensity: 0.85,
    roughness: 0.2,
    metalness: 0.2,
  });
  const letterSideMat = new THREE.MeshStandardMaterial({
    color: 0x006622,
    emissive: 0x00280a,
    emissiveIntensity: 0.45,
    roughness: 0.35,
    metalness: 0.75,
  });
  const swordBladeMat = new THREE.MeshStandardMaterial({
    color: 0xd8e0e8,
    metalness: 0.92,
    roughness: 0.2,
    emissive: 0x223322,
    emissiveIntensity: 0.2,
  });
  const swordGoldMat = new THREE.MeshStandardMaterial({
    color: 0xffcc22,
    metalness: 0.88,
    roughness: 0.25,
  });

  addPart(signGroup, new THREE.BoxGeometry(5.15, 1.12, 0.14), signBackMat, 0, 0, 0);
  addPart(signGroup, new THREE.BoxGeometry(5.36, 0.12, 0.26), trimMat, 0, 0.56, 0.06);
  addPart(signGroup, new THREE.BoxGeometry(5.36, 0.12, 0.26), trimMat, 0, -0.56, 0.06);
  addPart(signGroup, new THREE.BoxGeometry(0.14, 1.24, 0.26), trimMat, -2.61, 0, 0.06);
  addPart(signGroup, new THREE.BoxGeometry(0.14, 1.24, 0.26), trimMat, 2.61, 0, 0.06);

  addPart(signGroup, new THREE.BoxGeometry(5.06, 0.045, 0.06), signNeonBorderMat, 0, 0.48, 0.1);
  addPart(signGroup, new THREE.BoxGeometry(5.06, 0.045, 0.06), signNeonBorderMat, 0, -0.48, 0.1);
  addPart(signGroup, new THREE.BoxGeometry(0.045, 1.0, 0.06), signNeonBorderMat, -2.51, 0, 0.1);
  addPart(signGroup, new THREE.BoxGeometry(0.045, 1.0, 0.06), signNeonBorderMat, 2.51, 0, 0.1);

  for (const [bx, by] of [
    [-2.58, 0.55],
    [2.58, 0.55],
    [-2.58, -0.55],
    [2.58, -0.55],
  ]) {
    addPart(signGroup, new THREE.CylinderGeometry(0.035, 0.035, 0.06, 8), swordGoldMat, bx, by, 0.2, Math.PI / 2);
  }

  const extrudeSettings = {
    depth: 0.15,
    bevelEnabled: true,
    bevelThickness: 0.025,
    bevelSize: 0.02,
    bevelSegments: 2,
  };

  const makeShapeFromPts = (pts, holePts = null) => {
    const shape = new THREE.Shape();
    shape.moveTo(pts[0][0], pts[0][1]);
    for (let i = 1; i < pts.length; i++) shape.lineTo(pts[i][0], pts[i][1]);
    shape.closePath();
    if (holePts) {
      const hole = new THREE.Path();
      hole.moveTo(holePts[0][0], holePts[0][1]);
      for (let i = 1; i < holePts.length; i++) hole.lineTo(holePts[i][0], holePts[i][1]);
      hole.closePath();
      shape.holes.push(hole);
    }
    return new THREE.ExtrudeGeometry(shape, extrudeSettings);
  };

  const letterDefs = [
    {
      x: -1.17,
      geo: makeShapeFromPts([
        [-0.24, -0.36],
        [0.16, -0.36],
        [0.26, -0.26],
        [0.26, -0.02],
        [0.16, 0.07],
        [-0.1, 0.07],
        [-0.1, 0.22],
        [0.24, 0.22],
        [0.24, 0.36],
        [-0.16, 0.36],
        [-0.26, 0.26],
        [-0.26, 0.02],
        [-0.16, -0.07],
        [0.1, -0.07],
        [0.1, -0.22],
        [-0.24, -0.22],
      ]),
    },
    {
      x: -0.39,
      geo: makeShapeFromPts([
        [-0.26, -0.36],
        [-0.1, -0.36],
        [-0.1, -0.08],
        [0.1, -0.08],
        [0.1, -0.36],
        [0.26, -0.36],
        [0.26, 0.36],
        [0.1, 0.36],
        [0.1, 0.08],
        [-0.1, 0.08],
        [-0.1, 0.36],
        [-0.26, 0.36],
      ]),
    },
    {
      x: 0.39,
      geo: makeShapeFromPts(
        [
          [-0.16, -0.36],
          [0.16, -0.36],
          [0.26, -0.26],
          [0.26, 0.26],
          [0.16, 0.36],
          [-0.16, 0.36],
          [-0.26, 0.26],
          [-0.26, -0.26],
        ],
        [
          [-0.07, -0.21],
          [-0.11, -0.17],
          [-0.11, 0.17],
          [-0.07, 0.21],
          [0.07, 0.21],
          [0.11, 0.17],
          [0.11, -0.17],
          [0.07, -0.21],
        ],
      ),
    },
    {
      x: 1.17,
      geo: makeShapeFromPts(
        [
          [-0.26, -0.36],
          [-0.1, -0.36],
          [-0.1, -0.04],
          [0.16, -0.04],
          [0.26, 0.06],
          [0.26, 0.26],
          [0.16, 0.36],
          [-0.26, 0.36],
        ],
        [
          [-0.1, 0.08],
          [-0.1, 0.24],
          [0.07, 0.24],
          [0.11, 0.2],
          [0.11, 0.12],
          [0.07, 0.08],
        ],
      ),
    },
  ];

  const letterMats = [letterFrontMat, letterSideMat];
  for (const l of letterDefs) {
    const m = new THREE.Mesh(l.geo, letterMats);
    m.position.set(l.x, 0, 0.06);
    signGroup.add(m);
  }

  const addCrossedSwords = (cx) => {
    const pair = new THREE.Group();
    pair.position.set(cx, 0, 0.13);
    for (const rotZ of [-0.62, 0.62]) {
      const sword = new THREE.Group();
      sword.rotation.z = rotZ;
      sword.position.z = rotZ > 0 ? 0.025 : -0.025;
      addPart(sword, new THREE.BoxGeometry(0.065, 0.56, 0.04), swordBladeMat, 0, 0.08, 0);
      addPart(sword, new THREE.ConeGeometry(0.046, 0.12, 4), swordBladeMat, 0, 0.42, 0, 0, Math.PI / 4, 0);
      addPart(sword, new THREE.BoxGeometry(0.22, 0.045, 0.06), swordGoldMat, 0, -0.2, 0);
      addPart(sword, new THREE.CylinderGeometry(0.024, 0.024, 0.14, 8), woodDarkMat, 0, -0.29, 0);
      addPart(sword, new THREE.SphereGeometry(0.036, 8, 8), swordGoldMat, 0, -0.37, 0);
      pair.add(sword);
    }
    signGroup.add(pair);
  };
  addCrossedSwords(-1.98);
  addCrossedSwords(1.98);

  kioskGroup.add(signGroup);

  const lampPost = new THREE.Mesh(
    new THREE.CylinderGeometry(0.06, 0.06, 3.6, 8),
    metalMat,
  );
  lampPost.position.set(4.5, 1.8, 4.0);
  kioskGroup.add(lampPost);

  const lampArm = new THREE.Mesh(
    new THREE.BoxGeometry(0.06, 0.06, 1.26),
    metalMat,
  );
  lampArm.position.set(4.5, 3.57, 3.37);
  kioskGroup.add(lampArm);

  const lampHead = new THREE.Mesh(
    new THREE.CylinderGeometry(0.22, 0.18, 0.3, 8),
    metalMat,
  );
  lampHead.position.set(4.5, 3.45, 2.74);
  kioskGroup.add(lampHead);

  const lampLight = new THREE.Mesh(
    new THREE.SphereGeometry(0.15, 8, 8),
    new THREE.MeshBasicMaterial({ color: 0xffffcc }),
  );
  lampLight.position.set(4.5, 3.3, 2.74);
  kioskGroup.add(lampLight);

  optimizeStaticGroup(kioskGroup);
  group.add(kioskGroup);

  const barrierGeo = new THREE.CylinderGeometry(
    radius,
    radius,
    CONFIG.shopHeight,
    32,
    1,
    true,
  );
  const barrierMat = new THREE.MeshBasicMaterial({
    color: 0xff0000,
    transparent: true,
    opacity: 0.2,
    side: THREE.DoubleSide,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const barrierMesh = new THREE.Mesh(barrierGeo, barrierMat);
  barrierMesh.position.y = CONFIG.shopHeight / 2;
  group.add(barrierMesh);

  const ringGeo = new THREE.RingGeometry(radius - 0.3, radius, 32);
  const ringMat = new THREE.MeshBasicMaterial({
    color: 0xff0000,
    side: THREE.DoubleSide,
  });
  const ring = new THREE.Mesh(ringGeo, ringMat);
  ring.rotation.x = -Math.PI / 2;
  ring.position.y = 0.05;
  group.add(ring);

  kioskGroup.traverse((c) => {
    c.updateMatrix();
    c.matrixAutoUpdate = false;
  });
  barrierMesh.updateMatrix();
  barrierMesh.matrixAutoUpdate = false;
  ring.updateMatrix();
  ring.matrixAutoUpdate = false;

  return group;
}

let COIN_CACHE = null;

function getCoinCache() {
  if (COIN_CACHE) return COIN_CACHE;

  const fieldGeo = new THREE.CylinderGeometry(0.39, 0.39, 0.068, 16);
  fieldGeo.rotateX(Math.PI / 2);

  const reliefParts = [];

  const edgeBand = new THREE.CylinderGeometry(0.415, 0.415, 0.078, 16, 1, true);
  edgeBand.rotateX(Math.PI / 2);
  reliefParts.push(edgeBand);

  const reedRaw = new THREE.BoxGeometry(0.02, 0.02, 0.08);
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2;
    reliefParts.push(transformedGeo(reedRaw, Math.cos(a) * 0.416, Math.sin(a) * 0.416, 0, 0, 0, a));
  }
  reedRaw.dispose();

  const outerTorus = new THREE.TorusGeometry(0.39, 0.026, 3, 16);
  reliefParts.push(transformedGeo(outerTorus, 0, 0, 0.03));
  reliefParts.push(transformedGeo(outerTorus, 0, 0, -0.03));
  outerTorus.dispose();

  const innerRingF = new THREE.RingGeometry(0.228, 0.252, 16);
  reliefParts.push(transformedGeo(innerRingF, 0, 0, 0.036));
  reliefParts.push(transformedGeo(innerRingF, 0, 0, 0.036, 0, Math.PI, 0));
  reliefParts[reliefParts.length - 1].translate(0, 0, -0.072);
  innerRingF.dispose();

  const beadRaw = new THREE.OctahedronGeometry(0.016, 0);
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    reliefParts.push(transformedGeo(beadRaw, Math.cos(a) * 0.312, Math.sin(a) * 0.312, 0, 0, 0, 0, 1, 1, 2.7));
  }
  beadRaw.dispose();

  const sShape = new THREE.Shape();
  const sPts = [
    [-0.09, -0.13], [0.065, -0.13], [0.1, -0.095], [0.1, -0.01],
    [0.06, 0.024], [-0.045, 0.024], [-0.045, 0.082], [0.09, 0.082],
    [0.09, 0.13], [-0.065, 0.13], [-0.1, 0.095], [-0.1, 0.01],
    [-0.06, -0.024], [0.045, -0.024], [0.045, -0.082], [-0.09, -0.082],
  ];
  sShape.moveTo(sPts[0][0], sPts[0][1]);
  for (let i = 1; i < sPts.length; i++) sShape.lineTo(sPts[i][0], sPts[i][1]);
  sShape.closePath();

  const dollarSGeo = new THREE.ExtrudeGeometry(sShape, {
    depth: 0.018,
    bevelEnabled: false,
  });
  const spineRaw = new THREE.BoxGeometry(0.032, 0.34, 0.018);

  reliefParts.push(transformedGeo(dollarSGeo, 0, 0, 0.029));
  reliefParts.push(transformedGeo(dollarSGeo, 0, 0, -0.029, 0, Math.PI, 0));
  reliefParts.push(transformedGeo(spineRaw, 0, 0, 0.038));
  reliefParts.push(transformedGeo(spineRaw, 0, 0, -0.038));
  dollarSGeo.dispose();
  spineRaw.dispose();

  const reliefGeo = mergeBufferGeometries(reliefParts);
  reliefParts.forEach((g) => g.dispose());

  const coinGeo = mergeBufferGeometries([fieldGeo, reliefGeo], [0xd9a218, 0xffe042]);
  fieldGeo.dispose();
  reliefGeo.dispose();

  const coinMat = new THREE.MeshPhongMaterial({
    vertexColors: true,
    shininess: 90,
    specular: 0xffe885,
    emissive: 0x6a4c00,
    emissiveIntensity: 0.34,
  });

  COIN_CACHE = { coinGeo, coinMat };
  return COIN_CACHE;
}

export function createCoin() {
  const { coinGeo, coinMat } = getCoinCache();
  const coinMesh = new THREE.Mesh(coinGeo, coinMat);
  coinMesh.position.y = 1.0;
  return coinMesh;
}

const PROJECTILE_GEO_CACHE = {};
let SHARED_PROJECTILE_MAT = null;

function getProjectileAssets(weaponId) {
  if (!SHARED_PROJECTILE_MAT) {
    SHARED_PROJECTILE_MAT = new THREE.MeshBasicMaterial({ vertexColors: true });
  }
  if (PROJECTILE_GEO_CACHE[weaponId]) {
    return { geo: PROJECTILE_GEO_CACHE[weaponId], mat: SHARED_PROJECTILE_MAT };
  }

  const parts = [];
  const colors = [];
  const push = (raw, hex, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) => {
    parts.push(transformedGeo(raw, x, y, z, rx, ry, rz));
    colors.push(hex);
    raw.dispose();
  };

  if (weaponId === 1) {
    push(new THREE.ConeGeometry(0.036, 0.14, 7), 0xd97328, 0, 0, 0.18, Math.PI / 2);
    push(new THREE.CylinderGeometry(0.036, 0.036, 0.16, 7), 0xd4a428, 0, 0, 0.03, Math.PI / 2);
    push(new THREE.ConeGeometry(0.025, 0.24, 6), 0xffee55, 0, 0, -0.17, -Math.PI / 2);
  } else if (weaponId === 2) {
    push(new THREE.OctahedronGeometry(0.055, 0), 0x9aa4b2, 0, 0, 0.12);
    push(new THREE.CylinderGeometry(0.038, 0.015, 0.22, 6), 0xff7722, 0, 0, -0.02, Math.PI / 2);
    push(new THREE.ConeGeometry(0.018, 0.18, 5), 0xffcc44, 0, 0, -0.22, -Math.PI / 2);
  } else if (weaponId === 3) {
    push(new THREE.ConeGeometry(0.034, 0.16, 6), 0xe68a28, 0, 0, 0.24, Math.PI / 2);
    push(new THREE.CylinderGeometry(0.034, 0.034, 0.18, 6), 0x3b3f4a, 0, 0, 0.07, Math.PI / 2);
    push(new THREE.CylinderGeometry(0.028, 0.012, 0.34, 6), 0xcc44ff, 0, 0, -0.19, Math.PI / 2);
  } else if (weaponId === 4) {
    push(new THREE.ConeGeometry(0.034, 0.18, 7), 0xd96b22, 0, 0, 0.22, Math.PI / 2);
    push(new THREE.CylinderGeometry(0.034, 0.034, 0.16, 7), 0xc89a2a, 0, 0, 0.05, Math.PI / 2);
    push(new THREE.ConeGeometry(0.024, 0.28, 6), 0xffaa11, 0, 0, -0.17, -Math.PI / 2);
  } else if (weaponId === 5) {
    push(new THREE.ConeGeometry(0.04, 0.24, 7), 0x44e0ff, 0, 0, 0.32, Math.PI / 2);
    push(new THREE.CylinderGeometry(0.04, 0.04, 0.24, 7), 0x262d38, 0, 0, 0.08, Math.PI / 2);
    push(new THREE.CylinderGeometry(0.036, 0.016, 0.42, 7), 0x00ccff, 0, 0, -0.25, Math.PI / 2);
  } else if (weaponId === 7 || weaponId === 8 || weaponId === 10) {
    const acid = weaponId === 7;
    const color = weaponId === 10 ? 0xffaa0d : acid ? 0x93ee13 : 0x29baff;
    push(new THREE.IcosahedronGeometry(acid ? 0.17 : 0.13, 1), color);
    push(new THREE.IcosahedronGeometry(0.059, 0), acid ? 0xf2ff8c : 0xeaffff, -0.055, 0.082, 0.067);
    push(new THREE.ConeGeometry(0.125, 0.57, 7), color, 0, 0, -0.27, -Math.PI / 2);
    for (let i = 0; i < 4; i++) {
      push(new THREE.OctahedronGeometry(0.035), color, 0.1 * Math.cos(i * 2), 0.1 * Math.sin(i * 2), -0.16 - 0.1 * i);
    }
  } else {
    push(new THREE.ConeGeometry(0.11, 0.28, 10), 0xcc2222, 0, 0, 0.4, Math.PI / 2);
    push(new THREE.CylinderGeometry(0.112, 0.112, 0.05, 10), 0xffcc11, 0, 0, 0.24, Math.PI / 2);
    push(new THREE.CylinderGeometry(0.075, 0.11, 0.14, 10), 0x3b5432, 0, 0, 0.15, Math.PI / 2);
    push(new THREE.CylinderGeometry(0.072, 0.072, 0.36, 10), 0x2c3f2c, 0, 0, -0.1, Math.PI / 2);
    push(new THREE.CylinderGeometry(0.082, 0.082, 0.05, 8), 0x777c84, 0, 0, -0.26, Math.PI / 2);
    push(new THREE.BoxGeometry(0.018, 0.28, 0.14), 0x222629, 0, 0, -0.24);
    push(new THREE.BoxGeometry(0.28, 0.018, 0.14), 0x222629, 0, 0, -0.24);
    push(new THREE.ConeGeometry(0.075, 0.38, 7), 0xff7700, 0, 0, -0.47, -Math.PI / 2);
    push(new THREE.ConeGeometry(0.042, 0.24, 6), 0xffff77, 0, 0, -0.41, -Math.PI / 2);
  }

  const merged = mergeBufferGeometries(parts, colors);
  parts.forEach((g) => g.dispose());
  PROJECTILE_GEO_CACHE[weaponId] = merged;
  return { geo: merged, mat: SHARED_PROJECTILE_MAT };
}

export function createProjectileMesh(weaponId) {
  const { geo, mat } = getProjectileAssets(weaponId);
  return new THREE.Mesh(geo, mat);
}

let EXPLOSION_CACHE = null;

function getExplosionCache() {
  if (EXPLOSION_CACHE) return EXPLOSION_CACHE;

  const coreGeo = new THREE.IcosahedronGeometry(0.45, 1);

  const fireParts = [];
  const fireColors = [];
  const lobeRaw = new THREE.DodecahedronGeometry(1, 0);
  const fireSpecs = [
    [0, 0.05, 0, 0.62, 0xffaa00],
    [0.36, 0.22, 0.24, 0.42, 0xff5500],
    [-0.38, 0.18, 0.28, 0.4, 0xff7700],
    [0.24, 0.25, -0.36, 0.44, 0xff4400],
    [-0.28, 0.2, -0.32, 0.38, 0xffcc22],
    [0.05, 0.52, 0.04, 0.45, 0xff8800],
    [0.42, -0.05, -0.08, 0.36, 0xcc2200],
    [-0.4, -0.04, -0.06, 0.34, 0xe03300],
  ];
  for (let i = 0; i < fireSpecs.length; i++) {
    const [x, y, z, r, hex] = fireSpecs[i];
    fireParts.push(transformedGeo(lobeRaw, x, y, z, i * 0.5, i * 0.8, 0, r, r, r));
    fireColors.push(hex);
  }
  const fireGeo = mergeBufferGeometries(fireParts, fireColors);
  fireParts.forEach((g) => g.dispose());

  const ringGeo = new THREE.RingGeometry(0.68, 1.0, 20);
  ringGeo.rotateX(-Math.PI / 2);

  const debrisParts = [];
  const debrisColors = [];
  const shardRaw = new THREE.ConeGeometry(0.11, 0.38, 4);
  for (let s = 0; s < 8; s++) {
    const a = (s / 8) * Math.PI * 2 + 0.2;
    const elev = (s % 3) * 0.22 + 0.1;
    debrisParts.push(
      transformedGeo(
        lobeRaw,
        Math.cos(a) * 0.65,
        elev,
        Math.sin(a) * 0.65,
        s * 0.6,
        s * 0.9,
        0,
        0.28,
        0.28,
        0.28,
      ),
    );
    debrisColors.push(s % 2 === 0 ? 0x2a2420 : 0x3d3530);

    const sa = a + 0.35;
    debrisParts.push(
      transformedGeo(
        shardRaw,
        Math.cos(sa) * 0.82,
        elev + 0.15,
        Math.sin(sa) * 0.82,
        elev * 1.4,
        -sa,
        -1.1,
      ),
    );
    debrisColors.push(0x6e665c);
  }
  lobeRaw.dispose();
  shardRaw.dispose();
  const debrisGeo = mergeBufferGeometries(debrisParts, debrisColors);
  debrisParts.forEach((g) => g.dispose());

  EXPLOSION_CACHE = { coreGeo, fireGeo, ringGeo, debrisGeo };
  return EXPLOSION_CACHE;
}

export function createExplosionEffect() {
  const { coreGeo, fireGeo, ringGeo, debrisGeo } = getExplosionCache();
  const group = new THREE.Group();

  const coreMat = new THREE.MeshBasicMaterial({
    color: 0xffffcc,
    transparent: true,
    opacity: 0.95,
    depthWrite: false,
  });
  const fireMat = new THREE.MeshBasicMaterial({
    vertexColors: true,
    transparent: true,
    opacity: 0.9,
    depthWrite: false,
  });
  const ringMat = new THREE.MeshBasicMaterial({
    color: 0xff9933,
    transparent: true,
    opacity: 0.75,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const debrisMat = new THREE.MeshLambertMaterial({
    vertexColors: true,
    transparent: true,
    opacity: 0.85,
  });

  const coreMesh = new THREE.Mesh(coreGeo, coreMat);
  const fireMesh = new THREE.Mesh(fireGeo, fireMat);
  const ringMesh = new THREE.Mesh(ringGeo, ringMat);
  const debrisMesh = new THREE.Mesh(debrisGeo, debrisMat);
  ringMesh.position.y = 0.08;

  group.add(coreMesh, fireMesh, ringMesh, debrisMesh);
  group.userData.parts = { coreMesh, fireMesh, ringMesh, debrisMesh };
  group.userData.mats = [coreMat, fireMat, ringMat, debrisMat];
  return group;
}
