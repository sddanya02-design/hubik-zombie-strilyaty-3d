import * as THREE from "three";
import { PointerLockControls } from "three/addons/controls/PointerLockControls.js";
import { CONFIG, weapons, ammoAmounts, tpsOffsets, terrain, WEAPON_COUNT } from "./config.js";
import * as Utils from "./utils.js";
import { ACID, WOOD_THRESHOLD, chooseType, variants, zombieName, shotDamage, newEffects, damageZombie, directHit, impulseFactor, tickEffects } from "./combat.js";
import { createEffects } from "./effects.js";
import { shopHit, traceShot } from "./trace.js";
import { GameAudio } from "./audio.js";
import {
  newProgress, playerStats, scaledWhole, grantKillXP, offerUpgrades, rerollUpgrades, takeUpgrade,
  zombieSpeedFactor, zombieDamageFactor, zombieGrowth, scaleZombie,
} from "./progression.js";
import { createUpgradeUI } from "./upgrades.js";

import {
  FARM, newFarm, purchaseEgg, placeEgg, takeEgg, resolveTheft, incubate, buildHive,
  collectHoney, swapWeapon, absorbHit,
} from "./apiary.js";
import { createFarmWorld } from "./farm-world.js";
import { bindFarmUI, selectTab, refreshFarmShop, showPack, hidePack, distance, interaction, farmHUD } from "./farm-ui.js";

let farm = newFarm();
let farmWorld, raider = null;
let packing = false;
let notice = "", noticeTime = 0, theftTime = 0;

const audio = new GameAudio();
let progress = newProgress();
let stats = playerStats(progress.ranks);
let upgradeUI;
let choosing = false;
const STEP_SPACING = 4.5;
let stepDistance = STEP_SPACING / 2;
let stepSide = 1;
let flameActive = false;
let headshotTimer = 0;

let scene, camera, renderer, controls, effects;
let lastTime = performance.now();

let moveForward = false,
  moveBackward = false,
  moveLeft = false,
  moveRight = false;
let velocityY = 0;
let canJump = false;

let playerPos = new THREE.Vector3(0, 0, 0);
let playerKnockback = new THREE.Vector3(0, 0, 0);

let playerContainer = new THREE.Group();
let playerModel;
let playerParts = {};

let zombies = [];
let bullets = [];
let explosions = [];
let clouds = [];
let coins = [];
let treeColliders = [];
let bushColliders = [];
let plants = [];
let treesDestroyed = 0;
let plantGrid = [];
let barrier;
let shopObject;

let score = 0;
let money = 0;
let hp = 100;

let lastActionTime = 0;
let regenAccumulator = 0;

let gameTimeSeconds = 0;

let viewMode = "first";
let frontCamera, frontLight;
const labelBounds = [];
const _labelAnchor = new THREE.Vector3();
const _audioRight = new THREE.Vector3();
const _audioOffset = new THREE.Vector3();
const _enemyShotDir = new THREE.Vector3();
const _prevPlayerPos = new THREE.Vector3();
let isShooting = false;
let isGameOver = false;
let inShopZone = false;
let isShopOpen = false;

let isSniperAiming = false;
let normalFOV = 75;
let sniperFOV = 22;

let fpsWeapons = {};
let tpsWeapons = {};
let currentFpsMesh = null;
let currentTpsMesh = null;

let weaponIdx = 1;
let lastShot = 0;
let ownedWeapons = [1];

let ammoMag = {};
let ammoReserve = {};
let isReloading = false;
let reloadTimer = 0;
let reloadDuration = 0;

let burnTimer = 0;
let burnDmgAccum = 0;
let slowTimer = 0;
let playerBushDmgCooldown = 0;
let effectiveSpeed = CONFIG.speed;

let sanyaBullets = [];
let sanyaShootCooldown = {};
let nextZombieId = 0;

let worldChunks = [];
let worldVisibilityDirty = true;
const _lastVisPos = new THREE.Vector3(99999, 0, 99999);

const GRID_HALF = 160;
const GRID_CELL = 20;
const GRID_DIM = 16;
let treeGrid = [];

let hotbarRenderer = null;
let hotbarScene = null;
let hotbarCamera = null;
const weaponPreviews = {};

let uiEls = {};
const fpsTimestamps = [];
let lastFpsDomUpdate = 0;
let lastTimerSec = -1;
let damageFlashTimer = 0;

const _sanyaBodyGeo = new THREE.CylinderGeometry(0.04, 0.05, 0.3, 5);
const _sanyaBodyMat = new THREE.MeshBasicMaterial({ color: 0xdddddd });
const _sanyaTipGeo = new THREE.CylinderGeometry(0.041, 0.041, 0.08, 5);
const _sanyaTipMat = new THREE.MeshBasicMaterial({ color: 0xff4400 });

const _shopAABB = new THREE.Box3(
  new THREE.Vector3(CONFIG.shopPos.x - 3.8, 0.1, CONFIG.shopPos.z - 3.35),
  new THREE.Vector3(CONFIG.shopPos.x + 3.8, 7.5, CONFIG.shopPos.z + 3.35),
);
const _bHit = new THREE.Vector3();
const _aimDir = new THREE.Vector3();
const _muzzlePos = new THREE.Vector3();
const _shotDir = new THREE.Vector3();
const _target = new THREE.Vector3();
const _knockDir = new THREE.Vector3();
const _zDirToPlayer = new THREE.Vector3();
const _zLookTarget = new THREE.Vector3();
const _zPushDir = new THREE.Vector3();
const _sanyaTarget = new THREE.Vector3();
const _fpsTargetVec = new THREE.Vector3();
const _moveForwardVec = new THREE.Vector3();
const _moveRightVec = new THREE.Vector3();
const _moveVec = new THREE.Vector3();
const _nextPos = new THREE.Vector3();
const _camEuler = new THREE.Euler(0, 0, 0, "YXZ");
const _camDirNorm = new THREE.Vector3();
const _playerHead = new THREE.Vector3();
const _camRay = new THREE.Ray();
const _camHitPoint = new THREE.Vector3();

function buildSpatialGrid(items, getRadiusPad) {
  const grid = Array.from({ length: GRID_DIM * GRID_DIM }, () => []);
  for (let i = 0; i < items.length; i++) {
    const item = items[i];
    const r = getRadiusPad(item);
    const gx0 = Math.max(0, Math.min(GRID_DIM - 1, Math.floor((item.x - r + GRID_HALF) / GRID_CELL)));
    const gx1 = Math.max(0, Math.min(GRID_DIM - 1, Math.floor((item.x + r + GRID_HALF) / GRID_CELL)));
    const gz0 = Math.max(0, Math.min(GRID_DIM - 1, Math.floor((item.z - r + GRID_HALF) / GRID_CELL)));
    const gz1 = Math.max(0, Math.min(GRID_DIM - 1, Math.floor((item.z + r + GRID_HALF) / GRID_CELL)));
    for (let gz = gz0; gz <= gz1; gz++) {
      for (let gx = gx0; gx <= gx1; gx++) {
        grid[gz * GRID_DIM + gx].push(item);
      }
    }
  }
  return grid;
}

function getCellItems(grid, x, z) {
  const gx = Math.max(0, Math.min(GRID_DIM - 1, Math.floor((x + GRID_HALF) / GRID_CELL)));
  const gz = Math.max(0, Math.min(GRID_DIM - 1, Math.floor((z + GRID_HALF) / GRID_CELL)));
  return grid[gz * GRID_DIM + gx] || [];
}

function hasNearbyTreeBlock(x, z, radiusPad) {
  const nearby = getCellItems(treeGrid, x, z);
  for (let i = 0; i < nearby.length; i++) {
    const tree = nearby[i];
    if (!tree.alive) continue;
    const dx = x - tree.x;
    const dz = z - tree.z;
    const minR = tree.radius + radiusPad;
    if (dx * dx + dz * dz < minR * minR) return true;
  }
  return false;
}

function bushAt(x, y, z) {
  for (const b of getCellItems(plantGrid, x, z)) {
    if (b.type !== "bush" || !b.alive || y >= b.y + b.height) continue;
    if ((x - b.x) ** 2 + (z - b.z) ** 2 < b.radius ** 2) return b;
  }
  return null;
}

function activeCamera() {
  return viewMode === "front" ? frontCamera : camera;
}

function updateZombieLabel(z, dist) {
  const data = z.userData;
  if (dist > 22) {
    if (data.hpSprite) data.hpSprite.visible = false;
    return;
  }
  if (!data.hpSprite) {
    const label = Utils.createZombieLabel(data.name);
    label.position.y = 2.48;
    z.add(label);
    data.hpSprite = label;
  }
  const label = data.hpSprite;
  label.visible = true;
  Utils.updateZombieLabel(label, data.hp, data.maxHp);
  const cam = activeCamera();
  _labelAnchor.copy(z.position);
  _labelAnchor.y += label.position.y * z.scale.y;
  _labelAnchor.applyMatrix4(cam.matrixWorldInverse);
  const depth = -_labelAnchor.z;
  if (depth < cam.near) {
    label.visible = false;
    return;
  }
  const metresPerPixel = 2 * depth / (cam.projectionMatrix.elements[5] * window.innerHeight);
  const px = THREE.MathUtils.clamp(39 - dist * 0.6, 31, 38);
  const width = px * label.userData.aspect;
  const x = window.innerWidth / 2 + _labelAnchor.x / metresPerPixel;
  const y = window.innerHeight / 2 - _labelAnchor.y / metresPerPixel;
  if (x < 0 || x > window.innerWidth || y < 0 || y > window.innerHeight + px) {
    label.visible = false;
    return;
  }
  const left = THREE.MathUtils.clamp(x - width / 2, 2, window.innerWidth - width - 2);
  let bottom = y;
  for (;;) {
    const conflict = labelBounds.find(rect =>
      left < rect.right + 3 && left + width + 3 > rect.left &&
      bottom > rect.top - 3 && bottom - px < rect.bottom + 3);
    if (!conflict) break;
    bottom = conflict.top - 4;
  }
  labelBounds.push({ left, right: left + width, top: bottom - px, bottom });
  label.center.set((x - left) / width, (bottom - y) / px);
  const height = px * metresPerPixel / z.scale.y;
  label.scale.set(height * label.userData.aspect, height, 1);
}

function worldSound(key, pos) {
  _audioOffset.set(pos.x - playerPos.x, pos.y - playerPos.y, pos.z - playerPos.z);
  const distance = _audioOffset.length();
  const level = 1 / (1 + (distance / 15) ** 2);
  _audioRight.set(1, 0, 0).applyQuaternion(activeCamera().quaternion);
  audio.play(key, level, _audioOffset.dot(_audioRight) / Math.max(3, distance));
}

function hurtPlayer(amount, direct = false) {
  const damage = amount * stats.armor;
  const riding = farm.riding;
  hp = Math.max(0, hp - (direct ? absorbHit(farm, damage) : damage));
  if (riding && !farm.riding) farmMessage("Туалет зламався!");
  if (hp > 0) audio.play("hurt");
  lastActionTime = performance.now();
  updateUI();
}

function showUpgrades() {
  choosing = true;
  isShooting = false;
  audio.stopLoops();
  offerUpgrades(progress);
  if (controls.isLocked) controls.unlock();
  document.body.classList.add("choosing");
  upgradeUI.show(progress);
}

function applyUpgrade(key) {
  if (!choosing || !takeUpgrade(progress, key)) return;
  const previous = stats;
  stats = playerStats(progress.ranks);
  hp += stats.health - previous.health;
  if (key === "magazine" && progress.level === 1) initAmmo();
  if (isReloading) {
    reloadTimer *= previous.reload / stats.reload;
    reloadDuration = weapons[weaponIdx].reloadTime / stats.reload;
  }
  upgradeUI.update(progress);
  updateUI();
  if (progress.pending) {
    upgradeUI.show(progress);
    return;
  }
  choosing = false;
  upgradeUI.hide();
  document.body.classList.remove("choosing");
  lastTime = performance.now();
  if (isShopOpen) updateShopButtons();
  else controls.lock();
}

init();
animate();

function initHotbarRenderer() {
  hotbarRenderer = new THREE.WebGLRenderer({
    antialias: true,
    alpha: true,
    preserveDrawingBuffer: true,
  });
  hotbarRenderer.setSize(64, 64);
  hotbarRenderer.setClearColor(0x000000, 0);

  hotbarScene = new THREE.Scene();
  hotbarCamera = new THREE.PerspectiveCamera(50, 1, 0.01, 10);
  hotbarCamera.position.set(0, 0, 1.5);

  const ambL = new THREE.AmbientLight(0xffffff, 0.7);
  hotbarScene.add(ambL);
  const dirL = new THREE.DirectionalLight(0xffffff, 1.2);
  dirL.position.set(2, 3, 2);
  hotbarScene.add(dirL);
}

function renderWeaponPreview(weaponId) {
  if (!hotbarRenderer) return null;
  if (weaponPreviews[weaponId]) return weaponPreviews[weaponId];
  while (hotbarScene.children.length > 2)
    hotbarScene.remove(hotbarScene.children[2]);

  const mesh = Utils.createWeaponMesh(weaponId);
  mesh.rotation.set(0.18, -1.2, -0.08);
  const box = new THREE.Box3().setFromObject(mesh);
  const center = box.getCenter(new THREE.Vector3());
  const size = box.getSize(new THREE.Vector3());
  const maxDim = Math.max(size.x, size.y, size.z);
  mesh.scale.setScalar(1.12 / maxDim);
  mesh.position.copy(center).multiplyScalar(-mesh.scale.x);
  hotbarScene.add(mesh);

  hotbarRenderer.render(hotbarScene, hotbarCamera);
  weaponPreviews[weaponId] = hotbarRenderer.domElement.toDataURL();
  return weaponPreviews[weaponId];
}

function buildHotbar() {
  const hotbar = document.getElementById("hotbar");
  hotbar.innerHTML = "";
  for (const i of farm.slots) {
    const cell = document.createElement("div");
    cell.className = "hotbar-cell";
    cell.id = `hotbar-cell-${i}`;

    const num = document.createElement("span");
    num.className = "hotbar-num";
    num.textContent = farm.slots.indexOf(i) + 1;
    cell.appendChild(num);

    const icon = document.createElement("div");
    icon.className = "hotbar-icon";
    icon.id = `hotbar-icon-${i}`;
    cell.appendChild(icon);

    const name = document.createElement("span");
    name.className = "hotbar-name";
    name.textContent = weapons[i].shortName ?? weapons[i].name;
    cell.appendChild(name);

    const ammoSpan = document.createElement("span");
    ammoSpan.className = "hotbar-ammo";
    ammoSpan.id = `hotbar-ammo-${i}`;
    cell.appendChild(ammoSpan);

    hotbar.appendChild(cell);
  }
  refreshHotbarIcons();
  updateHotbarActive();
}

function refreshHotbarIcons() {
  for (let i = 1; i <= WEAPON_COUNT; i++) {
    const iconEl = document.getElementById(`hotbar-icon-${i}`);
    if (!iconEl) continue;
    const dataUrl = renderWeaponPreview(i);
    if (dataUrl) iconEl.style.backgroundImage = `url(${dataUrl})`;
  }
}

function updateHotbarActive() {
  for (let i = 1; i <= WEAPON_COUNT; i++) {
    const cell = document.getElementById(`hotbar-cell-${i}`);
    if (!cell) continue;
    cell.classList.toggle("active", i === weaponIdx);
    cell.classList.toggle("owned", ownedWeapons.includes(i));
  }
}

function init() {
  scene = new THREE.Scene();
  effects = createEffects(scene);
  scene.background = new THREE.Color(0x87ceeb);
  scene.fog = new THREE.Fog(0x87ceeb, 20, 120);

  const ambient = new THREE.AmbientLight(0xffffff, 0.6);
  scene.add(ambient);
  const sunLight = new THREE.DirectionalLight(0xffffee, 1.2);
  sunLight.position.set(100, 200, 100);
  sunLight.castShadow = false;
  scene.add(sunLight);

  const sunGeo = new THREE.SphereGeometry(20, 32, 32);
  const sunMat = new THREE.MeshBasicMaterial({ color: 0xffffaa, fog: false });
  const sunMesh = new THREE.Mesh(sunGeo, sunMat);
  sunMesh.position.copy(sunLight.position).normalize().multiplyScalar(400);
  scene.add(sunMesh);

  const canvas = document.createElement("canvas");
  canvas.width = 64;
  canvas.height = 64;
  const context = canvas.getContext("2d");
  const gradient = context.createRadialGradient(32, 32, 0, 32, 32, 32);
  gradient.addColorStop(0, "rgba(255, 255, 200, 1)");
  gradient.addColorStop(0.4, "rgba(255, 255, 200, 0.3)");
  gradient.addColorStop(1, "rgba(255, 255, 200, 0)");
  context.fillStyle = gradient;
  context.fillRect(0, 0, 64, 64);
  const sunSprite = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: new THREE.CanvasTexture(canvas),
      transparent: true,
      blending: THREE.AdditiveBlending,
      fog: false,
    }),
  );
  sunSprite.scale.set(150, 150, 1);
  sunMesh.add(sunSprite);

  camera = new THREE.PerspectiveCamera(
    normalFOV,
    window.innerWidth / window.innerHeight,
    0.1,
    1000,
  );
  frontCamera = camera.clone();
  frontLight = new THREE.DirectionalLight(0xe1f0ff, 1.55);
  frontLight.target = playerContainer;
  scene.add(frontLight);
  frontCamera.fov = 57;
  frontCamera.updateProjectionMatrix();
  renderer = new THREE.WebGLRenderer({
    antialias: true,
    stencil: false,
    powerPreference: "high-performance",
  });
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.shadowMap.enabled = false;
  document.body.appendChild(renderer.domElement);

  uiEls = {
    weapon: document.getElementById("weapon"),
    hp: document.getElementById("hp"),
    score: document.getElementById("score"),
    money: document.getElementById("money"),
    timer: document.getElementById("game-timer"),
    trees: document.getElementById("trees"),
    fps: document.getElementById("fps-counter"),
    reloadWrap: document.getElementById("reload-wrap"),
    reloadBar: document.getElementById("reload-bar"),
    burnOverlay: document.getElementById("burn-overlay"),
    slowOverlay: document.getElementById("slow-overlay"),
    damageOverlay: document.getElementById("damage-overlay"),
    headshot: document.getElementById("headshot"),
    medkit: document.getElementById("buy-medkit"),
  };

  controls = new PointerLockControls(camera, document.body);
  const startScreen = document.getElementById("start-screen");
  const gameOverScreen = document.getElementById("game-over");
  const restartBtn = document.getElementById("restart-btn");
  const shopMenu = document.getElementById("shop-menu");
  const closeShopBtn = document.getElementById("close-shop-btn");
  const effectsSlider = document.getElementById("game-volume");
  const musicSlider = document.getElementById("music-volume");
  const muteButton = document.getElementById("mute-button");

  function syncVolume() {
    for (const [slider, output, level] of [
      [effectsSlider, "volume-value", audio.effectsVolume],
      [musicSlider, "music-value", audio.musicVolume],
    ]) {
      slider.value = level;
      document.getElementById(output).value = level + "%";
      slider.setAttribute("aria-valuetext", level + "%");
    }
    muteButton.textContent = audio.muted ? "[M] Відновити гучність" : "[M] Вимкнути все";
    document.getElementById("sound-hint").textContent = audio.muted ? "[M] Без звуку" : "[M] Звук";
  }

  function saveVolume() {
    syncVolume();
    try {
      const [effects, music] = audio.lastMix;
      localStorage.setItem("hubik.gameVolume", String(effects));
      localStorage.setItem("hubik.musicVolume", String(music));
      localStorage.setItem("hubik.muted", String(audio.muted));
    } catch {}
  }

  function toggleSound() {
    audio.unlock();
    audio.toggle();
    saveVolume();
  }

  try {
    const effects = Number(localStorage.getItem("hubik.gameVolume") ?? audio.effectsVolume);
    const music = Number(localStorage.getItem("hubik.musicVolume") ?? effects * 0.6);
    audio.setVolumes(effects, music);
    if (localStorage.getItem("hubik.muted") === "true") audio.setVolumes(0, 0);
  } catch {}
  syncVolume();
  for (const slider of [effectsSlider, musicSlider]) {
    slider.addEventListener("input", () => {
      audio.setVolumes(effectsSlider.valueAsNumber, musicSlider.valueAsNumber);
      saveVolume();
    });
  }
  muteButton.addEventListener("click", toggleSound);

  bindFarmUI({
    close: closePack,
    vehicle: () => farmShop("vehicle"),
    sell: () => farmShop("sell"),
    egg: () => farmShop("egg"),
  });
  uiEls.medkit.addEventListener("click", buyMedkit);
  startScreen.addEventListener("click", (event) => {
    if (startScreen.classList.contains("paused") && !event.target.closest(".btn")) return;
    audio.unlock();
    if (isGameOver || choosing) return;
    if (progress.pending) showUpgrades();
    else controls.lock();
  });
  restartBtn.addEventListener("click", () => {
    audio.unlock();
    resetGame();
    gameOverScreen.style.display = "none";
    showUpgrades();
  });
  closeShopBtn.addEventListener("click", () => {
    closeShop();
  });

  controls.addEventListener("lock", () => {
    audio.resumeMusic();
    document.body.classList.remove("in-menu", "shopping");
    startScreen.style.display = "none";
    gameOverScreen.style.display = "none";
    shopMenu.style.display = "none";
    isShopOpen = false;
  });
  controls.addEventListener("unlock", () => {
    isShooting = false;
    audio.stopLoops();
    moveForward = moveBackward = moveLeft = moveRight = false;
    if (isSniperAiming) toggleSniperScope();
    if (choosing || packing) return;
    if (inShopZone && !isGameOver) {
      isShopOpen = true;
      updateShopButtons();
      document.body.classList.add("shopping");
      shopMenu.style.display = "flex";
    } else if (hp > 0 && !isGameOver) {
      startScreen.classList.add("paused");
      startScreen.style.display = "flex";
      document.body.classList.add("in-menu");
      startScreen.querySelector("h1").innerText = "ПАУЗА";
      startScreen.querySelector(".btn").innerText = "ПРОДОВЖИТИ";
    }
  });

  document.addEventListener("keydown", (e) => {
    if (isGameOver) return;

    if (e.code === "KeyM" && !e.repeat) {
      toggleSound();
      return;
    }
    if (choosing) {
      if (!e.repeat && /^Digit[123]$/.test(e.code)) applyUpgrade(progress.choices[Number(e.code.slice(-1)) - 1]);
      else if (!e.repeat && e.code === "KeyR") upgradeUI.reroll();
      return;
    }
    if (packing) {
      if (!e.repeat && (e.code === "KeyB" || e.code === "Escape")) closePack();
      return;
    }
    if (isShopOpen && e.code === "Escape") {
      closeShop();
      return;
    }

    if (!controls.isLocked) return;
    if (isSniperAiming) {
      if (e.code === "KeyF") {
        toggleSniperScope();
      }
      return;
    }

    if (e.code === "KeyB" && !e.repeat) {
      openPack();
      return;
    }
    if (e.code === "KeyE" && !e.repeat) {
      interact();
      return;
    }
    if (e.code.startsWith("Digit")) {
      const slot = farm.slots[Number(e.code.slice(5)) - 1];
      if (ownedWeapons.includes(slot)) switchWeapon(slot);
      return;
    }

    switch (e.code) {
      case "KeyW":
        moveForward = true;
        break;
      case "KeyA":
        moveLeft = true;
        break;
      case "KeyS":
        moveBackward = true;
        break;
      case "KeyD":
        moveRight = true;
        break;
      case "Space":
        if (canJump && !farm.riding) {
          velocityY = CONFIG.jumpForce;
          audio.play("jump");
          canJump = false;
        }
        break;
      case "KeyC":
        if (!e.repeat) toggleCamera();
        break;
      case "KeyF":
        if (weaponIdx === 5 && viewMode === "first") toggleSniperScope();
        break;
      case "KeyR":
        if (!isReloading && weapons[weaponIdx].magSize !== Infinity)
          startReload();
        break;
    }
  });

  document.addEventListener("keyup", (e) => {
    switch (e.code) {
      case "KeyW":
        moveForward = false;
        break;
      case "KeyA":
        moveLeft = false;
        break;
      case "KeyS":
        moveBackward = false;
        break;
      case "KeyD":
        moveRight = false;
        break;
    }
  });

  document.addEventListener("mousedown", (e) => {
    if (e.button === 0 && controls.isLocked && !choosing) isShooting = true;
  });
  document.addEventListener("mouseup", () => (isShooting = false));

  document.addEventListener("wheel", (e) => {
    if (isGameOver || choosing || !controls.isLocked || isSniperAiming) return;
    const dir = e.deltaY > 0 ? 1 : -1;
    const slots = farm.slots;
    let index = slots.indexOf(weaponIdx);
    for (let tries = 0; tries < slots.length; tries++) {
      index = (index + dir + slots.length) % slots.length;
      if (ownedWeapons.includes(slots[index])) {
        switchWeapon(slots[index]);
        break;
      }
    }
  });

  scene.add(Utils.createGround());

  barrier = Utils.createBarrier();
  barrier.traverse((c) => {
    c.updateMatrix();
    c.matrixAutoUpdate = false;
  });
  scene.add(barrier);
  clouds = Utils.generateClouds(scene);

  shopObject = Utils.createShop(CONFIG.shopRadius);
  shopObject.position.copy(CONFIG.shopPos);
  shopObject.updateMatrix();
  shopObject.matrixAutoUpdate = false;
  scene.add(shopObject);

  treeColliders = Utils.createVegetation(scene, 290);
  bushColliders = Utils.createBushes(scene, 290, treeColliders);
  farmWorld = createFarmWorld(scene, treeColliders.flowers);
  plants = treeColliders.concat(bushColliders);
  plantGrid = buildSpatialGrid(plants, p => p.radius + 1.5);
  treeGrid = buildSpatialGrid(treeColliders, (t) => t.radius + 1.0);
  worldChunks = [
    ...(treeColliders.chunks || []),
    ...(bushColliders.chunks || []),
  ];
  Utils.updateWorldVisibility(playerPos, treeColliders, worldChunks);
  _lastVisPos.copy(playerPos);

  const pData = Utils.createPlayerModel();
  playerModel = pData.mesh;
  playerParts = pData.parts;
  playerContainer.add(playerModel);
  scene.add(playerContainer);

  for (let i = 1; i <= WEAPON_COUNT; i++) {
    const fpsGroup = new THREE.Group();
    const weaponMesh = Utils.createWeaponMesh(i);

    if (i === 1) weaponMesh.position.set(0.2, -0.2, -0.4);
    else if (i === 2) weaponMesh.position.set(0.22, -0.25, -0.4);
    else if (i === 3) weaponMesh.position.set(0.25, -0.3, -0.5);
    else if (i === 4) weaponMesh.position.set(0.25, -0.25, -0.5);
    else if (i === 5) weaponMesh.position.set(0.18, -0.22, -0.45);
    else if (i === 6) weaponMesh.position.set(0.25, -0.15, -0.2);
    else weaponMesh.position.set(0.26, -0.265, -0.47);

    fpsGroup.add(weaponMesh);
    fpsGroup.add(Utils.createFPSHands());
    camera.add(fpsGroup);
    fpsGroup.visible = false;
    fpsWeapons[i] = fpsGroup;

    const tpsMesh = Utils.createWeaponMesh(i);
    tpsMesh.position.copy(tpsOffsets[i]);
    tpsMesh.rotation.set(Math.PI / 2, Math.PI + weapons[i].pose.rightYaw, Math.PI);
    playerParts.rArm.add(tpsMesh);
    tpsMesh.visible = false;
    tpsWeapons[i] = tpsMesh;
  }

  scene.add(camera);
  initAmmo();
  switchWeapon(1);
  setCamera("rear");

  playerPos.set(0, 0, 0);
  playerContainer.position.copy(playerPos);

  window.addEventListener("resize", () => {
    camera.aspect = window.innerWidth / window.innerHeight;
    frontCamera.aspect = camera.aspect;
    frontCamera.updateProjectionMatrix();
    camera.updateProjectionMatrix();
    renderer.setSize(window.innerWidth, window.innerHeight);
  });

  camera.position.set(0, CONFIG.camHeight3rd, CONFIG.camDist3rd);
  camera.rotation.x = -0.08;
  buildShopUI();
  initHotbarRenderer();
  buildHotbar();
  upgradeUI = createUpgradeUI(hotbarRenderer, applyUpgrade, () => {
    if (choosing && rerollUpgrades(progress)) upgradeUI.show(progress);
  });
  upgradeUI.update(progress);
  updateHotbarAmmo();

  lastActionTime = performance.now();

  if (
    location.hostname === "localhost" ||
    location.hostname === "127.0.0.1" ||
    location.hostname === "::1" ||
    location.hostname === "[::1]"
  ) {
    import("./dev.local.js")
      .then((m) =>
        m.initLocalDevTools?.({
          weapons,
          weaponCount: WEAPON_COUNT,
          isGameOver: () => isGameOver,
          getOwnedWeapons: () => ownedWeapons,
          ammoMag,
          ammoReserve,
          onWeaponsGranted: () => {
            for (const id of ownedWeapons) ammoMag[id] = magazineSize(weapons[id]);
            isReloading = false;
            reloadTimer = 0;
            if (uiEls.reloadWrap) uiEls.reloadWrap.style.display = "none";
            refreshHotbarIcons();
            updateUI();
            updateShopButtons();
            updateHotbarActive();
          },
        }),
      )
      .catch(() => {});
  }
}

function toggleSniperScope() {
  isSniperAiming = !isSniperAiming;

  const scopeOverlay = document.getElementById("sniper-scope");
  const hotbar = document.getElementById("hotbar");
  const uiLayer = document.getElementById("ui-layer");

  if (isSniperAiming) {
    camera.fov = sniperFOV;
    camera.updateProjectionMatrix();
    scopeOverlay.style.display = "flex";
    hotbar.style.display = "none";
    uiLayer.style.display = "none";
    if (currentFpsMesh) currentFpsMesh.visible = false;
  } else {
    camera.fov = normalFOV;
    camera.updateProjectionMatrix();
    scopeOverlay.style.display = "none";
    hotbar.style.display = "flex";
    uiLayer.style.display = "block";
    if (currentFpsMesh && viewMode === "first") currentFpsMesh.visible = true;
  }
}

function farmMessage(message) {
  notice = message;
  noticeTime = 2.5;
}

function openPack() {
  packing = true;
  noticeTime = 0;
  controls.unlock();
  showPack(farm, ammoReserve[10], ownedWeapons, renderWeaponPreview, index => {
    const previous = farm.slots[index];
    if (!swapWeapon(farm, ownedWeapons, index)) return;
    buildHotbar();
    if (weaponIdx === previous) switchWeapon(farm.slots[index]);
    else {
      updateHotbarAmmo();
      if (isReloading) document.getElementById("hotbar-cell-" + weaponIdx)?.classList.add("reloading");
    }
    closePack();
  });
}

function closePack() {
  packing = false;
  hidePack();
  lastTime = performance.now();
  controls.lock();
}

function farmShop(action) {
  if (!isShopOpen || !inShopZone || hp <= 0 || choosing) return;
  if (action === "egg") {
    const cost = purchaseEgg(farm, money);
    if (!cost) return;
    money -= cost;
  } else if (action === "vehicle") {
    if (money < FARM.vehiclePrice || farm.vehicleHp) return;
    money -= FARM.vehiclePrice;
    farm.vehicleHp = FARM.vehicleHp;
    farmWorld.park(playerPos);
  } else if (action === "sell") {
    if (!ammoReserve[10]) return;
    earnMoney(ammoReserve[10] * FARM.sale);
    ammoReserve[10] = 0;
  }
  audio.play("purchase");
  updateUI();
}

function interact() {
  const action = interaction(farm, playerPos, farmWorld.vehicle.position);
  if (!action) return;
  if (action === "place") {
    placeEgg(farm);
    farmMessage("Захищай яйце від Сані протягом 3 хвилин!");
  } else if (action === "build") {
    buildHive(farm);
    farmMessage("Вулик готовий!");
  } else if (action === "collect") {
    const amount = collectHoney(farm);
    ammoReserve[10] += amount;
    farmMessage("Мед +" + amount + " · Зарядити гармату [R]");
  } else {
    farm.riding = action === "ride";
    if (!farm.riding) {
      const yaw = playerContainer.rotation.y;
      for (const side of [1, -1]) {
        const x = playerPos.x + Math.cos(yaw) * 1.45 * side;
        const z = playerPos.z - Math.sin(yaw) * 1.45 * side;
        if (Math.max(Math.abs(x), Math.abs(z)) > CONFIG.playAreaHalf || hasNearbyTreeBlock(x, z, .3) ||
            (Math.abs(x - CONFIG.shopPos.x) < 4.2 && Math.abs(z - CONFIG.shopPos.z) < 3.7)) continue;
        playerPos.set(x, terrain.heightAt(x, z), z);
        break;
      }
    }
  }
  if (action !== "ride" && action !== "exit") audio.play("purchase");
  updateUI();
}

function updateFarm(dt) {
  noticeTime = Math.max(0, noticeTime - dt);
  theftTime = Math.max(0, theftTime - dt);
  if (incubate(farm, dt)) {
    raider = null;
    farmMessage(farm.hive ? "Бджола вилупилась і летить до вулика!" : "Бджола вилупилась! Збудуй вулик.");
    audio.play("coin");
    if (isShopOpen) updateShopButtons();
  }
  if (farm.egg === "incubating" && !raider) {
    let closest = Infinity;
    for (const z of zombies) {
      if (z.userData.specialType !== "sanya" || distance(z.position, CONFIG.shopPos) < CONFIG.shopRadius + 2) continue;
      const d = distance(z.position, FARM.nest);
      if (d < closest) {
        closest = d;
        raider = z;
      }
    }
    if (!raider && farm.raidDelay <= 0 && !inShopZone && !isShopOpen) {
      raider = spawnZombie(dt, "sanya") ?? null;
      farm.raidDelay = 1;
    }
  }
}

function moveRaider(z, stepTime) {
  const data = z.userData;
  const fleeing = data.id === farm.carrier;
  const goal = fleeing ? data.escape : FARM.nest;
  const pos = z.position;
  const step = data.speed * stepTime * (fleeing ? 2.8 : 1.2);
  _zLookTarget.set(goal.x, pos.y, goal.z);
  _zPushDir.subVectors(_zLookTarget, pos).normalize();
  z.lookAt(_zLookTarget);
  const direction = Math.atan2(_zPushDir.z, _zPushDir.x);
  const side = data.id % 2 ? 1 : -1;
  for (const turn of [0, .55, 1.1, 1.58, 2.05, -.55, -1.1, -1.58, -2.05]) {
    const x = pos.x + step * Math.cos(direction + side * turn);
    const zz = pos.z + step * Math.sin(direction + side * turn);
    if (hasNearbyTreeBlock(x, zz, .35) || Math.hypot(x - CONFIG.shopPos.x, zz - CONFIG.shopPos.z) < CONFIG.shopRadius + 1) continue;
    pos.x = x;
    pos.z = zz;
    break;
  }
  data.parts.rArm.rotation.x = -1.45;
  data.parts.lLeg.rotation.x = Math.sin(gameTimeSeconds * (fleeing ? 22 : 14)) * .8;
  data.parts.rLeg.rotation.x = -data.parts.lLeg.rotation.x;
  if (!fleeing && distance(pos, FARM.nest) <= 1.25 && takeEgg(farm, data.id)) {
    data.parts.lArm.rotation.x = -1.1;
    data.escape = { x: pos.x, z: -CONFIG.playAreaHalf };
    farmMessage("Саня схопив яйце! Зупини його до бар’єра!");
    if (isShopOpen) updateShopButtons();
  } else if (fleeing && Math.max(Math.abs(pos.x), Math.abs(pos.z)) >= CONFIG.playAreaHalf - .1) {
    data.parts.lArm.rotation.x = -1.5;
    resolveTheft(farm, data.id, false);
    raider = null;
    theftTime = 4;
    if (isShopOpen) updateShopButtons();
  }
}

function drawFarm(dt) {
  const yaw = playerContainer.rotation.y;
  const vehicle = farmWorld.vehicle;
  const { buzz, moved } = farmWorld.update(farm, dt, gameTimeSeconds, playerPos, yaw, farm.egg === "carried" ? raider : null);
  farmWorld.updateSigns(activeCamera(), labelBounds);
  audio.loop("bee", controls.isLocked ? buzz : 0);
  audio.loop("wheels", controls.isLocked && canJump && moved > .001 ? .64 : 0);
  farmHUD(farm, playerPos, yaw, vehicle.position, raider, formatTime(Math.ceil(farm.hatchTime)),
    noticeTime > 0 ? notice : "", theftTime > 0);
}

function buildShopUI() {
  const container = document.getElementById("shop-items");
  container.innerHTML = "";

  for (let i = 2; i <= WEAPON_COUNT; i++) {
    const w = weapons[i];
    const div = document.createElement("div");
    div.className = w.type === "honey" ? "shop-item honey" : "shop-item";
    const ammo = ammoAmounts[i] ? `<button class="shop-btn ammo-btn" id="btn-ammo-${i}" title="Поповнити запас">
      +${ammoAmounts[i]} · $${w.ammoPrice}
    </button>` : "";
    div.innerHTML = `
      <span class="shop-item-name">${w.name}${w.hint ? `<small>${w.hint}</small>` : ""}</span>
      <button class="shop-btn" id="btn-buy-${i}">$${w.price}</button>
      ${ammo}
    `;
    container.appendChild(div);
    document
      .getElementById(`btn-buy-${i}`)
      .addEventListener("click", () => buyWeapon(i));
    document
      .getElementById(`btn-ammo-${i}`)
      ?.addEventListener("click", () => buyAmmo(i));
  }
}

function updateMedkitButton() {
  uiEls.medkit.disabled = hp >= stats.health || hp <= 0 || money < CONFIG.medkitPrice;
  uiEls.medkit.textContent = hp >= stats.health ? "Здоров’я повне" : "$" + CONFIG.medkitPrice;
}

function buyMedkit() {
  if (!inShopZone || hp <= 0 || hp >= stats.health || money < CONFIG.medkitPrice) return;
  hp = Math.min(stats.health, hp + CONFIG.medkitHeal);
  money -= CONFIG.medkitPrice;
  audio.play("purchase");
  updateUI();
  updateShopButtons();
}

function updateShopButtons() {
  refreshFarmShop(farm, money, ammoReserve[10], scaledWhole(ammoReserve[10] * FARM.sale, stats.money));
  updateMedkitButton();
  for (let i = 2; i <= WEAPON_COUNT; i++) {
    const btn = document.getElementById(`btn-buy-${i}`);
    const ammoBtn = document.getElementById(`btn-ammo-${i}`);
    if (!btn) continue;
    if (ownedWeapons.includes(i)) {
      btn.innerText = "✓ КУПЛЕНО";
      btn.classList.add("owned");
      btn.disabled = true;
    } else {
      btn.innerText = `$${weapons[i].price}`;
      btn.disabled = money < weapons[i].price;
      btn.classList.remove("owned");
    }
    if (ammoBtn) {
      ammoBtn.disabled =
        !ownedWeapons.includes(i) || money < weapons[i].ammoPrice;
    }
  }
}

function buyWeapon(id) {
  if (money >= weapons[id].price && !ownedWeapons.includes(id)) {
    money -= weapons[id].price;
    ownedWeapons.push(id);
    audio.play("purchase");
    if (weapons[id].type === "honey") {
      farmMessage("HONEY CANNON у рюкзаку [B]");
      updateUI();
      return;
    }
    ammoMag[id] = magazineSize(weapons[id]);
    ammoReserve[id] = 0;
    updateUI();
    updateShopButtons();
    refreshHotbarIcons();
    switchWeapon(id);
  }
}

function buyAmmo(id) {
  const w = weapons[id];
  if (ammoAmounts[id] && ownedWeapons.includes(id) && money >= w.ammoPrice) {
    money -= w.ammoPrice;
    ammoReserve[id] += ammoAmounts[id];
    audio.play("purchase");
    updateUI();
    updateShopButtons();
    updateAmmoDisplay();
    updateHotbarAmmo();
  }
}

function triggerDamageFlash(opacity = 0.5) {
  if (!uiEls.damageOverlay) return;
  uiEls.damageOverlay.style.opacity = opacity;
  damageFlashTimer = 0.08;
}

function updateFpsCounter(time) {
  fpsTimestamps.push(time);
  const cutoff = time - 1000;
  while (fpsTimestamps.length > 0 && fpsTimestamps[0] <= cutoff) {
    fpsTimestamps.shift();
  }
  if (time - lastFpsDomUpdate >= 200) {
    lastFpsDomUpdate = time;
    const fps = fpsTimestamps.length;
    const avgMs = fps > 0 ? (1000 / fps).toFixed(1) : "0.0";
    if (uiEls.fps) {
      uiEls.fps.innerText = `FPS: ${fps} (${avgMs}ms)`;
      uiEls.fps.className = fps >= 50 ? "" : fps >= 30 ? "fps-mid" : "fps-low";
    }
  }
}

function closeShop() {
  isShopOpen = false;
  document.getElementById("shop-menu").style.display = "none";
  controls.lock();
}

function resetGame() {
  farm = newFarm();
  raider = null;
  theftTime = noticeTime = 0;
  playerModel.position.y = 0;
  selectTab(false);
  document.getElementById("theft").hidden = true;
  farmWorld.update(farm, 0, 0, playerPos, 0, null);
  progress = newProgress();
  stats = playerStats(progress.ranks);
  upgradeUI.update(progress);
  hp = stats.health;
  score = 0;
  money = 0;
  ownedWeapons = [1];
  weaponIdx = 1;
  buildHotbar();
  isGameOver = false;
  isSniperAiming = false;
  isReloading = false;
  reloadTimer = 0;
  burnTimer = 0;
  slowTimer = 0;
  playerBushDmgCooldown = 0;
  damageFlashTimer = 0;
  lastTimerSec = -1;
  worldVisibilityDirty = true;
  effectiveSpeed = CONFIG.speed;
  camera.fov = normalFOV;
  camera.updateProjectionMatrix();
  document.getElementById("sniper-scope").style.display = "none";
  document.getElementById("hotbar").style.display = "flex";
  document.getElementById("aim").style.display = "block";
  document.getElementById("reload-wrap").style.display = "none";
  const burnOverlayEl = document.getElementById("burn-overlay");
  burnOverlayEl.style.opacity = 0;
  burnOverlayEl.classList.remove("burning");
  document.getElementById("slow-overlay").style.opacity = 0;

  playerPos.set(0, 0, 0);
  velocityY = 0;
  playerKnockback.set(0, 0, 0);

  effects.reset();
  audio.stopLoops();
  stepDistance = STEP_SPACING / 2;
  stepSide = 1;
  headshotTimer = 0;
  uiEls.headshot.classList.remove("visible");
  setCamera("rear");
  treesDestroyed = 0;
  zombies.forEach(removeZombie);
  zombies = [];
  bullets.forEach((b) => scene.remove(b));
  bullets = [];
  explosions.forEach((e) => {
    if (e.userData.mats) e.userData.mats.forEach((m) => m.dispose());
    scene.remove(e);
  });
  explosions = [];
  coins.forEach((c) => scene.remove(c));
  coins = [];
  sanyaBullets.forEach((b) => scene.remove(b));
  sanyaBullets = [];
  sanyaShootCooldown = {};
  nextZombieId = 0;

  for (const plant of plants) restorePlant(plant);
  lastShot = 0;
  isShooting = false;
  burnDmgAccum = 0;
  inShopZone = false;
  document.getElementById("ui-layer").style.display = "block";
  document.querySelectorAll(".hotbar-cell.reloading").forEach(el => el.classList.remove("reloading"));
  gameTimeSeconds = 0;

  initAmmo();
  updateUI();
  updateAmmoDisplay();
  refreshHotbarIcons();
  switchWeapon(1);
  document.getElementById("damage-overlay").style.opacity = 0;
  document.querySelector("#start-screen h1").innerText =
    "ГУБІК ЗОМБІ СТРІЛЯТИ 3D";
  document.querySelector("#start-screen h1").style.color = "#0f0";
  lastActionTime = performance.now();
}

function switchWeapon(idx) {
  if (!ownedWeapons.includes(idx) || !farm.slots.includes(idx)) return;

  if (isSniperAiming && weaponIdx === 5) {
    isSniperAiming = false;
    camera.fov = normalFOV;
    camera.updateProjectionMatrix();
    document.getElementById("sniper-scope").style.display = "none";
    document.getElementById("hotbar").style.display = "flex";
    document.getElementById("aim").style.display = "block";
  }

  isReloading = false;
  reloadTimer = 0;
  document.getElementById("reload-wrap").style.display = "none";

  document.getElementById(`hotbar-cell-${weaponIdx}`)?.classList.remove("reloading");
  weaponIdx = idx;
  updateUI();
  updateAmmoDisplay();

  if (currentFpsMesh) currentFpsMesh.visible = false;
  currentFpsMesh = fpsWeapons[idx];
  if (viewMode === "first") currentFpsMesh.visible = true;

  if (currentTpsMesh) currentTpsMesh.visible = false;
  currentTpsMesh = tpsWeapons[idx];
  if (viewMode !== "first") currentTpsMesh.visible = true;

  updateHotbarActive();
}

function setCamera(mode) {
  viewMode = mode;
  frontLight.visible = mode === "front";
  const external = mode !== "first";
  playerModel.visible = external;
  if (currentFpsMesh) currentFpsMesh.visible = !external;
  if (currentTpsMesh) currentTpsMesh.visible = external;
  document.getElementById("aim").style.display = mode === "front" ? "none" : "block";
  document.getElementById("aim").style.opacity = external ? "0.8" : "1";
  document.getElementById("camera-hint").textContent =
    mode === "front" ? "[C] Спереду" : mode === "rear" ? "[C] Ззаду" : "[C] Від очей";
}

function toggleCamera() {
  setCamera({ rear: "first", first: "front", front: "rear" }[viewMode]);
}

function positionFrontCamera() {
  _playerHead.set(playerPos.x, playerPos.y + (farm.riding ? 1.27 : 1.1), playerPos.z);
  _camDirNorm.set(0.72, 0.17, -1).normalize().applyQuaternion(playerContainer.quaternion);
  let distance = farm.riding ? 4.95 : 3.65;
  _camRay.set(_playerHead, _camDirNorm);
  if (_camRay.intersectBox(_shopAABB, _camHitPoint)) {
    distance = Math.min(distance, Math.max(0.45, _playerHead.distanceTo(_camHitPoint) - 0.25));
  }
  distance = Math.min(distance, terrain.groundHit(_playerHead, _camDirNorm, distance, 0.25));
  frontCamera.position.copy(_playerHead).addScaledVector(_camDirNorm, distance);
  frontCamera.lookAt(_playerHead);
  frontLight.position.copy(frontCamera.position);
  frontLight.position.y += 1.4;
}

function spawnCoin(dt = 1 / 60) {
  if (inShopZone || isShopOpen || coins.length >= 25) return;
  if (Math.random() > 1 - (1 - CONFIG.coinSpawnChance) ** (60 * dt)) return;
  const coin = Utils.createCoin();
  const angle = Math.random() * Math.PI * 2;
  const dist = 10 + Math.random() * 40;
  const x = THREE.MathUtils.clamp(
    playerPos.x + Math.cos(angle) * dist,
    -CONFIG.playAreaHalf,
    CONFIG.playAreaHalf,
  );
  const z = THREE.MathUtils.clamp(
    playerPos.z + Math.sin(angle) * dist,
    -CONFIG.playAreaHalf,
    CONFIG.playAreaHalf,
  );
  coin.position.set(x, terrain.heightAt(x, z) + 1, z);
  scene.add(coin);
  coins.push(coin);
}

function getDifficultyMultiplier() {
  const minutes = gameTimeSeconds / 60;
  const t = Math.min(1.0, minutes / CONFIG.difficultyRampMinutes);
  return CONFIG.difficultyMin + (1.0 - CONFIG.difficultyMin) * t;
}

function spawnZombie(dt = 1 / 60, forcedType = null) {
  if (inShopZone || isShopOpen || (!forcedType && zombies.length > 30)) return;
  const chance = CONFIG.zombieSpawnChance * Math.min(1, 0.75 + gameTimeSeconds / 720);
  if (!forcedType && Math.random() > 1 - (1 - chance) ** (60 * dt)) return;

  const diff = getDifficultyMultiplier();

  const specialType = forcedType ?? chooseType(Math.random(), diff, gameTimeSeconds, treesDestroyed);
  const variant = variants[specialType];

  const mutationChance = diff * THREE.MathUtils.clamp((gameTimeSeconds - 20) / 100, 0, 1);
  const isTank = specialType !== "sanya" && Math.random() < (specialType ? 0.1 : 0.15) * mutationChance;
  const isFast = !specialType && Math.random() < 0.2 * mutationChance;
  const isStrong = !specialType && Math.random() < 0.2 * mutationChance;

  const baseHp = 50 + 50 * CONFIG.difficultyMin;
  let zHp = baseHp;
  let zSpeed = CONFIG.zombieBaseSpeed * (0.6 + 0.4 * diff);
  let zScale = 1.0;
  let zDamage = 4 + 4 * CONFIG.difficultyMin;
  let zReward = CONFIG.zombieBaseReward;
  let zColor = 0x558855;
  let zResist = 1.0;
  let zScoreBonus = 1;
  let zData;

  if (isTank) {
    zHp *= 3.0;
    zScale = 1.5;
    zSpeed *= 0.7;
    zDamage *= 1.5;
    zReward += 30;
    zColor = 0x225522;
    zResist = 3.0;
    zScoreBonus += 15;
  }
  if (isStrong) {
    zHp *= 1.5;
    zDamage *= 2.5;
    zReward += 20;
    zColor = 0x884444;
    zResist = 1.5;
    zScoreBonus += 10;
  }
  if (isFast) {
    zSpeed *= 1.8;
    zHp *= 0.7;
    zReward += 15;
    zColor = 0x555588;
    zResist = 0.8;
    zScoreBonus += 5;
  }

  if (variant) {
    zHp *= variant.hp;
    zSpeed *= variant.speed;
    zDamage *= variant.attack;
    zReward += variant.reward - CONFIG.zombieBaseReward;
    zScoreBonus += variant.score;
    zResist *= variant.resist;
    if (isTank && specialType === "stone") {
      zScale = 1.6;
      zResist = 4;
    } else if (isTank && (specialType === "ice" || specialType === "fire")) {
      zScale = 1.4;
      zHp *= 2;
      zResist = specialType === "fire" ? 2 : 2.5;
    }
    if (specialType === "stone") zData = Utils.createStoneZombieModel();
    else if (specialType === "fire") zData = Utils.createFireZombieModel();
    else if (specialType === "ice") zData = Utils.createIceZombieModel();
    else zData = Utils.createVariantModel(specialType);
  } else if (specialType === "sanya") {
    zHp = 80 + 20 * CONFIG.difficultyMin;
    zSpeed = CONFIG.zombieBaseSpeed * 0.9;
    zDamage = 8;
    zReward = 45;
    zScoreBonus = 30;
    zData = Utils.createSanyaZombieModel();
  } else {
    zData = Utils.createZombieModel(zColor);
  }

  zHp *= 0.9 + Math.random() * 0.2;
  if (specialType === "slime") zReward = variant.reward * zHp / (baseHp * variant.hp);
  const speedFactor = zombieSpeedFactor(specialType);
  zSpeed *= (0.9 + Math.random() * 0.2) * speedFactor;
  const mesh = zData.mesh;

  mesh.scale.set(zScale, zScale, zScale);

  let x, z;
  let valid = false;
  for (let i = 0; i < 15; i++) {
    const angle = Math.random() * Math.PI * 2;
    const dist = CONFIG.zombieMinSpawnDist + Math.random() * 30;
    const origin = forcedType ? FARM.nest : playerPos;
    const tryX = origin.x + Math.cos(angle) * dist;
    const tryZ = origin.z + Math.sin(angle) * dist;
    if (
      Math.hypot(tryX - CONFIG.shopPos.x, tryZ - CONFIG.shopPos.z) <
      CONFIG.safeZoneRadius
    )
      continue;
    const clampedX = THREE.MathUtils.clamp(
      tryX,
      -CONFIG.playAreaHalf + 5,
      CONFIG.playAreaHalf - 5,
    );
    const clampedZ = THREE.MathUtils.clamp(
      tryZ,
      -CONFIG.playAreaHalf + 5,
      CONFIG.playAreaHalf - 5,
    );
    if (Math.hypot(clampedX - playerPos.x, clampedZ - playerPos.z) < 35)
      continue;
    if (hasNearbyTreeBlock(clampedX, clampedZ, 0.35 * zScale)) continue;
    x = clampedX;
    z = clampedZ;
    valid = true;
    break;
  }
  if (!valid) return;

  mesh.position.set(x, terrain.heightAt(x, z), z);

  mesh.userData = {
    hp: zHp,
    maxHp: zHp,
    baseHp: zHp,
    baseDamage: zDamage,
    speed: zSpeed,
    wanderSpeed: Math.min(CONFIG.zombieWanderSpeed * speedFactor, zSpeed),
    damage: zDamage,
    name: zombieName(specialType, { isStrong, isFast, isTank }),
    warned: false,
    reward: Math.round(zReward * Math.max(0.5, diff) * CONFIG.zombieRewardMultiplier),
    scoreBonus: Math.floor(zScoreBonus * (0.5 + 0.5 * diff)),
    parts: zData.parts,
    offset: Math.random() * 100,
    hpSprite: null,
    isProvoked: false,
    wanderTarget: new THREE.Vector3(),
    wanderTimer: 0,
    velocity: new THREE.Vector3(),
    velocityY: 0,
    attackTimer: 0,
    bushDmgCooldown: 0,
    knockbackResist: zResist,
    ...newEffects(),
    attackPush: (variant?.push ?? 20) * (isTank ? 1.25 : 1),
    id: nextZombieId++,
    specialType: specialType,
    detailMeshes: zData.detailMeshes,
    hitFlashTimer: 0,
  };
  if (specialType === "slime") {
    mesh.userData.generation = 0;
    mesh.userData.reward = 4 * Math.round(mesh.userData.reward / 4);
  }
  scaleZombie(mesh.userData, zombieGrowth(gameTimeSeconds));
  scene.add(mesh);
  zombies.push(mesh);
  return mesh;
}

function splitSlime(z) {
  const parent = z.userData;
  if (parent.generation >= 2) return;
  for (const side of [-1, 1]) {
    const { mesh, parts, detailMeshes } = Utils.createVariantModel("slime");
    mesh.scale.copy(z.scale).multiplyScalar(.7);
    mesh.position.copy(z.position);
    mesh.position.x = THREE.MathUtils.clamp(z.position.x + side * mesh.scale.x * .6, -CONFIG.playAreaHalf, CONFIG.playAreaHalf);
    mesh.userData = {
      ...parent, ...newEffects(), id: nextZombieId++, parts, detailMeshes,
      generation: parent.generation + 1,
      hp: parent.maxHp / 2, maxHp: parent.maxHp / 2, baseHp: parent.baseHp / 2,
      damage: parent.damage / 2, baseDamage: parent.baseDamage / 2,
      attackPush: parent.attackPush / 2, reward: parent.reward / 2,
      scoreBonus: Math.ceil(parent.scoreBonus / 2),
      hpSprite: null, hitFlashTimer: 0, attackTimer: .6, bushDmgCooldown: 0,
      velocity: new THREE.Vector3(side * 3, 0, 0), velocityY: 2,
      wanderTarget: new THREE.Vector3(), wanderTimer: 0, isProvoked: true,
    };
    scene.add(mesh);
    zombies.push(mesh);
  }
}

function removeZombie(z) {
  const sprite = z.userData.hpSprite;
  if (sprite) {
    sprite.material.map.dispose();
    sprite.material.dispose();
  }
  delete sanyaShootCooldown[z.userData.id];
  scene.remove(z);
}

function earnMoney(base) {
  const reward = scaledWhole(base, stats.money);
  money += reward;
  return reward;
}

function killZombie(index) {
  const z = zombies[index];
  if (!z) return;
  worldSound("zombieDeath", z.position);
  removeZombie(z);
  zombies.splice(index, 1);
  if (z.userData.specialType === "slime") splitSlime(z);
  if (z === raider) {
    raider = null;
    farm.raidDelay = 35;
    if (resolveTheft(farm, z.userData.id, true)) farmMessage("Яйце врятовано! Вилуплення триває.");
  }
  score += z.userData.scoreBonus || 1;
  const reward = earnMoney(z.userData.reward);
  grantKillXP(progress, reward);
  upgradeUI.update(progress);
  updateUI();
}

function flashZombieHit(z) {
  const meshes = z.userData.detailMeshes;
  if (!meshes) return;
  const hitMat = Utils.getZombieHitMaterial();
  for (let i = 0; i < meshes.length; i++) {
    meshes[i].material = hitMat;
  }
  z.userData.hitFlashTimer = 0.1;
}

function createExplosion(pos, radius, pierced, headTarget = null) {
  worldSound("explosion", pos);
  const ex = Utils.createExplosionEffect();
  ex.position.copy(pos);
  ex.userData.life = 0.55;
  ex.userData.maxLife = 0.55;
  ex.userData.maxScale = radius * 0.85;
  scene.add(ex);
  explosions.push(ex);

  for (let i = zombies.length - 1; i >= 0; i--) {
    const z = zombies[i];
    if (pierced?.has(z.userData.id)) continue;
    _knockDir.subVectors(z.position, pos);
    _knockDir.y += z.scale.y;
    const dist = _knockDir.length();
    if (dist < radius) {
      hitZombie(z, "explosive", weapons[6].damage * (1 - dist / radius), _knockDir.normalize(), z === headTarget);
    }
  }
  for (const plant of plants) {
    if (!plant.alive) continue;
    const dy = Math.max(plant.y - pos.y, 0, pos.y - plant.y - plant.height);
    const dist = Math.max(0, Math.hypot(plant.x - pos.x, dy, plant.z - pos.z) - plant.radius);
    if (dist < radius) damagePlant(plant, weapons[6].damage * 0.5 * (1 - dist / radius));
  }
}

function magazineSize(weapon) {
  return scaledWhole(weapon.magSize, stats.magazine);
}

function initAmmo() {
  for (let i = 1; i <= WEAPON_COUNT; i++) {
    const w = weapons[i];
    ammoMag[i] = w.type === "honey" ? 0 : magazineSize(w);
    ammoReserve[i] = 0;
  }
}

function startReload() {
  const w = weapons[weaponIdx];
  if (w.magSize === Infinity) return;
  if (weaponIdx !== 1 && ammoReserve[weaponIdx] <= 0) return;
  if (ammoMag[weaponIdx] >= magazineSize(w)) return;
  isReloading = true;
  reloadTimer = 0;
  reloadDuration = w.reloadTime / stats.reload;
  document.getElementById("reload-wrap").style.display = "flex";
  document.getElementById("reload-bar").style.width = "0%";
  document
    .getElementById(`hotbar-cell-${weaponIdx}`)
    ?.classList.add("reloading");
}

function finishReload() {
  const w = weapons[weaponIdx];
  const needed = magazineSize(w) - ammoMag[weaponIdx];
  const taken =
    weaponIdx === 1 ? needed : Math.min(needed, ammoReserve[weaponIdx]);
  ammoMag[weaponIdx] += taken;
  if (weaponIdx !== 1) ammoReserve[weaponIdx] -= taken;
  isReloading = false;
  reloadTimer = 0;
  document.getElementById("reload-wrap").style.display = "none";
  document
    .getElementById(`hotbar-cell-${weaponIdx}`)
    ?.classList.remove("reloading");
  updateAmmoDisplay();
  updateHotbarAmmo();
}

function updateAmmoDisplay() {
  const w = weapons[weaponIdx];
  const el = document.getElementById("ammo-display");
  if (w.magSize === Infinity) {
    el.textContent = "∞";
    el.classList.remove("low");
    return;
  }
  const mag = Math.ceil(ammoMag[weaponIdx] ?? 0);
  if (weaponIdx === 1) {
    el.textContent = `${mag} / ∞`;
    el.classList.toggle("low", mag === 0);
    return;
  }
  const res = Math.ceil(ammoReserve[weaponIdx] ?? 0);
  el.textContent = `${mag} / ${res}`;
  el.classList.toggle("low", mag === 0);
}

function updateHotbarAmmo() {
  for (let i = 1; i <= WEAPON_COUNT; i++) {
    const el = document.getElementById(`hotbar-ammo-${i}`);
    if (!el) continue;
    const w = weapons[i];
    if (w.magSize === Infinity || !ownedWeapons.includes(i)) {
      el.textContent = "";
    } else if (i === 1) {
      const mag = ammoMag[i] ?? 0;
      el.textContent = `${mag}|∞`;
      el.classList.toggle("empty", mag === 0);
    } else {
      const mag = Math.ceil(ammoMag[i] ?? 0);
      const res = Math.ceil(ammoReserve[i] ?? 0);
      el.textContent = `${mag}|${res}`;
      el.classList.toggle("empty", mag === 0);
    }
  }
}

function restorePlant(plant) {
  plant.hp = plant.maxHp;
  plant.shownHp = null;
  plant.respawnTimer = 0;
  Utils.setPlantAlive(plant, true);
  worldVisibilityDirty = true;
}

function damagePlant(plant, amount, byPlayer = true) {
  if (!plant.alive) return;
  plant.hp -= byPlayer ? amount * stats.damage : amount;
  if (plant.hp > 0) {
    if (plant.hpSprite && Math.ceil(plant.hp) !== plant.shownHp) {
      plant.shownHp = Math.ceil(plant.hp);
      Utils.updateHealthSprite(plant.hpSprite, plant.hp, plant.maxHp);
      plant.hpSprite.visible = true;
    }
    return;
  }
  plant.respawnTimer = CONFIG.treeRespawnTime + Math.random() * 20;
  Utils.setPlantAlive(plant, false);
  worldSound(plant.type === "bush" ? "bush" : "tree", plant);
  if (byPlayer && plant.type !== "bush") {
    treesDestroyed++;
    farm.wood++;
    updateUI();
  }
}

function scorchNearbyPlants(z, dt) {
  const pos = z.position;
  for (const p of getCellItems(plantGrid, pos.x, pos.z)) {
    if (!p.alive || pos.y > p.y + p.height) continue;
    if ((p.x - pos.x) ** 2 + (p.z - pos.z) ** 2 < (p.radius + 0.9 * z.scale.x) ** 2) {
      damagePlant(p, CONFIG.fireAuraDPS * dt, false);
    }
  }
}

function hitZombie(z, type, amount, dir, headshot = false) {
  const data = z.userData;
  const dealt = directHit(data, type, amount * stats.damage, headshot, stats.duration);
  if (headshot && dealt > 0) {
    headshotTimer = 0.65;
    uiEls.headshot.classList.add("visible");
  }
  if (data.hp <= 0) {
    killZombie(zombies.indexOf(z));
    return;
  }
  if (dealt > 0) {
    worldSound("zombieHurt", z.position);
    if (type !== "flame") flashZombieHit(z);
  }
  const factor = impulseFactor(data, type) / z.scale.x;
  if (factor === 0) return;
  let force = amount * CONFIG.zombieKnockbackFactor, lift = 4.5;
  if (type === "explosive") { force = 15; lift = 10; }
  if (type === "water") { force = 38; lift = 6; }
  if (type === "acid" || type === "honey") { force = 3; lift = 0.8; }
  data.velocity.x += dir.x * force * factor;
  data.velocity.z += dir.z * force * factor;
  if (type === "explosive" || z.position.y <= terrain.heightAt(z.position.x, z.position.z) + 0.05) {
    data.velocityY = Math.min(Math.max(data.velocityY, lift * factor), CONFIG.zombieMaxAirVelocityY);
  }
}

function splashAcid(pos) {
  effects.impact(pos, "acid");
  worldSound("corrosion", pos);
  for (const z of zombies) {
    const dy = Math.max(0, z.position.y - pos.y, pos.y - z.position.y - 2.15 * z.scale.y);
    if ((z.position.x - pos.x) ** 2 + dy ** 2 + (z.position.z - pos.z) ** 2 <= ACID.splash ** 2) {
      z.userData.poison = ACID.poison * stats.duration;
      z.userData.isProvoked = true;
    }
  }
}

function dodgeShot(origin, dir, range) {
  for (const z of zombies) {
    const d = z.userData;
    if (d.specialType !== "wind" || d.dodgeCooldown > 0) continue;
    _target.subVectors(z.position, origin);
    _target.y += z.scale.y;
    const ahead = _target.dot(dir);
    if (ahead < 1 || ahead > Math.min(35, range)) continue;
    if (_target.lengthSq() - ahead ** 2 > (1.4 * z.scale.x) ** 2) continue;
    d.dodgeCooldown = 1.35;
    const side = Math.random() < 0.5 ? 16 : -16;
    d.velocity.x += dir.z * side;
    d.velocity.z -= dir.x * side;
  }
}

function aimWeapon() {
  const gun = viewMode !== "first" ? currentTpsMesh : currentFpsMesh.children[0];
  gun.getObjectByName("muzzle").getWorldPosition(_muzzlePos);
  camera.getWorldDirection(_aimDir);
  const hit = traceShot(camera.position, _aimDir, 120, terrain, plants, zombies, null, CONFIG);
  let distance = Math.min(120, hit.distance);
  for (const w of hit.wind) distance = Math.min(distance, w.distance);
  _target.copy(camera.position).addScaledVector(_aimDir, distance);
  _shotDir.subVectors(_target, _muzzlePos).normalize();
  if (_shotDir.dot(_aimDir) < 0.1) _shotDir.copy(_aimDir);
}

function fireStream(w, dt) {
  const duration = Math.min(dt, ammoMag[weaponIdx] / w.fuelPerSecond);
  const before = Math.ceil(ammoMag[weaponIdx]);
  ammoMag[weaponIdx] -= duration * w.fuelPerSecond;
  if (ammoMag[weaponIdx] < 1e-8) ammoMag[weaponIdx] = 0;
  if (before !== Math.ceil(ammoMag[weaponIdx])) {
    updateAmmoDisplay();
    updateHotbarAmmo();
  }
  flameActive = true;
  const hit = traceShot(_muzzlePos, _shotDir, w.range, terrain, plants, zombies, null, CONFIG);
  effects.flame(_muzzlePos, _shotDir, Math.min(hit.distance, w.range), gameTimeSeconds);
  const amount = w.damage * duration;
  for (const pass of hit.wind) hitZombie(pass.zombie, "flame", amount, _shotDir, pass.headshot);
  if (hit.zombie) hitZombie(hit.zombie, "flame", amount, _shotDir, hit.headshot);
  if (hit.plant) damagePlant(hit.plant, amount * 2);
}

function shoot(dt) {
  if (inShopZone || isReloading) return;
  const w = weapons[weaponIdx];
  if (ammoMag[weaponIdx] <= 0) {
    startReload();
    return;
  }
  const now = performance.now();
  if (now - lastShot < w.delay * stats.delay) return;
  lastShot = lastActionTime = now;
  aimWeapon();
  dodgeShot(_muzzlePos, _shotDir, w.range ?? w.speed * stats.velocity * 3);
  if (w.type === "flame") {
    fireStream(w, dt);
  } else {
    audio.play("weapon" + weaponIdx);
    ammoMag[weaponIdx]--;
    updateAmmoDisplay();
    updateHotbarAmmo();
    if (currentFpsMesh && viewMode === "first") {
      const mesh = currentFpsMesh.children[0];
      mesh.position.z += w.delay < 200 ? 0.042 : 0.12;
      mesh.rotation.x += w.delay < 200 ? 0.028 : 0.09;
    }
    for (let i = 0; i < w.count; i++) {
      const dir = _shotDir.clone();
      if (w.spread > 0 && !isSniperAiming) {
        dir.x += (Math.random() - 0.5) * w.spread;
        dir.y += (Math.random() - 0.5) * w.spread;
        dir.z += (Math.random() - 0.5) * w.spread;
        dir.normalize();
      }
      const bullet = Utils.createProjectileMesh(weaponIdx);
      bullet.position.copy(_muzzlePos);
      bullet.lookAt(_bHit.copy(_muzzlePos).add(dir));
      bullet.userData = { dir, weapon: w, traveled: 0, life: 3, pierced: new Set() };
      scene.add(bullet);
      bullets.push(bullet);
    }
  }
  if (ammoMag[weaponIdx] <= 0) startReload();
}

function splashLiquid(pos, type) {
  effects.impact(pos, type);
  worldSound("splash", pos);
}

function updateBullets(dt) {
  for (let i = bullets.length - 1; i >= 0; i--) {
    const b = bullets[i];
    const { dir, weapon: w, pierced } = b.userData;
    const distance = w.speed * stats.velocity * dt;
    const hit = traceShot(b.position, dir, distance, terrain, plants, zombies, pierced, CONFIG);
    for (const pass of hit.wind) {
      pierced.add(pass.zombie.userData.id);
      const damage = shotDamage(w, b.userData.traveled + pass.distance);
      hitZombie(pass.zombie, w.type, damage, dir, pass.headshot);
      _bHit.copy(b.position).addScaledVector(dir, pass.distance);
      if (w.type === "acid") splashAcid(_bHit);
      if (w.type === "water" || w.type === "honey") splashLiquid(_bHit, w.type);
    }
    const step = Math.min(distance, hit.distance);
    b.position.addScaledVector(dir, step);
    b.userData.traveled += step;
    b.userData.life -= dt;
    if (hit.distance !== Infinity) {
      if (hit.blocked) {
        if (w.type === "water") splashLiquid(b.position, w.type);
      } else if (w.type === "explosive") {
        createExplosion(b.position, w.aoe, pierced, hit.headshot ? hit.zombie : null);
      } else {
        const amount = shotDamage(w, b.userData.traveled);
        if (hit.zombie) hitZombie(hit.zombie, w.type, amount, dir, hit.headshot);
        if (hit.plant) damagePlant(hit.plant, amount);
        if (w.type === "acid") splashAcid(b.position);
        if (w.type === "water" || w.type === "honey") splashLiquid(b.position, w.type);
      }
    } else if (b.userData.life > 0 &&
        Math.abs(b.position.x) < terrain.size / 2 && Math.abs(b.position.z) < terrain.size / 2) {
      continue;
    }
    scene.remove(b);
    bullets.splice(i, 1);
  }
}

function updateUI() {
  if (isShopOpen) updateShopButtons();
  if (uiEls.weapon) {
    uiEls.weapon.innerText = weapons[weaponIdx].name;
    uiEls.weapon.style.color =
      "#" + weapons[weaponIdx].color.toString(16).padStart(6, "0");
  }
  if (uiEls.hp) uiEls.hp.innerText = Math.ceil(hp) + "/" + stats.health;
  if (uiEls.score) uiEls.score.innerText = score;
  if (uiEls.trees) {
    uiEls.trees.textContent = treesDestroyed < WOOD_THRESHOLD
      ? `Дерева ${treesDestroyed}/${WOOD_THRESHOLD}` : "Ліс прокинувся";
    uiEls.trees.classList.toggle("awake", treesDestroyed >= WOOD_THRESHOLD);
  }
  if (uiEls.money) uiEls.money.innerText = "$" + money;
  updateAmmoDisplay();
  updateHotbarAmmo();
}

function formatTime(seconds) {
  const m = Math.floor(seconds / 60)
    .toString()
    .padStart(2, "0");
  const s = Math.floor(seconds % 60)
    .toString()
    .padStart(2, "0");
  return `${m}:${s}`;
}

function animate() {
  requestAnimationFrame(animate);
  if (isGameOver) return;

  const time = performance.now();
  const dt = Math.min((time - lastTime) / 1000, 0.05);
  lastTime = time;

  updateFpsCounter(time);

  if (choosing || packing) return;
  if (!controls.isLocked && !inShopZone) {
    renderer.render(scene, activeCamera());
    return;
  }

  gameTimeSeconds += dt;
  flameActive = false;
  let burning = burnTimer > 0 ? 1 : 0;
  let corrosion = 0;
  if (headshotTimer > 0) {
    headshotTimer -= dt;
    if (headshotTimer <= 0) uiEls.headshot.classList.remove("visible");
  }
  effects.startFrame(dt);
  const wholeSec = Math.floor(gameTimeSeconds);
  if (wholeSec !== lastTimerSec) {
    lastTimerSec = wholeSec;
    if (uiEls.timer) uiEls.timer.innerText = formatTime(gameTimeSeconds);
  }

  if (damageFlashTimer > 0) {
    damageFlashTimer -= dt;
    if (damageFlashTimer <= 0) {
      damageFlashTimer = 0;
      if (uiEls.damageOverlay) uiEls.damageOverlay.style.opacity = 0;
    }
  }

  if (!inShopZone && hp < stats.health && time - lastActionTime > 2000) {
    regenAccumulator += dt;
    if (regenAccumulator >= 1.0) {
      hp = Math.min(stats.health, hp + 1);
      regenAccumulator = 0;
      updateUI();
    }
  } else {
    regenAccumulator = 0;
  }

  if (barrier.children[0]) {
    barrier.children[0].material.emissiveIntensity =
      0.8 + Math.sin(time * 0.003) * 0.6;
  }

  clouds.forEach((c) => {
    c.mesh.position.x += c.speedX * dt * 0.5;
    c.mesh.position.z += c.speedZ * dt * 0.5;
    if (c.mesh.position.x > 300) c.mesh.position.x -= 600;
    if (c.mesh.position.x < -300) c.mesh.position.x += 600;
    if (c.mesh.position.z > 300) c.mesh.position.z -= 600;
    if (c.mesh.position.z < -300) c.mesh.position.z += 600;
  });

  if (isReloading) {
    reloadTimer += dt;
    const progress = Math.min(reloadTimer / reloadDuration, 1.0);
    if (uiEls.reloadBar) uiEls.reloadBar.style.width = `${progress * 100}%`;
    if (reloadTimer >= reloadDuration) finishReload();
  }

  const burnOverlay = uiEls.burnOverlay;
  if (burnTimer > 0) {
    burnTimer -= dt;
    burnDmgAccum += dt;
    if (burnDmgAccum >= 1.0) {
      hurtPlayer(CONFIG.burnDPS * zombieDamageFactor(zombieGrowth(gameTimeSeconds)));
      burnDmgAccum -= 1.0;
    }
    if (burnOverlay) {
      burnOverlay.classList.add("burning");
      burnOverlay.style.setProperty(
        "--b-op",
        Math.min(burnTimer / CONFIG.burnDuration, 1.0).toFixed(2),
      );
      burnOverlay.style.opacity = Math.min(burnTimer / CONFIG.burnDuration, 0.8);
    }
    if (burnTimer <= 0) {
      burnTimer = 0;
      burnDmgAccum = 0;
      if (burnOverlay) {
        burnOverlay.style.opacity = 0;
        burnOverlay.classList.remove("burning");
      }
    }
  }

  const playerBush = bushAt(playerPos.x, playerPos.y, playerPos.z);
  const playerInThornyBush = playerBush?.isThorny;

  if (playerBushDmgCooldown > 0) playerBushDmgCooldown -= dt;
  if (playerInThornyBush && !inShopZone && playerBushDmgCooldown <= 0) {
    hurtPlayer(CONFIG.thornyBushDPS);
    playerBushDmgCooldown = 1.0;
    triggerDamageFlash(0.35);
  }

  let speedMult = 1.0;
  const slowOverlay = uiEls.slowOverlay;
  if (slowTimer > 0) {
    slowTimer -= dt;
    speedMult *= CONFIG.slowFactor;
    if (slowOverlay) {
      slowOverlay.style.opacity = Math.min(slowTimer / CONFIG.slowDuration, 0.65);
    }
    if (slowTimer <= 0) {
      slowTimer = 0;
      if (slowOverlay) slowOverlay.style.opacity = 0;
    }
  }
  if (playerInThornyBush) {
    speedMult *= CONFIG.thornyBushSlowFactor;
  }
  effectiveSpeed = (farm.riding ? FARM.vehicleSpeed : CONFIG.speed) * speedMult * stats.speed;

  for (let i = sanyaBullets.length - 1; i >= 0; i--) {
    const sb = sanyaBullets[i];
    _enemyShotDir.copy(sb.userData.vel).normalize();
    const shield = shopHit(sb.position, _enemyShotDir, sb.userData.vel.length() * dt, CONFIG);
    sb.position.addScaledVector(sb.userData.vel, dt);
    sb.userData.life -= dt;
    if (
      shield !== Infinity ||
      sb.userData.life <= 0 ||
      sb.position.y <= terrain.heightAt(sb.position.x, sb.position.z) ||
      Math.abs(sb.position.x) > CONFIG.playAreaHalf + 10 ||
      Math.abs(sb.position.z) > CONFIG.playAreaHalf + 10
    ) {
      scene.remove(sb);
      sanyaBullets.splice(i, 1);
      continue;
    }
    const sdx = sb.position.x - playerPos.x;
    const sdy = sb.position.y - (playerPos.y + 1.0);
    const sdz = sb.position.z - playerPos.z;
    if (!inShopZone && sdx * sdx + sdy * sdy + sdz * sdz < 2.25) {
      hurtPlayer(sb.userData.damage, true);
      triggerDamageFlash(0.5);
      scene.remove(sb);
      sanyaBullets.splice(i, 1);
    }
  }

  for (const plant of plants) {
    if (!plant.alive) {
      plant.respawnTimer -= dt;
      if (plant.respawnTimer <= 0) {
        if (plant.type !== "bush" &&
            Math.hypot(plant.x - playerPos.x, plant.z - playerPos.z) < plant.radius + 0.4) continue;
        restorePlant(plant);
      }
    }
  }

  const movedVisSq =
    (playerPos.x - _lastVisPos.x) ** 2 + (playerPos.z - _lastVisPos.z) ** 2;
  if (worldVisibilityDirty || movedVisSq > 1.0) {
    Utils.updateWorldVisibility(playerPos, treeColliders, worldChunks);
    _lastVisPos.copy(playerPos);
    worldVisibilityDirty = false;
  }

  if (hp <= 0) {
    if (!isGameOver) {
      isGameOver = true;
      audio.stopLoops();
      audio.play("death");
      controls.unlock();
      document.getElementById("final-score").innerText = score;
      document.getElementById("game-over").style.display = "flex";
    }
    return;
  }

  const canMove = controls.isLocked && !isShopOpen;
  _prevPlayerPos.copy(playerPos);

  velocityY -= CONFIG.gravity * dt;
  playerKnockback.multiplyScalar(0.9 ** (dt * 60));

  _moveForwardVec.set(0, 0, -1).applyQuaternion(camera.quaternion);
  _moveForwardVec.y = 0;
  _moveForwardVec.normalize();
  _moveRightVec.set(1, 0, 0).applyQuaternion(camera.quaternion);
  _moveRightVec.y = 0;
  _moveRightVec.normalize();

  const moveSpeed = effectiveSpeed * dt;
  _moveVec.set(0, 0, 0);

  if (canMove) {
    if (moveForward) {
      _moveVec.add(_moveForwardVec);
      lastActionTime = time;
    }
    if (moveBackward) {
      _moveVec.sub(_moveForwardVec);
      lastActionTime = time;
    }
    if (moveRight) {
      _moveVec.add(_moveRightVec);
      lastActionTime = time;
    }
    if (moveLeft) {
      _moveVec.sub(_moveRightVec);
      lastActionTime = time;
    }
  }

  if (_moveVec.lengthSq() > 0) _moveVec.normalize().multiplyScalar(moveSpeed);
  _moveVec.addScaledVector(playerKnockback, dt);

  if (_moveVec.lengthSq() > 0) {
    _nextPos.copy(playerPos).add(_moveVec);
    const padding = farm.riding ? .72 : .3;
    let collision = hasNearbyTreeBlock(_nextPos.x, _nextPos.z, padding) ||
      (distance(_nextPos, FARM.nest) < .72 + padding && distance(_nextPos, FARM.nest) < distance(playerPos, FARM.nest)) ||
      (farm.hive && distance(_nextPos, FARM.hive) < .83 + padding && distance(_nextPos, FARM.hive) < distance(playerPos, FARM.hive));
    if (!collision) {
      const sdx = Math.abs(_nextPos.x - CONFIG.shopPos.x);
      const sdz = Math.abs(_nextPos.z - CONFIG.shopPos.z);
      const radius = farm.riding ? .85 : .4;
      if (sdx < 3.75 + radius && sdz < 3.25 + radius) collision = true;
    }
    if (!collision) playerPos.add(_moveVec);
  }

  playerPos.x = THREE.MathUtils.clamp(
    playerPos.x,
    -CONFIG.playAreaHalf,
    CONFIG.playAreaHalf,
  );
  playerPos.z = THREE.MathUtils.clamp(
    playerPos.z,
    -CONFIG.playAreaHalf,
    CONFIG.playAreaHalf,
  );
  const floorY = terrain.heightAt(playerPos.x, playerPos.z);
  playerPos.y += velocityY * dt;
  if (canJump || playerPos.y <= floorY) {
    playerPos.y = floorY;
    velocityY = 0;
    canJump = true;
  }
  playerContainer.position.copy(playerPos);
  const inside = Math.hypot(playerPos.x - CONFIG.shopPos.x, playerPos.z - CONFIG.shopPos.z) < CONFIG.shopRadius;
  if (inside && !inShopZone) {
    inShopZone = true;
    controls.unlock();
    updateShopButtons();
  } else if (!inside && inShopZone) {
    inShopZone = false;
    if (isShopOpen) closeShop();
  }

  if (canJump && canMove && !farm.riding) {
    const walked = Math.hypot(playerPos.x - _prevPlayerPos.x, playerPos.z - _prevPlayerPos.z);
    stepDistance += walked;
    if (walked > 0.001 && (playerBush || bushAt(playerPos.x, playerPos.y, playerPos.z))) {
      audio.play("rustle");
    }
    if (stepDistance >= STEP_SPACING) {
      stepDistance %= STEP_SPACING;
      stepSide *= -1;
      audio.play("step", 1, stepSide * 0.06);
    }
  }

  const seatHeight = farm.riding ? .43 : 0;
  playerModel.position.y = seatHeight;
  if (viewMode !== "first") {
    _camEuler.setFromQuaternion(camera.quaternion);
    playerContainer.rotation.y = _camEuler.y;
    _camDirNorm.set(0, 0, 1).applyQuaternion(camera.quaternion);
    _playerHead.set(playerPos.x, playerPos.y + seatHeight + CONFIG.camHeight3rd, playerPos.z);

    let camDist = CONFIG.camDist3rd;
    _camRay.set(_playerHead, _camDirNorm);
    if (_camRay.intersectBox(_shopAABB, _camHitPoint)) {
      const hitDist = _playerHead.distanceTo(_camHitPoint);
      if (hitDist < camDist) camDist = Math.max(0.4, hitDist - 0.25);
    }
    camDist = Math.min(camDist, terrain.groundHit(_playerHead, _camDirNorm, camDist, 0.25));
    if (viewMode === "front") {
      camera.position.set(playerPos.x, playerPos.y + seatHeight + CONFIG.camHeight, playerPos.z);
      positionFrontCamera();
    } else {
      camera.position.copy(_playerHead).addScaledVector(_camDirNorm, camDist);
    }

    const isMoving = _moveVec.lengthSq() > 0.0001;
    if (farm.riding) {
      playerParts.lLeg.rotation.x = 1.2;
      playerParts.rLeg.rotation.x = 1.2;
    } else if (isMoving) {
      const swing = stepSide * Math.cos(Math.PI * stepDistance / STEP_SPACING);
      playerParts.lLeg.rotation.x = swing;
      playerParts.rLeg.rotation.x = -swing;
    } else {
      playerParts.lLeg.rotation.x = 0;
      playerParts.rLeg.rotation.x = 0;
    }

    const pose = weapons[weaponIdx].pose;
    const aimAngle = THREE.MathUtils.clamp(_camEuler.x, -1.2, 1.2);
    playerParts.rArm.rotation.set(1.5 + aimAngle, pose.rightYaw, 0, "YXZ");
    playerParts.lArm.rotation.set(1.51 + aimAngle, -pose.leftYaw, 0, "YXZ");
    playerParts.lArm.scale.y = pose.reach;
  } else {
    camera.position.set(playerPos.x, playerPos.y + seatHeight + CONFIG.camHeight, playerPos.z);
    playerContainer.rotation.y = camera.rotation.y;
  }

  if (currentFpsMesh && viewMode === "first") {
    const wM = currentFpsMesh.children[0];
    if (weaponIdx === 1) _fpsTargetVec.set(0.2, -0.2, -0.4);
    else if (weaponIdx === 2) _fpsTargetVec.set(0.22, -0.25, -0.4);
    else if (weaponIdx === 3) _fpsTargetVec.set(0.25, -0.3, -0.5);
    else if (weaponIdx === 4) _fpsTargetVec.set(0.25, -0.25, -0.5);
    else if (weaponIdx === 5) {
      if (isSniperAiming) _fpsTargetVec.set(0, -0.18, -0.45);
      else _fpsTargetVec.set(0.18, -0.22, -0.45);
    } else if (weaponIdx === 6) _fpsTargetVec.set(0.25, -0.15, -0.2);
    else _fpsTargetVec.set(0.26, -0.265, -0.47);

    wM.position.z = THREE.MathUtils.lerp(wM.position.z, _fpsTargetVec.z, 0.12);
    wM.rotation.x = THREE.MathUtils.lerp(wM.rotation.x, 0, 0.12);
    const sway = isSniperAiming ? 0 : Math.sin(time * 0.005) * 0.002;
    wM.position.x = THREE.MathUtils.lerp(wM.position.x, _fpsTargetVec.x, 0.1);
    wM.position.y = THREE.MathUtils.lerp(wM.position.y, _fpsTargetVec.y + sway, 0.1);
  }

  if (isShooting && !inShopZone && controls.isLocked) shoot(dt);
  updateBullets(dt);

  for (let i = explosions.length - 1; i >= 0; i--) {
    const ex = explosions[i];
    ex.userData.life -= dt;
    if (ex.userData.life <= 0) {
      if (ex.userData.mats) {
        for (let m = 0; m < ex.userData.mats.length; m++) {
          ex.userData.mats[m].dispose();
        }
      }
      scene.remove(ex);
      explosions.splice(i, 1);
      continue;
    }

    const t = 1 - ex.userData.life / ex.userData.maxLife;
    const ms = ex.userData.maxScale;
    const { coreMesh, fireMesh, ringMesh, debrisMesh } = ex.userData.parts;
    const [coreMat, fireMat, ringMat, debrisMat] = ex.userData.mats;

    const coreScale = 0.5 + t * ms * 0.8;
    coreMesh.scale.setScalar(coreScale);
    coreMat.opacity = Math.max(0, 1 - t * 2.6);

    const fireScale = 0.25 + Math.pow(t, 0.45) * ms * 0.9;
    fireMesh.scale.setScalar(fireScale);
    fireMesh.rotation.y += dt * 1.4;
    fireMat.opacity = Math.max(0, (1 - t) * 1.15);

    const ringScale = 0.4 + t * ms * 1.35;
    ringMesh.scale.set(ringScale, 1, ringScale);
    ringMat.opacity = Math.max(0, (1 - t) * 0.8);

    const debrisScale = 0.35 + Math.pow(t, 0.55) * ms * 1.05;
    debrisMesh.scale.setScalar(debrisScale);
    debrisMesh.position.y = t * 1.8;
    debrisMesh.rotation.y -= dt * 1.1;
    debrisMat.opacity = Math.max(0, (1 - t * 0.85) * 0.85);
  }

  activeCamera().updateMatrixWorld();
  labelBounds.length = 0;
  spawnZombie(dt);
  spawnCoin(dt);

  for (let i = coins.length - 1; i >= 0; i--) {
    const c = coins[i];
    const cdx = c.position.x - playerPos.x;
    const cdy = c.position.y - playerPos.y;
    const cdz = c.position.z - playerPos.z;
    const distSq = cdx * cdx + cdy * cdy + cdz * cdz;
    if (distSq < 2.25) {
      earnMoney(CONFIG.coinValue);
      audio.play("coin");
      updateUI();
      scene.remove(c);
      coins.splice(i, 1);
    } else {
      c.visible = distSq < 16900;
      if (c.visible) c.rotation.y += dt * 2;
    }
  }

  updateFarm(dt);
  const growth = zombieGrowth(gameTimeSeconds);
  let nearest = null;
  let nearestDistance = 30;
  for (let i = zombies.length - 1; i >= 0; i--) {
    const z = zombies[i];
    if (!z) continue;

    if (z.userData.hitFlashTimer > 0) {
      z.userData.hitFlashTimer -= dt;
      if (z.userData.hitFlashTimer <= 0) {
        z.userData.hitFlashTimer = 0;
        const detailMat = Utils.getZombieDetailMaterial();
        const meshes = z.userData.detailMeshes;
        if (meshes) {
          for (let m = 0; m < meshes.length; m++) {
            meshes[m].material = detailMat;
          }
        }
      }
    }

    const data = z.userData;
    if (data.specialType === "fire") scorchNearbyPlants(z, dt);
    scaleZombie(data, growth);
    const oldHp = data.hp;
    const effectSpeed = tickEffects(data, dt, effects.inPool(z.position),
      stats.duration, stats.damage, effects.inPool(z.position, "honey"));
    if (data.bushDmgCooldown > 0) data.bushDmgCooldown -= dt;
    const zInThornyBush = !variants[data.specialType]?.thornsImmune &&
      bushAt(z.position.x, z.position.y, z.position.z)?.isThorny;
    if (zInThornyBush && data.bushDmgCooldown <= 0) {
      damageZombie(data, "thorn", CONFIG.thornyBushDPS);
      data.bushDmgCooldown = 1;
    }
    if (data.hp <= 0) {
      killZombie(i);
      continue;
    }
    if (data.hp < oldHp) worldSound("zombieHurt", z.position);
    const moveFactor = effectSpeed * (zInThornyBush ? CONFIG.thornyBushSlowFactor : 1);
    const grounded = data.velocityY <= 0 && z.position.y <= terrain.heightAt(z.position.x, z.position.z) + 0.001;
    data.velocityY -= CONFIG.gravity * dt;
    data.velocity.multiplyScalar(0.9 ** (dt * 60));
    z.position.addScaledVector(data.velocity, dt);

    const pushTrees = getCellItems(treeGrid, z.position.x, z.position.z);
    for (let ti = 0; ti < pushTrees.length; ti++) {
      const tree = pushTrees[ti];
      if (!tree.alive) continue;
      const dx = z.position.x - tree.x;
      const dz = z.position.z - tree.z;
      const minDist = tree.radius + 0.35 * z.scale.x;
      const distSq = dx * dx + dz * dz;
      if (distSq < minDist * minDist && distSq > 0.000001) {
        const dist2D = Math.sqrt(distSq);
        z.position.x = tree.x + (dx / dist2D) * minDist;
        z.position.z = tree.z + (dz / dist2D) * minDist;
        z.userData.velocity.x *= 0.3;
        z.userData.velocity.z *= 0.3;
      }
    }

    z.userData.attackTimer -= dt;

    _zDirToPlayer.subVectors(playerPos, z.position);
    const dist = _zDirToPlayer.length();
    _zDirToPlayer.y = 0;
    const dirLen = _zDirToPlayer.length();
    if (dirLen > 0.0001) _zDirToPlayer.divideScalar(dirLen);
    else _zDirToPlayer.set(0, 0, 1);

    z.visible = dist < 122;
    if (dist > 135 && z !== raider && data.specialType !== "wood" && !data.burn && !data.poison && !data.puddle) {
      removeZombie(z);
      zombies.splice(i, 1);
      continue;
    }
    updateZombieLabel(z, dist);
    if (dist < 28) {
      const level = 1 / (1 + (dist / 9) ** 2);
      if (data.burn || data.specialType === "fire") burning = Math.max(burning, level);
      if (data.poison || data.puddle) corrosion = Math.max(corrosion, level);
    }
    if (!inShopZone) {
      if (dist < nearestDistance) {
        nearest = z;
        nearestDistance = dist;
      }
      if (dist > 18) data.warned = false;
      if (!data.warned && dist < 14) {
        data.warned = true;
        data.attackTimer = Math.max(data.attackTimer, 0.45);
      }
    }

    const shopDx = z.position.x - CONFIG.shopPos.x;
    const shopDz = z.position.z - CONFIG.shopPos.z;
    const atShopBorder =
      shopDx * shopDx + shopDz * shopDz < (CONFIG.shopRadius + 1.5) ** 2;

    if (z === raider) {
      moveRaider(z, dt * moveFactor);
    } else if (atShopBorder) {
      _zPushDir.set(shopDx, 0, shopDz);
      const pushLen = _zPushDir.length();
      if (pushLen > 0.0001) _zPushDir.divideScalar(pushLen);
      else _zPushDir.set(0, 0, 1);
      if (inShopZone) {
        const edgeDist = CONFIG.shopRadius + 1.0;
        z.position.x = CONFIG.shopPos.x + _zPushDir.x * edgeDist;
        z.position.z = CONFIG.shopPos.z + _zPushDir.z * edgeDist;
        z.userData.velocity.x *= 0.1;
        z.userData.velocity.z *= 0.1;
        _zLookTarget.set(playerPos.x, z.position.y, playerPos.z);
        z.lookAt(_zLookTarget);
        z.userData.parts.rArm.rotation.x = -2.2 + Math.sin(time * 0.003) * 0.3;
        z.userData.parts.lLeg.rotation.x = 0;
        z.userData.parts.rLeg.rotation.x = 0;
      } else {
        z.position.addScaledVector(_zPushDir, 5 * dt);
      }
    } else {
      let shouldChase = z.userData.specialType === "wood";
      if (z.userData.isProvoked) {
        if (dist < CONFIG.zombieProvokedRange) shouldChase = true;
        else z.userData.isProvoked = false;
      } else {
        if (dist < CONFIG.zombieAggroRange) shouldChase = true;
      }

      let skipNormalMovement = false;

      if (z.userData.specialType === "sanya") {
        skipNormalMovement = true;
        const zId = z.userData.id;
        if (!sanyaShootCooldown[zId])
          sanyaShootCooldown[zId] = 5 + Math.random() * 3;
        sanyaShootCooldown[zId] -= dt;

        if (
          sanyaShootCooldown[zId] <= 0 &&
          dist > 5 &&
          dist < 40 &&
          !inShopZone
        ) {
          sanyaShootCooldown[zId] = 5 + Math.random() * 3;
          const sbGroup = new THREE.Group();
          sbGroup.position.set(z.position.x, z.position.y + 1.5, z.position.z);
          const sbMesh = new THREE.Mesh(_sanyaBodyGeo, _sanyaBodyMat);
          sbMesh.rotation.x = Math.PI / 2;
          sbGroup.add(sbMesh);
          const tip = new THREE.Mesh(_sanyaTipGeo, _sanyaTipMat);
          tip.rotation.x = Math.PI / 2;
          tip.position.z = 0.15;
          sbGroup.add(tip);
          _sanyaTarget.set(playerPos.x, playerPos.y + 1.5, playerPos.z);
          const sbDir = _sanyaTarget.clone().sub(sbGroup.position).normalize();
          sbDir.x += (Math.random() - 0.5) * 0.1;
          sbDir.z += (Math.random() - 0.5) * 0.1;
          sbGroup.lookAt(_sanyaTarget.copy(sbGroup.position).add(sbDir));
          sbGroup.userData = {
            vel: sbDir.multiplyScalar(18),
            life: 3.5,
            damage: data.damage,
          };
          scene.add(sbGroup);
          sanyaBullets.push(sbGroup);
        }

        _zLookTarget.set(playerPos.x, z.position.y, playerPos.z);
        z.lookAt(_zLookTarget);
        z.userData.parts.rArm.rotation.x = -1.5;

        if (dist > 18 && shouldChase) {
          z.position.addScaledVector(
            _zDirToPlayer,
            z.userData.speed * moveFactor * dt,
          );
          if (z.visible) {
            z.userData.parts.lLeg.rotation.x = Math.sin(time * 0.015) * 0.7;
            z.userData.parts.rLeg.rotation.x =
              Math.sin(time * 0.015 + Math.PI) * 0.7;
          }
        } else if (dist < 12) {
          z.position.addScaledVector(
            _zDirToPlayer,
            -z.userData.speed * moveFactor * dt,
          );
          if (z.visible) {
            z.userData.parts.lLeg.rotation.x = Math.sin(time * 0.015) * -0.7;
            z.userData.parts.rLeg.rotation.x =
              Math.sin(time * 0.015 + Math.PI) * -0.7;
          }
        } else if (z.visible) {
          z.userData.parts.lLeg.rotation.x = 0;
          z.userData.parts.rLeg.rotation.x = 0;
        }
      }

      if (!skipNormalMovement) {
        if (shouldChase) {
          z.userData.wanderTimer = 0;
          if (dist <= CONFIG.zombieAttackRange) {
            _zLookTarget.set(playerPos.x, z.position.y, playerPos.z);
            z.lookAt(_zLookTarget);
            if (z.userData.attackTimer <= 0) {
              if (!inShopZone) {
                const pushScale = farm.riding ? .45 : 1;
                hurtPlayer(z.userData.damage, true);
                triggerDamageFlash(0.5);
                if (z.userData.specialType === "fire") {
                  burnTimer = CONFIG.burnDuration;
                  burnDmgAccum = 0;
                }
                if (z.userData.specialType === "ice") {
                  slowTimer = CONFIG.slowDuration;
                }
                _knockDir.copy(_zDirToPlayer).multiplyScalar(data.attackPush * pushScale);
                _knockDir.y = 0;
                playerKnockback.copy(_knockDir);
                velocityY = pushScale * Math.min(14, 9 * Math.sqrt(data.attackPush / 20));
                canJump = false;
                z.userData.attackTimer = CONFIG.zombieAttackCooldown;
              }
            }
            if (z.userData.attackTimer > CONFIG.zombieAttackCooldown - 0.3) {
              z.userData.parts.rArm.rotation.x =
                -1.5 -
                Math.sin(
                  (CONFIG.zombieAttackCooldown - z.userData.attackTimer) * 20,
                );
            } else {
              z.userData.parts.rArm.rotation.x = -1.5;
            }
          } else {
            const chaseStep = z.userData.speed * moveFactor * dt;
            const nextZX = z.position.x + _zDirToPlayer.x * chaseStep;
            const nextZZ = z.position.z + _zDirToPlayer.z * chaseStep;
            const minZTreePad = 0.35 * z.scale.x;

            if (!hasNearbyTreeBlock(nextZX, nextZZ, minZTreePad)) {
              z.position.x = nextZX;
              z.position.z = nextZZ;
            } else {
              const side = data.id % 2 ? 1 : -1;
              for (const sign of [side, -side]) {
                const x = z.position.x + _zDirToPlayer.z * chaseStep * sign;
                const zz = z.position.z - _zDirToPlayer.x * chaseStep * sign;
                if (!hasNearbyTreeBlock(x, zz, minZTreePad)) {
                  z.position.x = x;
                  z.position.z = zz;
                  break;
                }
              }
            }

            _zLookTarget.set(playerPos.x, z.position.y, playerPos.z);
            z.lookAt(_zLookTarget);
            if (z.visible) {
              const t =
                time *
                  0.015 *
                  ((z.userData.speed * moveFactor) / CONFIG.zombieBaseSpeed) +
                z.userData.offset;
              z.userData.parts.lLeg.rotation.x = Math.sin(t);
              z.userData.parts.rLeg.rotation.x = Math.sin(t + Math.PI);
              z.userData.parts.rArm.rotation.x = -1.5;
            }
          }
        } else {
          z.userData.wanderTimer -= dt;
          if (z.userData.wanderTimer <= 0) {
            z.userData.wanderTimer = 3 + Math.random() * 4;
            const angle = Math.random() * Math.PI * 2;
            const wanderDist = 10 + Math.random() * 10;
            const wx = z.position.x + Math.cos(angle) * wanderDist;
            const wz = z.position.z + Math.sin(angle) * wanderDist;
            const dShopSq =
              (wx - CONFIG.shopPos.x) ** 2 + (wz - CONFIG.shopPos.z) ** 2;
            if (
              dShopSq > CONFIG.safeZoneRadius * CONFIG.safeZoneRadius &&
              Math.abs(wx) < CONFIG.playAreaHalf &&
              Math.abs(wz) < CONFIG.playAreaHalf
            ) {
              z.userData.wanderTarget.set(wx, 0, wz);
            } else {
              z.userData.wanderTarget.copy(z.position);
              z.userData.wanderTimer = 0.5;
            }
          }
          _zPushDir.subVectors(z.userData.wanderTarget, z.position);
          _zPushDir.y = 0;
          const distToWander = _zPushDir.length();
          if (distToWander > 0.5) {
            const flatLen = _zPushDir.length();
            if (flatLen > 0.0001) _zPushDir.divideScalar(flatLen);
            const wanderStep = data.wanderSpeed * moveFactor * dt;
            const wanderNextX = z.position.x + _zPushDir.x * wanderStep;
            const wanderNextZ = z.position.z + _zPushDir.z * wanderStep;
            const minZTreePad = 0.35 * z.scale.x;
            if (!hasNearbyTreeBlock(wanderNextX, wanderNextZ, minZTreePad)) {
              z.position.x = wanderNextX;
              z.position.z = wanderNextZ;
            }
            _zLookTarget.copy(z.userData.wanderTarget);
            _zLookTarget.y = z.position.y;
            z.lookAt(_zLookTarget);
            if (z.visible) {
              const t = time * 0.008 + z.userData.offset;
              z.userData.parts.lLeg.rotation.x = Math.sin(t) * 0.7;
              z.userData.parts.rLeg.rotation.x = Math.sin(t + Math.PI) * 0.7;
            }
          } else if (z.visible) {
            z.userData.wanderTimer = 0;
            z.userData.parts.lLeg.rotation.x = 0;
            z.userData.parts.rLeg.rotation.x = 0;
          } else {
            z.userData.wanderTimer = 0;
          }
          if (z.visible) z.userData.parts.rArm.rotation.x = -1.5;
        }
      }
    }

    z.position.x = THREE.MathUtils.clamp(
      z.position.x,
      -CONFIG.playAreaHalf,
      CONFIG.playAreaHalf,
    );
    z.position.z = THREE.MathUtils.clamp(
      z.position.z,
      -CONFIG.playAreaHalf,
      CONFIG.playAreaHalf,
    );

    const groundY = terrain.heightAt(z.position.x, z.position.z);
    z.position.y += data.velocityY * dt;
    if (grounded || z.position.y <= groundY) {
      z.position.y = groundY;
      data.velocityY = 0;
    }
  }
  let pan = 0;
  if (nearest) {
    _audioRight.set(1, 0, 0).applyQuaternion(activeCamera().quaternion);
    pan = _audioOffset.subVectors(nearest.position, playerPos).dot(_audioRight) / Math.max(3, nearestDistance);
  }
  audio.updateGrowl(dt, nearestDistance, pan);
  drawFarm(dt);
  effects.update(dt, gameTimeSeconds, zombies);
  audio.loop("weapon9", flameActive ? 1 : 0);
  audio.loop("burn", burning);
  audio.loop("corrosion", corrosion);
  if (progress.pending && hp > 0) showUpgrades();
  renderer.render(scene, activeCamera());
}
