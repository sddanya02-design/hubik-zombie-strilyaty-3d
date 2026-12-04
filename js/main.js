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
let effectiveSpeed = CONFIG.speed;

let sanyaBullets = [];
let sanyaShootCooldown = {};
let nextZombieId = 0;

let hotbarRenderer = null;
let hotbarScene = null;
let hotbarCamera = null;
let hotbarCanvases = {};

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
  sunLight.castShadow = true;
  sunLight.shadow.mapSize.width = 2048;
  sunLight.shadow.mapSize.height = 2048;
  sunLight.shadow.camera.near = 0.5;
  sunLight.shadow.camera.far = 500;
  sunLight.shadow.camera.left = -150;
  sunLight.shadow.camera.right = 150;
  sunLight.shadow.camera.top = 150;
  sunLight.shadow.camera.bottom = -150;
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
  renderer = new THREE.WebGLRenderer({ antialias: true });
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  document.body.appendChild(renderer.domElement);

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
  floor.receiveShadow = true;
  scene.add(floor);

  barrier = Utils.createBarrier();
  scene.add(barrier);
  clouds = Utils.generateClouds(scene);

  shopObject = Utils.createShop(CONFIG.shopRadius);
  shopObject.position.copy(CONFIG.shopPos);
  scene.add(shopObject);

  treeColliders = Utils.createVegetation(scene, 290);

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
  effectiveSpeed = CONFIG.speed;
  camera.fov = normalFOV;
  camera.updateProjectionMatrix();
  document.getElementById("sniper-scope").style.display = "none";
  document.getElementById("hotbar").style.display = "flex";
  document.getElementById("aim").style.display = "block";
  document.getElementById("reload-wrap").style.display = "none";
  document.getElementById("burn-overlay").style.opacity = 0;
  document.getElementById("slow-overlay").style.opacity = 0;

  playerPos.set(0, 0, 0);
  velocityY = 0;
  playerKnockback.set(0, 0, 0);

  zombies.forEach((z) => scene.remove(z));
  zombies = [];
  bullets.forEach((b) => scene.remove(b));
  bullets = [];
  explosions.forEach((e) => scene.remove(e));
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
  if (Math.random() > CONFIG.coinSpawnChance) return;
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
    zData = Utils.createZombieModel();
  }

  zHp *= 0.9 + Math.random() * 0.2;
  zSpeed *= 0.9 + Math.random() * 0.2;
  const mesh = zData.mesh;

  if (specialType === null) {
    const newSkinMat = zData.materials.skin.clone();
    newSkinMat.color.setHex(zColor);
    mesh.traverse((child) => {
      if (child.isMesh && child.material === zData.materials.skin) {
        child.material = newSkinMat;
      }
    });
  }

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

  const hpSprite = Utils.createHealthSprite(zHp);
  hpSprite.position.y += (zScale - 1) * 2;
  mesh.add(hpSprite);

  mesh.userData = {
    hp: zHp,
    maxHp: zHp,
    speed: zSpeed,
    damage: zDamage,
    reward: Math.floor(zReward * diff),
    scoreBonus: Math.floor(zScoreBonus * (0.5 + 0.5 * diff)),
    parts: zData.parts,
    offset: Math.random() * 100,
    hpSprite: hpSprite,
    isProvoked: false,
    wanderTarget: new THREE.Vector3(),
    wanderTimer: 0,
    velocity: new THREE.Vector3(),
    velocityY: 0,
    attackTimer: 0,
    knockbackResist: zResist,
    bazookaMultiplier: bazookaMultiplier,
    id: nextZombieId++,
    specialType: specialType,
  };
  scene.add(mesh);
  zombies.push(mesh);
}

function createExplosion(pos, radius) {
  const geo = new THREE.IcosahedronGeometry(1, 1);
  const mat = new THREE.MeshBasicMaterial({
    color: 0xff4400,
    transparent: true,
    opacity: 0.8,
  });
  const sphere = new THREE.Mesh(geo, mat);
  sphere.position.copy(pos);
  sphere.userData = { scale: 1, maxScale: radius, life: 0.5 };
  scene.add(sphere);
  explosions.push(sphere);

  for (let i = zombies.length - 1; i >= 0; i--) {
    const z = zombies[i];
    const dist = z.position.distanceTo(pos);
    if (dist < radius) {
      const dmg = weapons[6].damage * (1 - dist / radius);
      z.userData.hp -= dmg;
      Utils.updateHealthSprite(
        z.userData.hpSprite,
        z.userData.hp,
        z.userData.maxHp,
      );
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
        scene.remove(z);
        zombies.splice(i, 1);
        score += z.userData.scoreBonus || 1;
        money += z.userData.reward;
        updateUI();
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
    const size = w.type === "explosive" ? 0.3 : 0.08;
    const bullet = new THREE.Mesh(
      new THREE.BoxGeometry(size, size, 0.5),
      new THREE.MeshBasicMaterial({ color: w.color }),
    );
    bullet.position.copy(startPos);
    bullet.lookAt(startPos.clone().add(vel));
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
  document.getElementById("weapon").innerText = weapons[weaponIdx].name;
  document.getElementById("weapon").style.color =
    "#" + weapons[weaponIdx].color.toString(16).padStart(6, "0");
  document.getElementById("hp").innerText = Math.ceil(hp);
  document.getElementById("score").innerText = score;
  document.getElementById("money").innerText = "$" + money;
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

  if (!controls.isLocked && !inShopZone) {
    renderer.render(scene, camera);
    return;
  }

  gameTimeSeconds = (time - gameStartTime) / 1000;

  document.getElementById("game-timer").innerText = formatTime(gameTimeSeconds);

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

  barrier.children.forEach((wall, i) => {
    wall.material.emissiveIntensity =
      0.8 + Math.sin(time * 0.003 + i * 1.7) * 0.6;
  });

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
    document.getElementById("reload-bar").style.width = `${progress * 100}%`;
    if (reloadTimer >= reloadDuration) finishReload();
  }

  const burnOverlay = document.getElementById("burn-overlay");
  if (burnTimer > 0) {
    burnTimer -= dt;
    burnDmgAccum += dt;
    if (burnDmgAccum >= 1.0) {
      hp -= CONFIG.burnDPS;
      burnDmgAccum -= 1.0;
      updateUI();
    }
    burnOverlay.style.setProperty(
      "--b-op",
      Math.min(burnTimer / CONFIG.burnDuration, 1.0).toFixed(2),
    );
    burnOverlay.style.opacity = Math.min(burnTimer / CONFIG.burnDuration, 0.8);
    if (burnTimer <= 0) {
      burnTimer = 0;
      burnDmgAccum = 0;
      burnOverlay.style.opacity = 0;
    }
  }

  const slowOverlay = document.getElementById("slow-overlay");
  if (slowTimer > 0) {
    slowTimer -= dt;
    effectiveSpeed = CONFIG.speed * CONFIG.slowFactor;
    slowOverlay.style.opacity = Math.min(slowTimer / CONFIG.slowDuration, 0.65);
    if (slowTimer <= 0) {
      slowTimer = 0;
      effectiveSpeed = CONFIG.speed;
      slowOverlay.style.opacity = 0;
    }
  } else {
    effectiveSpeed = CONFIG.speed;
  }

  for (let i = sanyaBullets.length - 1; i >= 0; i--) {
    const sb = sanyaBullets[i];
    sb.userData.prevPos = sb.position.clone();
    sb.position.addScaledVector(sb.userData.vel, dt);
    sb.userData.life -= dt;
    if (
      sb.userData.life <= 0 ||
      Math.abs(sb.position.x) > CONFIG.playAreaHalf + 10
    ) {
      scene.remove(sb);
      sanyaBullets.splice(i, 1);
      continue;
    }
    const pCenter = playerPos.clone();
    pCenter.y += 1.0;
    if (sb.position.distanceTo(pCenter) < 1.5) {
      hp -= sb.userData.damage;
      lastActionTime = time;
      updateUI();
      document.getElementById("damage-overlay").style.opacity = 0.5;
      setTimeout(
        () => (document.getElementById("damage-overlay").style.opacity = 0),
        80,
      );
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
      }
    }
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

  const forward = new THREE.Vector3(0, 0, -1).applyQuaternion(
    camera.quaternion,
  );
  forward.y = 0;
  forward.normalize();
  const right = new THREE.Vector3(1, 0, 0).applyQuaternion(camera.quaternion);
  right.y = 0;
  right.normalize();

  const moveSpeed = effectiveSpeed * dt;
  const moveVec = new THREE.Vector3();

  if (canMove) {
    if (moveForward) {
      moveVec.add(forward);
      lastActionTime = time;
    }
    if (moveBackward) {
      moveVec.sub(forward);
      lastActionTime = time;
    }
    if (moveRight) {
      moveVec.add(right);
      lastActionTime = time;
    }
    if (moveLeft) {
      moveVec.sub(right);
      lastActionTime = time;
    }
  }

  if (moveVec.length() > 0) moveVec.normalize().multiplyScalar(moveSpeed);
  moveVec.addScaledVector(playerKnockback, dt);

  if (moveVec.length() > 0) {
    const nextPos = playerPos.clone().add(moveVec);
    let collision = false;
    for (let tree of treeColliders) {
      if (!tree.alive) continue;
      if (
        Math.hypot(nextPos.x - tree.x, nextPos.z - tree.z) <
        tree.radius + 0.3
      ) {
        collision = true;
        break;
      }
    }
    if (!collision) {
      const sdx = Math.abs(nextPos.x - CONFIG.shopPos.x);
      const sdz = Math.abs(nextPos.z - CONFIG.shopPos.z);
      if (sdx < 3.75 + 0.4 && sdz < 3.25 + 0.4) collision = true;
    }
    if (!collision) playerPos.add(moveVec);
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
    const camEuler = new THREE.Euler(0, 0, 0, "YXZ");
    camEuler.setFromQuaternion(camera.quaternion);
    playerContainer.rotation.y = camEuler.y;
    const camDirNorm = new THREE.Vector3(0, 0, 1).applyQuaternion(
      camera.quaternion,
    );
    const playerHead = playerPos
      .clone()
      .add(new THREE.Vector3(0, CONFIG.camHeight3rd, 0));

    let camDist = CONFIG.camDist3rd;
    const shopAABB = new THREE.Box3(
      new THREE.Vector3(CONFIG.shopPos.x - 3.8, 0.1, CONFIG.shopPos.z - 3.35),
      new THREE.Vector3(CONFIG.shopPos.x + 3.8, 7.5, CONFIG.shopPos.z + 3.35),
    );
    const camRay = new THREE.Ray(playerHead, camDirNorm);
    const camHitPoint = new THREE.Vector3();
    if (camRay.intersectBox(shopAABB, camHitPoint)) {
      const hitDist = playerHead.distanceTo(camHitPoint);
      if (hitDist < camDist) camDist = Math.max(0.4, hitDist - 0.25);
    }
    const targetCamPos = playerHead
      .clone()
      .addScaledVector(camDirNorm, camDist);
    camera.position.copy(targetCamPos);

    const isMoving = moveVec.length() > 0.01;
    if (isMoving) {
      const t = time * 0.015;
      playerParts.lLeg.rotation.x = Math.sin(t);
      playerParts.rLeg.rotation.x = Math.sin(t + Math.PI);
    } else {
      playerParts.lLeg.rotation.x = 0;
      playerParts.rLeg.rotation.x = 0;
    }

    const pose = weapons[weaponIdx].pose;
    let fwd = new THREE.Vector3(0, 0, -1)
      .applyQuaternion(playerContainer.quaternion)
      .normalize();
    let flatFwd = new THREE.Vector3(fwd.x, 0, fwd.z).normalize();
    let aimAngle = Math.max(
      -1.2,
      Math.min(1.2, Math.atan2(fwd.y, flatFwd.length())),
    );
    playerParts.rArm.rotation.copy(
      new THREE.Euler(pose.rRot.x - aimAngle, pose.rRot.y, pose.rRot.z, "YXZ"),
    );
    playerParts.lArm.rotation.copy(
      new THREE.Euler(pose.lRot.x - aimAngle, pose.lRot.y, pose.lRot.z, "YXZ"),
    );
  } else {
    camera.position
      .copy(playerPos)
      .add(new THREE.Vector3(0, CONFIG.camHeight, 0));
    playerContainer.rotation.y = camera.rotation.y;
  }

  if (currentFpsMesh && !isThirdPerson) {
    let defPos;
    const wM = currentFpsMesh.children[0];
    if (weaponIdx === 1) defPos = new THREE.Vector3(0.2, -0.2, -0.4);
    else if (weaponIdx === 2) defPos = new THREE.Vector3(0.22, -0.25, -0.4);
    else if (weaponIdx === 3) defPos = new THREE.Vector3(0.25, -0.3, -0.5);
    else if (weaponIdx === 4) defPos = new THREE.Vector3(0.25, -0.25, -0.5);
    else if (weaponIdx === 5) {
      defPos = isSniperAiming
        ? new THREE.Vector3(0, -0.18, -0.45)
        : new THREE.Vector3(0.18, -0.22, -0.45);
    } else defPos = new THREE.Vector3(0.25, -0.15, -0.2);

    wM.position.z = THREE.MathUtils.lerp(wM.position.z, defPos.z, 0.12);
    wM.rotation.x = THREE.MathUtils.lerp(wM.rotation.x, 0, 0.12);
    const sway = isSniperAiming ? 0 : Math.sin(time * 0.005) * 0.002;
    wM.position.x = THREE.MathUtils.lerp(wM.position.x, defPos.x, 0.1);
    wM.position.y = THREE.MathUtils.lerp(wM.position.y, defPos.y + sway, 0.1);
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
    for (const tree of treeColliders) {
      if (!tree.alive) continue;
      const dx = b.position.x - tree.x;
      const dz = b.position.z - tree.z;
      const dist2D = Math.sqrt(dx * dx + dz * dz);
      if (dist2D < tree.radius + 0.2 && b.position.y < 2.5) {
        if (b.userData.type === "explosive") {
          createExplosion(b.position.clone(), b.userData.aoe);
          tree.hp -= b.userData.damage * 0.5;
          if (tree.hp <= 0) {
            tree.alive = false;
            tree.respawnTimer = CONFIG.treeRespawnTime + Math.random() * 20;
            Utils.hideTree(tree);
          }
        } else {
          tree.hp -= b.userData.damage;
          if (tree.hp <= 0) {
            tree.alive = false;
            tree.respawnTimer = CONFIG.treeRespawnTime + Math.random() * 20;
            Utils.hideTree(tree);
          }
        }
        scene.remove(b);
        bullets.splice(i, 1);
        hitTree = true;
        break;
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
    const scale = ex.userData.scale + ex.userData.maxScale * 2 * dt;
    ex.scale.set(scale, scale, scale);
    ex.material.opacity = ex.userData.life * 2;
    if (ex.userData.life <= 0) {
      scene.remove(ex);
      explosions.splice(i, 1);
    }
  }

  spawnZombie();
  spawnCoin();

  for (let i = coins.length - 1; i >= 0; i--) {
    const c = coins[i];
    c.rotation.y += dt * 2;
    if (playerPos.distanceTo(c.position) < 1.5) {
      money += CONFIG.coinValue;
      updateUI();
      scene.remove(c);
      coins.splice(i, 1);
    }
  }

  for (let i = zombies.length - 1; i >= 0; i--) {
    const z = zombies[i];
    if (!z) continue;

    z.userData.velocityY -= CONFIG.gravity * dt;
    z.userData.velocity.multiplyScalar(0.9);

    const prevX = z.position.x;
    const prevZ = z.position.z;

    z.position.addScaledVector(z.userData.velocity, dt);
    z.position.y += z.userData.velocityY * dt;

    if (z.position.y < 0) {
      z.position.y = 0;
      z.userData.velocityY = 0;
    }

    for (const tree of treeColliders) {
      if (!tree.alive) continue;
      const dx = z.position.x - tree.x;
      const dz = z.position.z - tree.z;
      const dist2D = Math.sqrt(dx * dx + dz * dz);
      const minDist = tree.radius + 0.35 * z.scale.x;
      if (dist2D < minDist && dist2D > 0.001) {
        const pushX = (dx / dist2D) * minDist;
        const pushZ = (dz / dist2D) * minDist;
        z.position.x = tree.x + pushX;
        z.position.z = tree.z + pushZ;
        z.userData.velocity.x *= 0.3;
        z.userData.velocity.z *= 0.3;
      }
    }

    z.userData.attackTimer -= dt;

    const realTarget = playerPos.clone();
    const dirToPlayer = new THREE.Vector3().subVectors(realTarget, z.position);
    const dist = dirToPlayer.length();
    dirToPlayer.y = 0;
    dirToPlayer.normalize();

    if (z.userData.hpSprite) z.userData.hpSprite.visible = dist < 20;

    const distToShop = Math.hypot(
      z.position.x - CONFIG.shopPos.x,
      z.position.z - CONFIG.shopPos.z,
    );
    const atShopBorder = distToShop < CONFIG.shopRadius + 1.5;

    if (atShopBorder) {
      if (inShopZone) {
        const dirFromShop = new THREE.Vector3()
          .subVectors(z.position, CONFIG.shopPos)
          .normalize();
        dirFromShop.y = 0;
        const edgeDist = CONFIG.shopRadius + 1.0;
        z.position.x = CONFIG.shopPos.x + dirFromShop.x * edgeDist;
        z.position.z = CONFIG.shopPos.z + dirFromShop.z * edgeDist;
        z.userData.velocity.x *= 0.1;
        z.userData.velocity.z *= 0.1;
        z.lookAt(new THREE.Vector3(playerPos.x, z.position.y, playerPos.z));
        z.userData.parts.rArm.rotation.x = -2.2 + Math.sin(time * 0.003) * 0.3;
        z.userData.parts.lLeg.rotation.x = 0;
        z.userData.parts.rLeg.rotation.x = 0;
      } else {
        const pushDir = new THREE.Vector3()
          .subVectors(z.position, CONFIG.shopPos)
          .normalize();
        pushDir.y = 0;
        z.position.addScaledVector(pushDir, 5 * dt);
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
          const sbGeo = new THREE.CylinderGeometry(0.04, 0.05, 0.3, 5);
          const sbMat = new THREE.MeshBasicMaterial({ color: 0xdddddd });
          const sbMesh = new THREE.Mesh(sbGeo, sbMat);
          sbMesh.rotation.x = Math.PI / 2;
          sbGroup.add(sbMesh);
          const tipGeo = new THREE.CylinderGeometry(0.041, 0.041, 0.08, 5);
          const tipMat = new THREE.MeshBasicMaterial({ color: 0xff4400 });
          const tip = new THREE.Mesh(tipGeo, tipMat);
          tip.rotation.x = Math.PI / 2;
          tip.position.z = 0.15;
          sbGroup.add(tip);
          const sbDir = new THREE.Vector3()
            .subVectors(
              new THREE.Vector3(playerPos.x, playerPos.y + 1.5, playerPos.z),
              sbGroup.position,
            )
            .normalize();
          sbDir.x += (Math.random() - 0.5) * 0.1;
          sbDir.z += (Math.random() - 0.5) * 0.1;
          sbGroup.lookAt(sbGroup.position.clone().add(sbDir));
          sbGroup.userData = {
            vel: sbDir.multiplyScalar(18),
            life: 3.5,
            damage: 8,
          };
          scene.add(sbGroup);
          sanyaBullets.push(sbGroup);
        }

        z.lookAt(new THREE.Vector3(playerPos.x, z.position.y, playerPos.z));
        z.userData.parts.rArm.rotation.x = -1.5;

        if (dist > 18 && shouldChase) {
          z.position.addScaledVector(dirToPlayer, z.userData.speed * dt);
          z.userData.parts.lLeg.rotation.x = Math.sin(time * 0.015) * 0.7;
          z.userData.parts.rLeg.rotation.x =
            Math.sin(time * 0.015 + Math.PI) * 0.7;
        } else if (dist < 12) {
          z.position.addScaledVector(dirToPlayer, -z.userData.speed * dt);
          z.userData.parts.lLeg.rotation.x = Math.sin(time * 0.015) * -0.7;
          z.userData.parts.rLeg.rotation.x =
            Math.sin(time * 0.015 + Math.PI) * -0.7;
        } else {
          z.userData.parts.lLeg.rotation.x = 0;
          z.userData.parts.rLeg.rotation.x = 0;
        }
      }

      if (!skipNormalMovement) {
        if (shouldChase) {
          z.userData.wanderTimer = 0;
          if (dist <= CONFIG.zombieAttackRange) {
            z.lookAt(
              new THREE.Vector3(realTarget.x, z.position.y, realTarget.z),
            );
            if (z.userData.attackTimer <= 0) {
              if (!inShopZone) {
                hp -= z.userData.damage;
                lastActionTime = time;
                updateUI();
                document.getElementById("damage-overlay").style.opacity = 0.5;
                setTimeout(
                  () =>
                    (document.getElementById("damage-overlay").style.opacity =
                      0),
                  50,
                );
                if (z.userData.specialType === "fire") {
                  burnTimer = CONFIG.burnDuration;
                  burnDmgAccum = 0;
                }
                if (z.userData.specialType === "ice") {
                  slowTimer = CONFIG.slowDuration;
                }
                const knockDir = dirToPlayer.clone().multiplyScalar(20);
                knockDir.y = 0;
                playerKnockback.copy(knockDir);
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
            const nextZX = z.position.x + dirToPlayer.x * z.userData.speed * dt;
            const nextZZ = z.position.z + dirToPlayer.z * z.userData.speed * dt;

            let treeBlock = false;
            for (const tree of treeColliders) {
              if (!tree.alive) continue;
              if (
                Math.hypot(nextZX - tree.x, nextZZ - tree.z) <
                tree.radius + 0.35 * z.scale.x
              ) {
                treeBlock = true;
                break;
              }
            }

            if (!treeBlock) {
              z.position.x = nextZX;
              z.position.z = nextZZ;
            } else {
              const testX =
                z.position.x + dirToPlayer.x * z.userData.speed * dt;
              let xBlock = false;
              for (const tree of treeColliders) {
                if (!tree.alive) continue;
                if (
                  Math.hypot(testX - tree.x, z.position.z - tree.z) <
                  tree.radius + 0.35 * z.scale.x
                ) {
                  xBlock = true;
                  break;
                }
              }
              if (!xBlock) z.position.x = testX;

              const testZ =
                z.position.z + dirToPlayer.z * z.userData.speed * dt;
              let zBlock = false;
              for (const tree of treeColliders) {
                if (!tree.alive) continue;
                if (
                  Math.hypot(z.position.x - tree.x, testZ - tree.z) <
                  tree.radius + 0.35 * z.scale.x
                ) {
                  zBlock = true;
                  break;
                }
              }
              if (!zBlock) z.position.z = testZ;
            }

            z.lookAt(
              new THREE.Vector3(realTarget.x, z.position.y, realTarget.z),
            );
            const t =
              time * 0.015 * (z.userData.speed / CONFIG.zombieBaseSpeed) +
              z.userData.offset;
            z.userData.parts.lLeg.rotation.x = Math.sin(t);
            z.userData.parts.rLeg.rotation.x = Math.sin(t + Math.PI);
            z.userData.parts.rArm.rotation.x = -1.5;
          }
        } else {
          z.userData.wanderTimer -= dt;
          if (z.userData.wanderTimer <= 0) {
            z.userData.wanderTimer = 3 + Math.random() * 4;
            const angle = Math.random() * Math.PI * 2;
            const wanderDist = 10 + Math.random() * 10;
            const wx = z.position.x + Math.cos(angle) * wanderDist;
            const wz = z.position.z + Math.sin(angle) * wanderDist;
            const dShop = Math.hypot(
              wx - CONFIG.shopPos.x,
              wz - CONFIG.shopPos.z,
            );
            if (
              dShop > CONFIG.safeZoneRadius &&
              Math.abs(wx) < CONFIG.playAreaHalf &&
              Math.abs(wz) < CONFIG.playAreaHalf
            ) {
              z.userData.wanderTarget.set(wx, 0, wz);
            } else {
              z.userData.wanderTarget.copy(z.position);
              z.userData.wanderTimer = 0.5;
            }
          }
          const dirToWander = new THREE.Vector3().subVectors(
            z.userData.wanderTarget,
            z.position,
          );
          const distToWander = dirToWander.length();
          dirToWander.y = 0;
          if (distToWander > 0.5) {
            dirToWander.normalize();
            const wanderNextX =
              z.position.x + dirToWander.x * CONFIG.zombieWanderSpeed * dt;
            const wanderNextZ =
              z.position.z + dirToWander.z * CONFIG.zombieWanderSpeed * dt;
            let wanderBlock = false;
            for (const tree of treeColliders) {
              if (!tree.alive) continue;
              if (
                Math.hypot(wanderNextX - tree.x, wanderNextZ - tree.z) <
                tree.radius + 0.35 * z.scale.x
              ) {
                wanderBlock = true;
                break;
              }
            }
            if (!wanderBlock) {
              z.position.x = wanderNextX;
              z.position.z = wanderNextZ;
            }
            z.lookAt(z.userData.wanderTarget);
            const t = time * 0.008 + z.userData.offset;
            z.userData.parts.lLeg.rotation.x = Math.sin(t) * 0.7;
            z.userData.parts.rLeg.rotation.x = Math.sin(t + Math.PI) * 0.7;
          } else {
            z.userData.wanderTimer = 0;
            z.userData.parts.lLeg.rotation.x = 0;
            z.userData.parts.rLeg.rotation.x = 0;
          }
          z.userData.parts.rArm.rotation.x = -1.5;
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

    const box = new THREE.Box3().setFromObject(z);
    for (let j = bullets.length - 1; j >= 0; j--) {
      const b = bullets[j];
      if (!b) continue;
      const travelVec = new THREE.Vector3().subVectors(
        b.position,
        b.userData.prevPos,
      );
      const travelLen = travelVec.length();
      const rayDir =
        travelLen > 0.0001
          ? travelVec.clone().normalize()
          : new THREE.Vector3(0, 0, -1);
      const ray = new THREE.Ray(b.userData.prevPos.clone(), rayDir);
      const hitPoint = new THREE.Vector3();
      const boxHit = ray.intersectBox(box, hitPoint);
      const bulletHitsBox =
        boxHit && b.userData.prevPos.distanceTo(hitPoint) <= travelLen + 0.15;
      if (bulletHitsBox || box.containsPoint(b.position)) {
        if (b.userData.type === "explosive") {
          createExplosion(b.position, b.userData.aoe);
          scene.remove(b);
          bullets.splice(j, 1);
          continue;
        }

        const dmg = b.userData.damage * (z.userData.bazookaMultiplier || 1.0);
        z.userData.hp -= dmg;
        z.userData.isProvoked = true;

        const knockbackForce =
          (b.userData.damage * CONFIG.zombieKnockbackFactor) /
          (z.scale.x * z.userData.knockbackResist);
        const knockDir = b.userData.vel
          .clone()
          .normalize()
          .multiplyScalar(knockbackForce);
        knockDir.y = 0;
        z.userData.velocity.add(knockDir);

        if (z.position.y <= 0.05) {
          z.userData.velocityY = Math.min(
            4.5 / z.userData.knockbackResist,
            CONFIG.zombieMaxAirVelocityY,
          );
        }

        scene.remove(b);
        bullets.splice(j, 1);
        Utils.updateHealthSprite(
          z.userData.hpSprite,
          z.userData.hp,
          z.userData.maxHp,
        );

        z.children.forEach((c) => {
          if (c.isGroup)
            c.children.forEach((gc) => {
              if (gc.isMesh && gc.material.emissive)
                gc.material.emissive.setHex(0xff0000);
            });
          else if (c.isMesh && c.material.emissive)
            c.material.emissive.setHex(0xff0000);
        });
        setTimeout(() => {
          if (z)
            z.children.forEach((c) => {
              if (c.isGroup)
                c.children.forEach((gc) => {
                  if (gc.isMesh && gc.material.emissive)
                    gc.material.emissive.setHex(0x000000);
                });
              else if (c.isMesh && c.material.emissive)
                c.material.emissive.setHex(0x000000);
            });
        }, 100);

        if (z.userData.hp <= 0) {
          scene.remove(z);
          zombies.splice(i, 1);
          score += z.userData.scoreBonus || 1;
          money += z.userData.reward;
          updateUI();
          break;
        }
      }
    }
  }
}
