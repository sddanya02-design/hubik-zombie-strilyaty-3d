import * as THREE from "three";
import { PointerLockControls } from "three/addons/controls/PointerLockControls.js";
import { CONFIG, weapons, tpsOffsets, WEAPON_COUNT } from "./config.js";
import * as Utils from "./utils.js";

let scene, camera, renderer, controls, loader;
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
let thornyBushes = [];
let barrier;
let shopObject;

let score = 0;
let money = 0;
let hp = 100;

let lastActionTime = 0;
let regenAccumulator = 0;

let gameStartTime = 0;
let gameTimeSeconds = 0;

let isThirdPerson = false;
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
let thornyGrid = [];

let hotbarRenderer = null;
let hotbarScene = null;
let hotbarCamera = null;
let hotbarCanvases = {};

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
const _zBox = new THREE.Box3();
const _bRay = new THREE.Ray();
const _bTravel = new THREE.Vector3();
const _bDir = new THREE.Vector3();
const _bHit = new THREE.Vector3();
const _knockDir = new THREE.Vector3();
const _fallbackDir = new THREE.Vector3(0, 0, -1);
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
const _armFwd = new THREE.Vector3();
const _armEuler = new THREE.Euler(0, 0, 0, "YXZ");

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

function isPointInThornyBush(x, y, z) {
  const list = getCellItems(thornyGrid, x, z);
  for (let i = 0; i < list.length; i++) {
    const b = list[i];
    if (y >= b.height) continue;
    const dx = x - b.x;
    const dz = z - b.z;
    if (dx * dx + dz * dz < b.radius * b.radius) return true;
  }
  return false;
}

function ensureZombieHpSprite(z) {
  if (!z.userData.hpSprite) {
    const spr = Utils.createHealthSprite(z.userData.hp);
    spr.position.y += ((z.scale.y || 1) - 1) * 2;
    z.add(spr);
    z.userData.hpSprite = spr;
  }
  Utils.updateHealthSprite(z.userData.hpSprite, z.userData.hp, z.userData.maxHp);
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
  while (hotbarScene.children.length > 2)
    hotbarScene.remove(hotbarScene.children[2]);

  const mesh = Utils.createWeaponMesh(weaponId);
  const box = new THREE.Box3().setFromObject(mesh);
  const center = box.getCenter(new THREE.Vector3());
  const size = box.getSize(new THREE.Vector3());
  const maxDim = Math.max(size.x, size.y, size.z);
  mesh.position.sub(center);
  mesh.scale.multiplyScalar(1.0 / maxDim);
  mesh.rotation.set(0.3, -0.6, 0);
  hotbarScene.add(mesh);

  hotbarRenderer.render(hotbarScene, hotbarCamera);
  return hotbarRenderer.domElement.toDataURL();
}

function buildHotbar() {
  const hotbar = document.getElementById("hotbar");
  hotbar.innerHTML = "";
  for (let i = 1; i <= WEAPON_COUNT; i++) {
    const cell = document.createElement("div");
    cell.className = "hotbar-cell";
    cell.id = `hotbar-cell-${i}`;

    const num = document.createElement("span");
    num.className = "hotbar-num";
    num.textContent = i;
    cell.appendChild(num);

    const icon = document.createElement("div");
    icon.className = "hotbar-icon";
    icon.id = `hotbar-icon-${i}`;
    cell.appendChild(icon);

    const name = document.createElement("span");
    name.className = "hotbar-name";
    name.textContent = weapons[i].name;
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
    if (ownedWeapons.includes(i)) {
      const dataUrl = renderWeaponPreview(i);
      if (dataUrl) {
        iconEl.style.backgroundImage = `url(${dataUrl})`;
        iconEl.style.backgroundSize = "contain";
        iconEl.style.backgroundRepeat = "no-repeat";
        iconEl.style.backgroundPosition = "center";
      }
      iconEl.style.opacity = "1";
    } else {
      iconEl.style.backgroundImage = "none";
      iconEl.style.opacity = "0.3";
    }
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
    fps: document.getElementById("fps-counter"),
    reloadWrap: document.getElementById("reload-wrap"),
    reloadBar: document.getElementById("reload-bar"),
    burnOverlay: document.getElementById("burn-overlay"),
    slowOverlay: document.getElementById("slow-overlay"),
    damageOverlay: document.getElementById("damage-overlay"),
  };

  controls = new PointerLockControls(camera, document.body);
  const startScreen = document.getElementById("start-screen");
  const gameOverScreen = document.getElementById("game-over");
  const restartBtn = document.getElementById("restart-btn");
  const shopMenu = document.getElementById("shop-menu");
  const closeShopBtn = document.getElementById("close-shop-btn");

  startScreen.addEventListener("click", () => {
    if (!isGameOver) controls.lock();
  });
  restartBtn.addEventListener("click", () => {
    resetGame();
    gameOverScreen.style.display = "none";
    controls.lock();
  });
  closeShopBtn.addEventListener("click", () => {
    closeShop();
  });

  controls.addEventListener("lock", () => {
    startScreen.style.display = "none";
    gameOverScreen.style.display = "none";
    shopMenu.style.display = "none";
    isShopOpen = false;
  });
  controls.addEventListener("unlock", () => {
    if (isSniperAiming) return;
    if (inShopZone && !isGameOver) {
      isShopOpen = true;
      shopMenu.style.display = "flex";
    } else if (hp > 0 && !isGameOver) {
      startScreen.style.display = "flex";
      startScreen.querySelector("h1").innerText = "PAUSED";
    }
  });

  document.addEventListener("keydown", (e) => {
    if (isGameOver) return;

    if (isShopOpen && e.code === "Escape") {
      closeShop();
      return;
    }

    if (isSniperAiming) {
      if (e.code === "KeyF") {
        toggleSniperScope();
      }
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
        if (canJump) {
          velocityY = CONFIG.jumpForce;
          canJump = false;
        }
        break;
      case "Digit1":
        if (ownedWeapons.includes(1)) switchWeapon(1);
        break;
      case "Digit2":
        if (ownedWeapons.includes(2)) switchWeapon(2);
        break;
      case "Digit3":
        if (ownedWeapons.includes(3)) switchWeapon(3);
        break;
      case "Digit4":
        if (ownedWeapons.includes(4)) switchWeapon(4);
        break;
      case "Digit5":
        if (ownedWeapons.includes(5)) switchWeapon(5);
        break;
      case "Digit6":
        if (ownedWeapons.includes(6)) switchWeapon(6);
        break;
      case "KeyC":
        toggleCamera();
        break;
      case "KeyF":
        if (weaponIdx === 5 && !isThirdPerson) toggleSniperScope();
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

  document.addEventListener("mousedown", () => (isShooting = true));
  document.addEventListener("mouseup", () => (isShooting = false));

  document.addEventListener("wheel", (e) => {
    if (isGameOver || !controls.isLocked || isSniperAiming) return;
    const dir = e.deltaY > 0 ? 1 : -1;
    let newIdx = weaponIdx + dir;
    if (newIdx < 1) newIdx = WEAPON_COUNT;
    if (newIdx > WEAPON_COUNT) newIdx = 1;
    for (let tries = 0; tries < WEAPON_COUNT; tries++) {
      if (ownedWeapons.includes(newIdx)) {
        switchWeapon(newIdx);
        break;
      }
      newIdx += dir;
      if (newIdx < 1) newIdx = WEAPON_COUNT;
      if (newIdx > WEAPON_COUNT) newIdx = 1;
    }
  });

  loader = new THREE.TextureLoader();
  const grassTex = loader.load(
    "https://threejs.org/examples/textures/terrain/grasslight-big.jpg",
  );
  grassTex.wrapS = grassTex.wrapT = THREE.RepeatWrapping;
  grassTex.repeat.set(40, 40);
  grassTex.colorSpace = THREE.SRGBColorSpace;
  const floor = new THREE.Mesh(
    new THREE.PlaneGeometry(300, 300),
    new THREE.MeshLambertMaterial({ map: grassTex }),
  );
  floor.rotation.x = -Math.PI / 2;
  grassTex.repeat.set(60, 60);
  floor.updateMatrix();
  floor.matrixAutoUpdate = false;
  scene.add(floor);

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
  thornyBushes = bushColliders.filter((b) => b.isThorny);
  treeGrid = buildSpatialGrid(treeColliders, (t) => t.radius + 1.0);
  thornyGrid = buildSpatialGrid(thornyBushes, (b) => b.radius + 0.5);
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

    fpsGroup.add(weaponMesh);
    fpsGroup.add(Utils.createFPSHands());
    camera.add(fpsGroup);
    fpsGroup.visible = false;
    fpsWeapons[i] = fpsGroup;

    const tpsMesh = Utils.createWeaponMesh(i);
    const offset = tpsOffsets[i];
    tpsMesh.position.copy(offset.pos);
    tpsMesh.rotation.copy(offset.rot);
    playerParts.rArm.add(tpsMesh);
    tpsMesh.visible = false;
    tpsWeapons[i] = tpsMesh;
  }

  scene.add(camera);
  switchWeapon(1);
  toggleCamera();

  playerPos.set(0, 0, 0);
  playerContainer.position.copy(playerPos);

  window.addEventListener("resize", () => {
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(window.innerWidth, window.innerHeight);
  });

  initAmmo();

  buildShopUI();
  initHotbarRenderer();
  buildHotbar();

  gameStartTime = performance.now();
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
    if (currentFpsMesh && !isThirdPerson) currentFpsMesh.visible = true;
  }
}

function buildShopUI() {
  const container = document.getElementById("shop-items");
  container.innerHTML = "";

  for (let i = 2; i <= WEAPON_COUNT; i++) {
    const w = weapons[i];
    const div = document.createElement("div");
    div.className = "shop-item";
    div.innerHTML = `
      <span class="shop-item-name">${w.name}</span>
      <button class="shop-btn" id="btn-buy-${i}">$${w.price}</button>
      <button class="shop-btn ammo-btn" id="btn-ammo-${i}" title="Купити обойму (${w.magSize} набоїв)">
        🔋 $${w.ammoPrice}
      </button>
    `;
    container.appendChild(div);
    document
      .getElementById(`btn-buy-${i}`)
      .addEventListener("click", () => buyWeapon(i));
    document
      .getElementById(`btn-ammo-${i}`)
      .addEventListener("click", () => buyAmmo(i));
  }
}

function updateShopButtons() {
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
    ammoMag[id] = weapons[id].magSize;
    ammoReserve[id] = 0;
    updateUI();
    updateShopButtons();
    refreshHotbarIcons();
    switchWeapon(id);
  }
}

function buyAmmo(id) {
  const w = weapons[id];
  if (ownedWeapons.includes(id) && money >= w.ammoPrice) {
    money -= w.ammoPrice;
    let multiplier = 1;
    if (id === 2) multiplier = 7;
    else if (id === 3) multiplier = 5;
    else if (id === 4) multiplier = 4;
    else if (id === 5) multiplier = 3;
    else if (id === 6) multiplier = 5;

    ammoReserve[id] += w.magSize * multiplier;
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
  hp = 100;
  score = 0;
  money = 0;
  ownedWeapons = [1];
  weaponIdx = 1;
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

  zombies.forEach((z) => scene.remove(z));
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

  treeColliders.forEach((tree) => {
    if (!tree.alive) {
      tree.alive = true;
      tree.hp = tree.maxHp;
      tree.respawnTimer = 0;
      Utils.showTree(tree);
    } else {
      tree.hp = tree.maxHp;
    }
  });

  gameStartTime = performance.now();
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
  if (!ownedWeapons.includes(idx)) return;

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

  weaponIdx = idx;
  updateUI();
  updateAmmoDisplay();

  if (currentFpsMesh) currentFpsMesh.visible = false;
  currentFpsMesh = fpsWeapons[idx];
  if (!isThirdPerson) currentFpsMesh.visible = true;

  if (currentTpsMesh) currentTpsMesh.visible = false;
  currentTpsMesh = tpsWeapons[idx];
  if (isThirdPerson) currentTpsMesh.visible = true;

  updateHotbarActive();
}

function toggleCamera() {
  isThirdPerson = !isThirdPerson;
  playerModel.visible = isThirdPerson;

  if (currentFpsMesh) currentFpsMesh.visible = !isThirdPerson;
  if (currentTpsMesh) currentTpsMesh.visible = isThirdPerson;

  document.getElementById("aim").style.display =
    isThirdPerson || isSniperAiming ? "none" : "block";

  if (isThirdPerson && isSniperAiming) {
    isSniperAiming = false;
    camera.fov = normalFOV;
    camera.updateProjectionMatrix();
    document.getElementById("sniper-scope").style.display = "none";
    document.getElementById("hotbar").style.display = "flex";
  }

  document.getElementById("aim").style.opacity = isThirdPerson ? "0.2" : "1";
}

function spawnCoin() {
  if (coins.length >= 25 || Math.random() > CONFIG.coinSpawnChance) return;
  if (inShopZone) return;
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
  coin.position.set(x, 1, z);
  scene.add(coin);
  coins.push(coin);
}

function getDifficultyMultiplier() {
  const minutes = gameTimeSeconds / 60;
  const t = Math.min(1.0, minutes / CONFIG.difficultyRampMinutes);
  return CONFIG.difficultyMin + (1.0 - CONFIG.difficultyMin) * t;
}

function spawnZombie() {
  if (zombies.length > 30 || Math.random() > CONFIG.zombieSpawnChance) return;

  const diff = getDifficultyMultiplier();

  const rnd = Math.random();
  const stoneChance = 0.05 + 0.03 * diff;
  const fireChance = 0.06 + 0.04 * diff;
  const iceChance = 0.05 + 0.03 * diff;
  const sanyaChance = 0.05;

  let specialType = null;
  if (rnd < sanyaChance) specialType = "sanya";
  else if (rnd < sanyaChance + stoneChance) specialType = "stone";
  else if (rnd < sanyaChance + stoneChance + fireChance) specialType = "fire";
  else if (rnd < sanyaChance + stoneChance + fireChance + iceChance)
    specialType = "ice";

  let isTank = false;
  if (specialType === null) {
    isTank = Math.random() < 0.15 * diff;
  } else if (specialType !== "sanya") {
    isTank = Math.random() < 0.1 * diff;
  }
  const isFast = specialType === null && Math.random() < 0.2 * diff;
  const isStrong = specialType === null && Math.random() < 0.2 * diff;

  let zHp = 50 + 50 * diff;
  let zSpeed = CONFIG.zombieBaseSpeed * (0.6 + 0.4 * diff);
  let zScale = 1.0;
  let zDamage = 4 + 4 * diff;
  let zReward = CONFIG.zombieBaseReward;
  let zColor = 0x558855;
  let zResist = 1.0;
  let zScoreBonus = 1;
  let bazookaMultiplier = 1.0;
  let bulletMultiplier = 1.0;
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

  if (specialType === "stone") {
    zHp *= 3.0;
    zSpeed *= 0.4;
    zDamage *= 1.3;
    zReward += 40;
    zScoreBonus += 20;
    bazookaMultiplier = 3.0;
    bulletMultiplier = 0.5;
    if (isTank) {
      zScale = 1.6;
      zResist = 4.0;
    }
    zData = Utils.createStoneZombieModel();
  } else if (specialType === "fire") {
    zHp *= 0.65;
    zSpeed *= 1.55;
    zReward += 30;
    zScoreBonus += 15;
    if (isTank) {
      zScale = 1.4;
      zHp *= 2.0;
      zResist = 2.0;
    }
    zData = Utils.createFireZombieModel();
  } else if (specialType === "ice") {
    zHp *= 1.25;
    zSpeed *= 0.65;
    zReward += 30;
    zScoreBonus += 15;
    if (isTank) {
      zScale = 1.4;
      zHp *= 2.0;
      zResist = 2.5;
    }
    zData = Utils.createIceZombieModel();
  } else if (specialType === "sanya") {
    zHp = 80 + 20 * diff;
    zSpeed = CONFIG.zombieBaseSpeed * 0.9;
    zDamage = 2;
    zReward = 60;
    zScoreBonus = 30;
    zData = Utils.createSanyaZombieModel();
  } else {
    zData = Utils.createZombieModel(zColor);
  }

  zHp *= 0.9 + Math.random() * 0.2;
  zSpeed *= 0.9 + Math.random() * 0.2;
  const mesh = zData.mesh;

  mesh.scale.set(zScale, zScale, zScale);

  let x, z;
  let valid = false;
  for (let i = 0; i < 15; i++) {
    const angle = Math.random() * Math.PI * 2;
    const dist = CONFIG.zombieMinSpawnDist + Math.random() * 30;
    const tryX = playerPos.x + Math.cos(angle) * dist;
    const tryZ = playerPos.z + Math.sin(angle) * dist;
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
    x = clampedX;
    z = clampedZ;
    valid = true;
    break;
  }
  if (!valid) return;

  mesh.position.set(x, 0, z);

  mesh.userData = {
    hp: zHp,
    maxHp: zHp,
    speed: zSpeed,
    damage: zDamage,
    reward: Math.round(zReward * diff * CONFIG.zombieRewardMultiplier),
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
    bazookaMultiplier: bazookaMultiplier,
    bulletMultiplier: bulletMultiplier,
    id: nextZombieId++,
    specialType: specialType,
    detailMeshes: zData.detailMeshes,
    hitFlashTimer: 0,
  };
  scene.add(mesh);
  zombies.push(mesh);
}

function killZombie(index) {
  const z = zombies[index];
  if (!z) return;
  scene.remove(z);
  zombies.splice(index, 1);
  score += z.userData.scoreBonus || 1;
  money += z.userData.reward;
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

function createExplosion(pos, radius) {
  const ex = Utils.createExplosionEffect();
  ex.position.copy(pos);
  ex.userData.life = 0.55;
  ex.userData.maxLife = 0.55;
  ex.userData.maxScale = radius * 0.85;
  scene.add(ex);
  explosions.push(ex);

  for (let i = zombies.length - 1; i >= 0; i--) {
    const z = zombies[i];
    const dist = z.position.distanceTo(pos);
    if (dist < radius) {
      const dmg =
        weapons[6].damage *
        (1 - dist / radius) *
        (z.userData.bazookaMultiplier || 1.0);
      z.userData.hp -= dmg;
      if (z.userData.hp > 0) {
        ensureZombieHpSprite(z);
        flashZombieHit(z);
      }
      z.userData.isProvoked = true;
      const push = new THREE.Vector3()
        .subVectors(z.position, pos)
        .normalize()
        .multiplyScalar(15 / z.userData.knockbackResist);
      z.userData.velocity.add(push);
      z.userData.velocityY = Math.min(
        z.userData.velocityY + 10 / z.userData.knockbackResist,
        CONFIG.zombieMaxAirVelocityY,
      );
      if (z.userData.hp <= 0) {
        killZombie(i);
      }
    }
  }
}

function initAmmo() {
  for (let i = 1; i <= WEAPON_COUNT; i++) {
    const w = weapons[i];
    ammoMag[i] = w.magSize === Infinity ? Infinity : w.magSize;
    ammoReserve[i] = 0;
  }
}

function startReload() {
  const w = weapons[weaponIdx];
  if (w.magSize === Infinity) return;
  if (weaponIdx !== 1 && ammoReserve[weaponIdx] <= 0) return;
  if (ammoMag[weaponIdx] >= w.magSize) return;
  isReloading = true;
  reloadTimer = 0;
  reloadDuration = w.reloadTime;
  document.getElementById("reload-wrap").style.display = "flex";
  document.getElementById("reload-bar").style.width = "0%";
  document
    .getElementById(`hotbar-cell-${weaponIdx}`)
    ?.classList.add("reloading");
}

function finishReload() {
  const w = weapons[weaponIdx];
  const needed = w.magSize - ammoMag[weaponIdx];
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
  const mag = ammoMag[weaponIdx] ?? 0;
  if (weaponIdx === 1) {
    el.textContent = `${mag} / ∞`;
    el.classList.toggle("low", mag === 0);
    return;
  }
  const res = ammoReserve[weaponIdx] ?? 0;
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
      const mag = ammoMag[i] ?? 0;
      const res = ammoReserve[i] ?? 0;
      el.textContent = `${mag}|${res}`;
      el.classList.toggle("empty", mag === 0);
    }
  }
}

function shoot() {
  if (inShopZone) return;
  if (isReloading) return;
  const w = weapons[weaponIdx];
  if (w.magSize !== Infinity) {
    if (ammoMag[weaponIdx] <= 0) {
      if (weaponIdx === 1 || ammoReserve[weaponIdx] > 0) startReload();
      return;
    }
  }

  lastActionTime = performance.now();
  const now = performance.now();
  if (now - lastShot < w.delay) return;
  lastShot = now;

  if (w.magSize !== Infinity) {
    ammoMag[weaponIdx] -= Math.min(w.count, ammoMag[weaponIdx]);
    updateAmmoDisplay();
    updateHotbarAmmo();
    if (ammoMag[weaponIdx] <= 0) {
      if (weaponIdx === 1 || ammoReserve[weaponIdx] > 0) {
        setTimeout(() => startReload(), 200);
      }
    }
  }

  if (currentFpsMesh && !isThirdPerson) {
    currentFpsMesh.children[0].position.z += 0.15;
    currentFpsMesh.children[0].rotation.x += 0.1;
  }

  const startPos = new THREE.Vector3();
  let activeWeaponGroup = isThirdPerson
    ? currentTpsMesh
    : currentFpsMesh.children[0];
  const muzzle = activeWeaponGroup.getObjectByName("muzzle");
  if (muzzle) {
    muzzle.getWorldPosition(startPos);
  } else {
    startPos.copy(isThirdPerson ? playerPos : camera.position);
  }

  let finalDir;
  if (isSniperAiming) {
    finalDir = new THREE.Vector3();
    camera.getWorldDirection(finalDir);
  } else if (isThirdPerson) {
    const rayDir = new THREE.Vector3();
    camera.getWorldDirection(rayDir);
    const targetPoint = camera.position.clone().add(rayDir.multiplyScalar(50));
    finalDir = new THREE.Vector3()
      .subVectors(targetPoint, startPos)
      .normalize();
  } else {
    finalDir = new THREE.Vector3();
    camera.getWorldDirection(finalDir);
  }

  for (let i = 0; i < w.count; i++) {
    const dir = finalDir.clone();
    if (w.spread > 0 && !isSniperAiming) {
      dir.x += (Math.random() - 0.5) * w.spread;
      dir.y += (Math.random() - 0.5) * w.spread;
      dir.z += (Math.random() - 0.5) * w.spread;
      dir.normalize();
    }
    const vel = dir.multiplyScalar(w.speed);
    const bullet = Utils.createProjectileMesh(weaponIdx);
    bullet.position.copy(startPos);
    bullet.lookAt(_bHit.copy(startPos).add(vel));
    bullet.userData = {
      vel: vel,
      life: 3.0,
      damage: w.damage,
      type: w.type,
      aoe: w.aoe || 0,
      prevPos: startPos.clone(),
    };
    scene.add(bullet);
    bullets.push(bullet);
  }
}

function updateUI() {
  if (uiEls.weapon) {
    uiEls.weapon.innerText = weapons[weaponIdx].name;
    uiEls.weapon.style.color =
      "#" + weapons[weaponIdx].color.toString(16).padStart(6, "0");
  }
  if (uiEls.hp) uiEls.hp.innerText = Math.ceil(hp);
  if (uiEls.score) uiEls.score.innerText = score;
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

  if (!controls.isLocked && !inShopZone) {
    renderer.render(scene, camera);
    return;
  }

  gameTimeSeconds = (time - gameStartTime) / 1000;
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

  if (!inShopZone && hp < 100 && time - lastActionTime > 2000) {
    regenAccumulator += dt;
    if (regenAccumulator >= 1.0) {
      hp = Math.min(100, hp + 1);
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
      hp -= CONFIG.burnDPS;
      burnDmgAccum -= 1.0;
      updateUI();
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

  const playerInThornyBush = isPointInThornyBush(
    playerPos.x,
    playerPos.y,
    playerPos.z,
  );

  if (playerBushDmgCooldown > 0) playerBushDmgCooldown -= dt;
  if (playerInThornyBush && !inShopZone && playerBushDmgCooldown <= 0) {
    hp -= CONFIG.thornyBushDPS;
    playerBushDmgCooldown = 1.0;
    lastActionTime = time;
    updateUI();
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
  effectiveSpeed = CONFIG.speed * speedMult;

  for (let i = sanyaBullets.length - 1; i >= 0; i--) {
    const sb = sanyaBullets[i];
    sb.position.addScaledVector(sb.userData.vel, dt);
    sb.userData.life -= dt;
    if (
      sb.userData.life <= 0 ||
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
    if (sdx * sdx + sdy * sdy + sdz * sdz < 2.25) {
      hp -= sb.userData.damage;
      lastActionTime = time;
      updateUI();
      triggerDamageFlash(0.5);
      scene.remove(sb);
      sanyaBullets.splice(i, 1);
    }
  }

  for (const tree of treeColliders) {
    if (!tree.alive) {
      tree.respawnTimer -= dt;
      if (tree.respawnTimer <= 0) {
        tree.alive = true;
        tree.hp = tree.maxHp;
        Utils.showTree(tree);
        worldVisibilityDirty = true;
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

  renderer.render(scene, camera);

  if (hp <= 0) {
    if (!isGameOver) {
      isGameOver = true;
      controls.unlock();
      document.getElementById("final-score").innerText = score;
      document.getElementById("game-over").style.display = "flex";
    }
    return;
  }

  const distToShop = Math.hypot(
    playerPos.x - CONFIG.shopPos.x,
    playerPos.z - CONFIG.shopPos.z,
  );
  if (distToShop < CONFIG.shopRadius) {
    if (!inShopZone) {
      inShopZone = true;
      controls.unlock();
      updateShopButtons();
    }
  } else {
    if (inShopZone) {
      inShopZone = false;
      closeShop();
    }
  }

  const canMove = controls.isLocked || inShopZone;
  if (isShooting && !inShopZone && controls.isLocked) shoot();

  velocityY -= CONFIG.gravity * dt;
  playerKnockback.x *= 0.9;
  playerKnockback.z *= 0.9;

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
    let collision = hasNearbyTreeBlock(_nextPos.x, _nextPos.z, 0.3);
    if (!collision) {
      const sdx = Math.abs(_nextPos.x - CONFIG.shopPos.x);
      const sdz = Math.abs(_nextPos.z - CONFIG.shopPos.z);
      if (sdx < 3.75 + 0.4 && sdz < 3.25 + 0.4) collision = true;
    }
    if (!collision) playerPos.add(_moveVec);
  }

  playerPos.y += velocityY * dt;
  if (playerPos.y < 0) {
    playerPos.y = 0;
    velocityY = 0;
    canJump = true;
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
  playerContainer.position.copy(playerPos);

  if (isThirdPerson) {
    _camEuler.setFromQuaternion(camera.quaternion);
    playerContainer.rotation.y = _camEuler.y;
    _camDirNorm.set(0, 0, 1).applyQuaternion(camera.quaternion);
    _playerHead.set(playerPos.x, playerPos.y + CONFIG.camHeight3rd, playerPos.z);

    let camDist = CONFIG.camDist3rd;
    _camRay.set(_playerHead, _camDirNorm);
    if (_camRay.intersectBox(_shopAABB, _camHitPoint)) {
      const hitDist = _playerHead.distanceTo(_camHitPoint);
      if (hitDist < camDist) camDist = Math.max(0.4, hitDist - 0.25);
    }
    camera.position.copy(_playerHead).addScaledVector(_camDirNorm, camDist);

    const isMoving = _moveVec.lengthSq() > 0.0001;
    if (isMoving) {
      const t = time * 0.015;
      playerParts.lLeg.rotation.x = Math.sin(t);
      playerParts.rLeg.rotation.x = Math.sin(t + Math.PI);
    } else {
      playerParts.lLeg.rotation.x = 0;
      playerParts.rLeg.rotation.x = 0;
    }

    const pose = weapons[weaponIdx].pose;
    _armFwd.set(0, 0, -1).applyQuaternion(playerContainer.quaternion).normalize();
    const flatLen = Math.hypot(_armFwd.x, _armFwd.z);
    const aimAngle = Math.max(
      -1.2,
      Math.min(1.2, Math.atan2(_armFwd.y, flatLen > 0.0001 ? 1 : 0)),
    );
    _armEuler.set(pose.rRot.x - aimAngle, pose.rRot.y, pose.rRot.z, "YXZ");
    playerParts.rArm.rotation.copy(_armEuler);
    _armEuler.set(pose.lRot.x - aimAngle, pose.lRot.y, pose.lRot.z, "YXZ");
    playerParts.lArm.rotation.copy(_armEuler);
  } else {
    camera.position.set(playerPos.x, playerPos.y + CONFIG.camHeight, playerPos.z);
    playerContainer.rotation.y = camera.rotation.y;
  }

  if (currentFpsMesh && !isThirdPerson) {
    const wM = currentFpsMesh.children[0];
    if (weaponIdx === 1) _fpsTargetVec.set(0.2, -0.2, -0.4);
    else if (weaponIdx === 2) _fpsTargetVec.set(0.22, -0.25, -0.4);
    else if (weaponIdx === 3) _fpsTargetVec.set(0.25, -0.3, -0.5);
    else if (weaponIdx === 4) _fpsTargetVec.set(0.25, -0.25, -0.5);
    else if (weaponIdx === 5) {
      if (isSniperAiming) _fpsTargetVec.set(0, -0.18, -0.45);
      else _fpsTargetVec.set(0.18, -0.22, -0.45);
    } else _fpsTargetVec.set(0.25, -0.15, -0.2);

    wM.position.z = THREE.MathUtils.lerp(wM.position.z, _fpsTargetVec.z, 0.12);
    wM.rotation.x = THREE.MathUtils.lerp(wM.rotation.x, 0, 0.12);
    const sway = isSniperAiming ? 0 : Math.sin(time * 0.005) * 0.002;
    wM.position.x = THREE.MathUtils.lerp(wM.position.x, _fpsTargetVec.x, 0.1);
    wM.position.y = THREE.MathUtils.lerp(wM.position.y, _fpsTargetVec.y + sway, 0.1);
  }

  for (let i = bullets.length - 1; i >= 0; i--) {
    const b = bullets[i];
    b.userData.prevPos.copy(b.position);
    b.position.addScaledVector(b.userData.vel, dt);
    b.userData.life -= dt;

    if (
      Math.abs(b.position.x) > CONFIG.playAreaHalf + 10 ||
      Math.abs(b.position.z) > CONFIG.playAreaHalf + 10
    ) {
      scene.remove(b);
      bullets.splice(i, 1);
      continue;
    }
    if (b.userData.type === "explosive" && b.position.y < 0) {
      createExplosion(b.position, b.userData.aoe);
      scene.remove(b);
      bullets.splice(i, 1);
      continue;
    }

    let hitTree = false;
    if (b.position.y < 2.5) {
      const nearbyTrees = getCellItems(treeGrid, b.position.x, b.position.z);
      for (let ti = 0; ti < nearbyTrees.length; ti++) {
        const tree = nearbyTrees[ti];
        if (!tree.alive) continue;
        const dx = b.position.x - tree.x;
        const dz = b.position.z - tree.z;
        const hitR = tree.radius + 0.2;
        if (dx * dx + dz * dz < hitR * hitR) {
          if (b.userData.type === "explosive") {
            createExplosion(b.position.clone(), b.userData.aoe);
            tree.hp -= b.userData.damage * 0.5;
          } else {
            tree.hp -= b.userData.damage;
          }
          if (tree.hp <= 0) {
            tree.alive = false;
            tree.respawnTimer = CONFIG.treeRespawnTime + Math.random() * 20;
            Utils.hideTree(tree);
          }
          scene.remove(b);
          bullets.splice(i, 1);
          hitTree = true;
          break;
        }
      }
    }
    if (hitTree) continue;

    if (b.userData.life <= 0) {
      scene.remove(b);
      bullets.splice(i, 1);
    }
  }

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

  spawnZombie();
  spawnCoin();

  for (let i = coins.length - 1; i >= 0; i--) {
    const c = coins[i];
    const cdx = c.position.x - playerPos.x;
    const cdy = c.position.y - playerPos.y;
    const cdz = c.position.z - playerPos.z;
    const distSq = cdx * cdx + cdy * cdy + cdz * cdz;
    if (distSq < 2.25) {
      money += CONFIG.coinValue;
      updateUI();
      scene.remove(c);
      coins.splice(i, 1);
    } else {
      c.visible = distSq < 16900;
      if (c.visible) c.rotation.y += dt * 2;
    }
  }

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

    if (z.userData.bushDmgCooldown > 0) z.userData.bushDmgCooldown -= dt;
    const zInThornyBush = isPointInThornyBush(z.position.x, z.position.y, z.position.z);
    if (zInThornyBush && z.userData.bushDmgCooldown <= 0) {
      z.userData.hp -= CONFIG.thornyBushDPS;
      z.userData.bushDmgCooldown = 1.0;
      if (z.userData.hp <= 0) {
        killZombie(i);
        continue;
      }
      ensureZombieHpSprite(z);
    }
    const zBushSlow = zInThornyBush ? CONFIG.thornyBushSlowFactor : 1.0;

    z.userData.velocityY -= CONFIG.gravity * dt;
    z.userData.velocity.multiplyScalar(0.9);

    z.position.addScaledVector(z.userData.velocity, dt);
    z.position.y += z.userData.velocityY * dt;

    if (z.position.y < 0) {
      z.position.y = 0;
      z.userData.velocityY = 0;
    }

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
    if (z.userData.hpSprite) z.userData.hpSprite.visible = dist < 20;

    const shopDx = z.position.x - CONFIG.shopPos.x;
    const shopDz = z.position.z - CONFIG.shopPos.z;
    const atShopBorder =
      shopDx * shopDx + shopDz * shopDz < (CONFIG.shopRadius + 1.5) ** 2;

    if (atShopBorder) {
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
      let shouldChase = false;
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
            damage: 8,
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
            z.userData.speed * zBushSlow * dt,
          );
          if (z.visible) {
            z.userData.parts.lLeg.rotation.x = Math.sin(time * 0.015) * 0.7;
            z.userData.parts.rLeg.rotation.x =
              Math.sin(time * 0.015 + Math.PI) * 0.7;
          }
        } else if (dist < 12) {
          z.position.addScaledVector(
            _zDirToPlayer,
            -z.userData.speed * zBushSlow * dt,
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
                hp -= z.userData.damage;
                lastActionTime = time;
                updateUI();
                triggerDamageFlash(0.5);
                if (z.userData.specialType === "fire") {
                  burnTimer = CONFIG.burnDuration;
                  burnDmgAccum = 0;
                }
                if (z.userData.specialType === "ice") {
                  slowTimer = CONFIG.slowDuration;
                }
                _knockDir.copy(_zDirToPlayer).multiplyScalar(20);
                _knockDir.y = 0;
                playerKnockback.copy(_knockDir);
                velocityY = 9;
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
            const chaseStep = z.userData.speed * zBushSlow * dt;
            const nextZX = z.position.x + _zDirToPlayer.x * chaseStep;
            const nextZZ = z.position.z + _zDirToPlayer.z * chaseStep;
            const minZTreePad = 0.35 * z.scale.x;

            if (!hasNearbyTreeBlock(nextZX, nextZZ, minZTreePad)) {
              z.position.x = nextZX;
              z.position.z = nextZZ;
            } else {
              const testX = z.position.x + _zDirToPlayer.x * chaseStep;
              if (!hasNearbyTreeBlock(testX, z.position.z, minZTreePad)) {
                z.position.x = testX;
              }
              const testZ = z.position.z + _zDirToPlayer.z * chaseStep;
              if (!hasNearbyTreeBlock(z.position.x, testZ, minZTreePad)) {
                z.position.z = testZ;
              }
            }

            _zLookTarget.set(playerPos.x, z.position.y, playerPos.z);
            z.lookAt(_zLookTarget);
            if (z.visible) {
              const t =
                time *
                  0.015 *
                  ((z.userData.speed * zBushSlow) / CONFIG.zombieBaseSpeed) +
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
          const distToWander = _zPushDir.length();
          _zPushDir.y = 0;
          if (distToWander > 0.5) {
            const flatLen = _zPushDir.length();
            if (flatLen > 0.0001) _zPushDir.divideScalar(flatLen);
            const wanderStep = CONFIG.zombieWanderSpeed * zBushSlow * dt;
            const wanderNextX = z.position.x + _zPushDir.x * wanderStep;
            const wanderNextZ = z.position.z + _zPushDir.z * wanderStep;
            const minZTreePad = 0.35 * z.scale.x;
            if (!hasNearbyTreeBlock(wanderNextX, wanderNextZ, minZTreePad)) {
              z.position.x = wanderNextX;
              z.position.z = wanderNextZ;
            }
            z.lookAt(z.userData.wanderTarget);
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

    if (bullets.length > 0) {
      const halfW = 0.55 * z.scale.x;
      const topY = 2.15 * z.scale.y;
      _zBox.min.set(z.position.x - halfW, z.position.y, z.position.z - halfW);
      _zBox.max.set(z.position.x + halfW, z.position.y + topY, z.position.z + halfW);

      for (let j = bullets.length - 1; j >= 0; j--) {
        const b = bullets[j];
        if (!b) continue;
        _bTravel.subVectors(b.position, b.userData.prevPos);
        const travelLen = _bTravel.length();
        if (travelLen > 0.0001) {
          _bDir.copy(_bTravel).divideScalar(travelLen);
        } else {
          _bDir.copy(_fallbackDir);
        }
        _bRay.set(b.userData.prevPos, _bDir);
        const boxHit = _bRay.intersectBox(_zBox, _bHit);
        const bulletHitsBox =
          boxHit && b.userData.prevPos.distanceTo(_bHit) <= travelLen + 0.15;
        if (bulletHitsBox || _zBox.containsPoint(b.position)) {
          if (b.userData.type === "explosive") {
            createExplosion(b.position, b.userData.aoe);
            scene.remove(b);
            bullets.splice(j, 1);
            continue;
          }

          const dmg = b.userData.damage * (z.userData.bulletMultiplier ?? 1.0);
          z.userData.hp -= dmg;
          z.userData.isProvoked = true;

          const knockbackForce =
            (b.userData.damage * CONFIG.zombieKnockbackFactor) /
            (z.scale.x * z.userData.knockbackResist);
          _knockDir.copy(b.userData.vel).normalize().multiplyScalar(knockbackForce);
          _knockDir.y = 0;
          z.userData.velocity.add(_knockDir);

          if (z.position.y <= 0.05) {
            z.userData.velocityY = Math.min(
              4.5 / z.userData.knockbackResist,
              CONFIG.zombieMaxAirVelocityY,
            );
          }

          scene.remove(b);
          bullets.splice(j, 1);

          if (z.userData.hp <= 0) {
            killZombie(i);
            break;
          }

          ensureZombieHpSprite(z);
          flashZombieHit(z);
        }
      }
    }
  }
}
