import * as THREE from "three";
import { CONFIG, terrain } from "./config.js";
import { optimizeStaticGroup } from "./utils.js";
import { FARM, tendBee } from "./apiary.js";

const amber = 0xffac18, gold = 0xffdd4e, dark = 0x292133, wood = 0x89401c;
const white = 0xf1faff, blue = 0x1d7992;
const materials = new Map();

function part(group, geometry, color, x, y, z) {
  if (!materials.has(color)) materials.set(color, new THREE.MeshLambertMaterial({ color }));
  const mesh = new THREE.Mesh(geometry, materials.get(color));
  mesh.position.set(x, y, z);
  group.add(mesh);
  return mesh;
}

function box(group, color, w, h, d, x, y, z) {
  return part(group, new THREE.BoxGeometry(w, h, d), color, x, y, z);
}

function oval(group, color, w, h, d, x, y, z) {
  const mesh = part(group, new THREE.SphereGeometry(1, 14, 10), color, x, y, z);
  mesh.scale.set(w, h, d);
  return mesh;
}

function cylinder(group, color, r, height, x, y, z, sides = 16) {
  return part(group, new THREE.CylinderGeometry(r, r, height, sides), color, x, y, z);
}

function sign(label, color) {
  const canvas = document.createElement("canvas");
  canvas.width = 512;
  canvas.height = 112;
  const ctx = canvas.getContext("2d");
  ctx.fillStyle = "#121522ee";
  ctx.beginPath();
  ctx.roundRect(6, 6, 500, 100, 24);
  ctx.fill();
  ctx.lineWidth = 6;
  ctx.strokeStyle = ctx.fillStyle = color;
  ctx.stroke();
  ctx.font = "bold 55px Arial";
  ctx.textAlign = "center";
  ctx.fillText(label, 256, 76);
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map, depthWrite: false }));
  sprite.scale.set(2.45, 0.54, 1);
  sprite.position.y = 2.95;
  return sprite;
}

function station(scene, site, nest) {
  const root = new THREE.Group();
  let height = terrain.heightAt(site.x, site.z);
  for (let i = 0; i < 8; i++) {
    const a = i * Math.PI / 4;
    height = Math.max(height, terrain.heightAt(site.x + 1.4 * Math.cos(a), site.z + 1.4 * Math.sin(a)) - .1);
  }
  root.position.set(site.x, height, site.z);
  const edge = nest ? 0x48dfe1 : amber;
  cylinder(root, wood, 1.37, .95, 0, -.29, 0, 8);
  cylinder(root, edge, 1.4, .055, 0, .2, 0, 8);
  cylinder(root, 0x3f2930, 1.29, .04, 0, .24, 0, 8);
  for (let i = 0; i < 8; i++) {
    const a = (i + .5) * Math.PI / 4;
    cylinder(root, edge, .06, .08, 1.15 * Math.cos(a), .25, 1.15 * Math.sin(a), 6);
  }
  if (nest) {
    cylinder(root, blue, .57, .46, 0, .47, 0, 8);
    cylinder(root, edge, .63, .08, 0, .7, 0, 8);
    cylinder(root, wood, .73, .17, 0, .82, 0, 12);
    const profile = [
      [.65, .89], [.65, .987], [.62, 1.018],
      [.48, 1.018], [.45, .987], [.45, .89],
    ].map(([r, y]) => new THREE.Vector2(r, y));
    const arc = Math.PI * 2 / 18;
    for (let i = 0; i < 18; i++) {
      const segment = new THREE.LatheGeometry(profile, 1, i * arc, arc);
      part(root, segment, i % 2 ? amber : gold, 0, 0, 0);
    }
  } else {
    for (let i = -2; i <= 2; i++) box(root, 0xb36930, 1.51, .13, .27, 0, .32, .29 * i);
  }
  optimizeStaticGroup(root);
  root.userData.label = sign(nest ? "ІНКУБАТОР" : "ВУЛИК", nest ? "#7bfaff" : "#ffce53");
  root.add(root.userData.label);
  scene.add(root);
  return root;
}

function hiveModel() {
  const hive = new THREE.Group();
  for (let i = 0; i < 4; i++) {
    const y = .6 + i * .34;
    box(hive, i % 2 ? amber : 0xe58514, 1.38, .32, 1.14, 0, y, 0);
    for (const x of [-.54, .54]) cylinder(hive, wood, .035, .06, x, y, .59, 6).rotation.x = Math.PI / 2;
    box(hive, wood, .48, .073, .1, 0, y, .57);
  }
  box(hive, dark, .69, .17, .04, 0, .6, .601);
  box(hive, wood, 1, .07, .4, 0, .48, .7);
  for (const x of [-1, 1]) {
    box(hive, blue, .98, .16, 1.5, x * .443, 1.91, 0).rotation.z = -x * .34;
  }
  box(hive, wood, 1.42, .15, 1.22, 0, 1.72, 0);
  cylinder(hive, gold, .23, .1, 0, 1.25, .63, 6).rotation.x = Math.PI / 2;
  oval(hive, wood, .11, .07, .06, 0, 1.25, .69);
  for (const x of [-.06, .06]) oval(hive, white, .055, .08, .03, x, 1.32, .7);
  optimizeStaticGroup(hive);
  return hive;
}

function eggModel() {
  const egg = new THREE.Group();
  const shell = 0xffedb5;
  const colors = [shell, amber, shell, dark, shell, amber, shell];
  const edges = [0, 60, 72, 85, 95, 108, 120, 180].map(THREE.MathUtils.degToRad);
  colors.forEach((color, i) => {
    const arc = edges[i + 1] - edges[i];
    const band = new THREE.SphereGeometry(1, 20, Math.ceil(arc * 6), 0, 2 * Math.PI, edges[i], arc);
    part(egg, band, color, 0, 0, 0).scale.set(.39, .55, .39);
  });
  for (const x of [-.17, .17]) oval(egg, gold, .065, .08, .06, x, .33, .25);
  optimizeStaticGroup(egg);
  return egg;
}

function beeModel() {
  const body = new THREE.Group();
  oval(body, amber, .2, .19, .31, 0, 0, -.04);
  for (const z of [-.19, -.04, .11]) {
    cylinder(body, dark, z === -.04 ? .207 : .186, .073, 0, 0, z).rotation.x = Math.PI / 2;
  }
  oval(body, gold, .19, .18, .16, 0, .02, .216);
  for (const side of [-1, 1]) {
    oval(body, dark, .049, .066, .04, side * .086, .045, .353);
    oval(body, white, .015, .018, .014, side * .094, .07, .387);
    cylinder(body, dark, .012, .16, side * .083, .21, .22, 6).rotation.z = -side * .36;
    oval(body, dark, .027, .027, .027, side * .112, .282, .22);
    for (const z of [-.12, .04]) box(body, dark, .031, .12, .031, side * .134, -.15, z);
  }
  optimizeStaticGroup(body);
  const wings = [-1, 1].map(side => {
    const pivot = new THREE.Group();
    pivot.position.y = .14;
    oval(pivot, 0xcbfcff, .238, .026, .122, side * .24, 0, 0);
    body.add(pivot);
    return pivot;
  });
  const pollen = oval(body, 0xff8b03, .155, .102, .15, 0, -.17, -.032);
  body.visible = false;
  return { body, wings, pollen };
}

function vehicleModel() {
  const body = new THREE.Group();
  box(body, blue, 1.22, .16, 1.75, 0, .29, 0);
  box(body, dark, 1.25, .08, 1.8, 0, .23, 0);
  cylinder(body, white, .32, .37, 0, .54, 0);
  oval(body, white, .555, .32, .7, 0, .78, -.054);
  oval(body, 0x256a82, .44, .055, .55, 0, 1.1, -.054);
  const seat = part(body, new THREE.TorusGeometry(.45, .086, 8, 24), white, 0, 1.106, -.054);
  seat.rotation.x = Math.PI / 2;
  seat.scale.y = 1.27;
  box(body, white, 1, .81, .36, 0, 1.32, .604);
  box(body, 0xc1d6eb, 1.06, .084, .42, 0, 1.742, .604);
  cylinder(body, blue, .082, .042, 0, 1.8, .604);
  for (const x of [-.44, .44]) {
    box(body, gold, .18, .11, .06, x, .31, -.89);
    box(body, 0xfa4228, .18, .11, .06, x, .31, .89);
  }
  optimizeStaticGroup(body);
  const wheels = [];
  for (const side of [-1, 1]) for (const z of [-.56, .56]) {
    const wheel = new THREE.Group();
    wheel.position.set(side * .64, .27, z);
    cylinder(wheel, dark, .27, .19, 0, 0, 0).rotation.z = Math.PI / 2;
    cylinder(wheel, blue, .175, .21, 0, 0, 0).rotation.z = Math.PI / 2;
    box(wheel, gold, .22, .055, .26, 0, 0, 0);
    optimizeStaticGroup(wheel);
    body.add(wheel);
    wheels.push(wheel);
  }
  body.visible = false;
  return { body, wheels };
}

export function createFarmWorld(scene, flowers) {
  const nest = station(scene, FARM.nest, true);
  const base = station(scene, FARM.hive, false);
  const hive = hiveModel(), egg = eggModel(), vehicle = vehicleModel();
  const bees = Array.from({ length: FARM.maxBees }, beeModel);
  hive.visible = egg.visible = false;
  base.add(hive);
  scene.add(egg, vehicle.body, ...bees.map(b => b.body));
  const targets = flowers.map(f => new THREE.Vector3(f.x, f.matrix.elements[13] + .61 * f.matrix.getMaxScaleOnAxis(), f.z))
    .sort((a, b) => a.distanceToSquared(base.position) - b.distanceToSquared(base.position)).slice(0, 15);
  const target = new THREE.Vector3();

  function updateSigns(camera, bounds) {
    for (const station of [nest, base]) {
      const label = station.userData.label;
      target.copy(station.position).add(label.position).applyMatrix4(camera.matrixWorldInverse);
      const depth = -target.z;
      label.visible = depth > 3 && depth < 60;
      if (!label.visible || !bounds.length) continue;
      const pixels = camera.projectionMatrix.elements[5] * window.innerHeight / (2 * depth);
      const x = window.innerWidth / 2 + target.x * pixels;
      const y = window.innerHeight / 2 - target.y * pixels;
      const w = label.scale.x * pixels / 2 + 4, h = label.scale.y * pixels / 2 + 4;
      label.visible = !bounds.some(rect => x - w < rect.right && x + w > rect.left &&
        y - h < rect.bottom && y + h > rect.top);
    }
  }

  function park(player) {
    const dx = player.x - CONFIG.shopPos.x, dz = player.z - CONFIG.shopPos.z;
    const angle = Math.atan2(dz, dx) + .31;
    const x = CONFIG.shopPos.x + Math.cos(angle) * 7.7;
    const z = CONFIG.shopPos.z + Math.sin(angle) * 7.7;
    vehicle.body.position.set(x, terrain.heightAt(x, z), z);
    vehicle.body.rotation.y = -angle - Math.PI / 2;
    vehicle.body.visible = true;
  }

  function update(farm, dt, time, player, yaw, carrier) {
    hive.visible = farm.hive;
    egg.visible = farm.egg === "incubating" || !!carrier;
    if (carrier) {
      const arm = carrier.userData.parts.lArm;
      egg.position.set(0, -.67, 0).applyQuaternion(arm.quaternion).add(arm.position);
      egg.position.y += .59;
      egg.position.applyQuaternion(carrier.quaternion).add(carrier.position);
      egg.quaternion.copy(carrier.quaternion);
    } else {
      egg.position.copy(nest.position);
      egg.position.y += 1.4 + .045 * Math.sin(time * 3);
      egg.rotation.set(0, time * .65, 0);
    }
    const car = vehicle.body;
    car.visible = farm.vehicleHp > 0;
    let moved = 0;
    if (farm.riding) {
      moved = Math.hypot(car.position.x - player.x, car.position.z - player.z);
      car.position.copy(player);
      car.rotation.y = yaw;
      for (const wheel of vehicle.wheels) wheel.rotation.x -= moved / .27;
    }
    let buzz = 0;
    for (let i = 0; i < bees.length; i++) {
      const bee = farm.bees[i];
      const { body, wings, pollen } = bees[i];
      if (!bee) {
        body.visible = false;
        continue;
      }
      if (!body.visible) {
        body.position.copy(nest.position);
        body.position.y += 1.65;
        body.visible = true;
      }
      const a = time * 1.65 + i * 2.4;
      const atFlower = bee.phase === "out" || bee.phase === "gather";
      const resting = bee.phase === "idle" || bee.phase === "ready";
      if (atFlower) {
        target.copy(targets[(i + bee.trip * 5) % targets.length]);
        target.y += .33;
      } else {
        target.copy(bee.phase === "idle" ? nest.position : base.position);
        target.x += resting ? Math.cos(a) * 1.38 : (i - 2) * .25;
        target.z += resting ? Math.sin(a) * 1.38 : .95;
        target.y += resting ? 1.98 + i * .1 : .81 + (i % 2) * .26;
      }
      target.y += .07 * Math.sin(4 * a);
      const distance = body.position.distanceTo(target);
      if (distance > .16) body.lookAt(target);
      body.position.lerp(target, Math.min(1, dt * 5 / Math.max(.01, distance)));
      const p = body.position;
      p.y = Math.max(p.y, terrain.heightAt(p.x, p.z) + .42);
      tendBee(farm, bee, dt, distance < .25);
      pollen.visible = bee.phase === "return" || bee.phase === "process";
      wings[0].rotation.z = -.41 - .63 * Math.sin(68 * time + i);
      wings[1].rotation.z = -wings[0].rotation.z;
      buzz = Math.max(buzz, .44 / (1 + p.distanceToSquared(player) / 13));
    }
    return { buzz, moved };
  }
  return { update, updateSigns, park, vehicle: vehicle.body };
}
