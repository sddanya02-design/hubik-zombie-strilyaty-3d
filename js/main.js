import * as THREE from 'three';
import { PointerLockControls } from 'three/addons/controls/PointerLockControls.js';
import { CONFIG, weapons, tpsOffsets } from './config.js';
import * as Utils from './utils.js';

let scene, camera, renderer, controls, loader;
let lastTime = performance.now();

let moveForward = false, moveBackward = false, moveLeft = false, moveRight = false;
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

let isThirdPerson = false;
let isShooting = false;
let isGameOver = false;
let inShopZone = false; 
let isShopOpen = false;

let fpsWeapons = {};
let tpsWeapons = {};
let currentFpsMesh = null;
let currentTpsMesh = null;

let weaponIdx = 1;
let lastShot = 0;
let ownedWeapons = [1]; 

init();
animate();

function init() {
    scene = new THREE.Scene(); 
    scene.background = new THREE.Color(0x87CEEB); 
    scene.fog = new THREE.Fog(0x87CEEB, 20, 120); 

    const ambient = new THREE.AmbientLight(0xffffff, 0.6); scene.add(ambient);
    const sunLight = new THREE.DirectionalLight(0xffffee, 1.2); 
    sunLight.position.set(100, 200, 100); sunLight.castShadow = true; 
    sunLight.shadow.mapSize.width = 2048; sunLight.shadow.mapSize.height = 2048;
    sunLight.shadow.camera.near = 0.5; sunLight.shadow.camera.far = 500;
    sunLight.shadow.camera.left = -150; sunLight.shadow.camera.right = 150;
    sunLight.shadow.camera.top = 150; sunLight.shadow.camera.bottom = -150;
    scene.add(sunLight);

    const sunGeo = new THREE.SphereGeometry(20, 32, 32); 
    const sunMat = new THREE.MeshBasicMaterial({ color: 0xffffaa, fog: false });
    const sunMesh = new THREE.Mesh(sunGeo, sunMat); 
    sunMesh.position.copy(sunLight.position).normalize().multiplyScalar(400); 
    scene.add(sunMesh);

    const canvas = document.createElement('canvas'); canvas.width = 64; canvas.height = 64; const context = canvas.getContext('2d');
    const gradient = context.createRadialGradient(32, 32, 0, 32, 32, 32); 
    gradient.addColorStop(0, 'rgba(255, 255, 200, 1)'); gradient.addColorStop(0.4, 'rgba(255, 255, 200, 0.3)'); gradient.addColorStop(1, 'rgba(255, 255, 200, 0)');
    context.fillStyle = gradient; context.fillRect(0,0,64,64);
    const sunSprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(canvas), transparent: true, blending: THREE.AdditiveBlending, fog: false })); 
    sunSprite.scale.set(150, 150, 1); sunMesh.add(sunSprite);

    camera = new THREE.PerspectiveCamera(75, window.innerWidth / window.innerHeight, 0.1, 1000);
    renderer = new THREE.WebGLRenderer({ antialias: true }); 
    renderer.setSize(window.innerWidth, window.innerHeight); 
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    document.body.appendChild(renderer.domElement);

    controls = new PointerLockControls(camera, document.body);
    const startScreen = document.getElementById('start-screen'); 
    const gameOverScreen = document.getElementById('game-over');
    const restartBtn = document.getElementById('restart-btn');
    const shopMenu = document.getElementById('shop-menu');
    const closeShopBtn = document.getElementById('close-shop-btn');

    startScreen.addEventListener('click', () => { if(!isGameOver) controls.lock(); });
    restartBtn.addEventListener('click', () => { resetGame(); gameOverScreen.style.display = 'none'; controls.lock(); });
    closeShopBtn.addEventListener('click', () => { closeShop(); });

    controls.addEventListener('lock', () => {
        startScreen.style.display = 'none';
        gameOverScreen.style.display = 'none';
        shopMenu.style.display = 'none';
        isShopOpen = false;
    });
    
    controls.addEventListener('unlock', () => { 
        if (inShopZone && !isGameOver) {
            isShopOpen = true;
            shopMenu.style.display = 'flex';
        } else if(hp > 0 && !isGameOver) { 
            startScreen.style.display = 'flex'; 
            startScreen.querySelector('h1').innerText = "PAUSED"; 
        } 
    });

    document.addEventListener('keydown', (e) => {
        if(isGameOver) return;
        if (isShopOpen && e.code === 'Escape') {
            closeShop();
            return;
        }

        switch(e.code) {
            case 'KeyW': moveForward = true; break; 
            case 'KeyA': moveLeft = true; break; 
            case 'KeyS': moveBackward = true; break; 
            case 'KeyD': moveRight = true; break;
            case 'Space': if(canJump) { velocityY = CONFIG.jumpForce; canJump = false; } break;
            case 'Digit1': if(ownedWeapons.includes(1)) switchWeapon(1); break; 
            case 'Digit2': if(ownedWeapons.includes(2)) switchWeapon(2); break; 
            case 'Digit3': if(ownedWeapons.includes(3)) switchWeapon(3); break; 
            case 'Digit4': if(ownedWeapons.includes(4)) switchWeapon(4); break; 
            case 'Digit5': if(ownedWeapons.includes(5)) switchWeapon(5); break;
            case 'KeyC': toggleCamera(); break;
        }
    });
    document.addEventListener('keyup', (e) => { 
        switch(e.code) { 
            case 'KeyW': moveForward = false; break; 
            case 'KeyA': moveLeft = false; break; 
            case 'KeyS': moveBackward = false; break; 
            case 'KeyD': moveRight = false; break; 
        } 
    });
    document.addEventListener('mousedown', () => isShooting = true); 
    document.addEventListener('mouseup', () => isShooting = false);

    loader = new THREE.TextureLoader(); 
    const grassTex = loader.load('https://threejs.org/examples/textures/terrain/grasslight-big.jpg');
    grassTex.wrapS = grassTex.wrapT = THREE.RepeatWrapping; grassTex.repeat.set(40, 40); grassTex.colorSpace = THREE.SRGBColorSpace;
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(200, 200), new THREE.MeshLambertMaterial({ map: grassTex })); 
    floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true; scene.add(floor);

    barrier = Utils.createBarrier(); scene.add(barrier); 
    clouds = Utils.generateClouds(scene);
    
    shopObject = Utils.createShop(CONFIG.shopRadius);
    shopObject.position.copy(CONFIG.shopPos);
    scene.add(shopObject);

    treeColliders = Utils.createVegetation(scene, 200);

    const pData = Utils.createPlayerModel(); playerModel = pData.mesh; playerParts = pData.parts; playerContainer.add(playerModel); scene.add(playerContainer);

    for(let i=1; i<=5; i++) {
        const fpsGroup = new THREE.Group(); const weaponMesh = Utils.createWeaponMesh(i);
        if(i===1) weaponMesh.position.set(0.2, -0.2, -0.4);
        else if(i===2) weaponMesh.position.set(0.2, -0.25, -0.4);
        else if(i===3) weaponMesh.position.set(0.25, -0.3, -0.5);
        else if(i===4) weaponMesh.position.set(0.25, -0.15, -0.2);
        else weaponMesh.position.set(0.25, -0.25, -0.5);
        
        fpsGroup.add(weaponMesh); fpsGroup.add(Utils.createFPSHands()); camera.add(fpsGroup); fpsGroup.visible = false; fpsWeapons[i] = fpsGroup;

        const tpsMesh = Utils.createWeaponMesh(i); const offset = tpsOffsets[i];
        tpsMesh.position.copy(offset.pos); tpsMesh.rotation.copy(offset.rot);
        playerParts.rArm.add(tpsMesh); tpsMesh.visible = false; tpsWeapons[i] = tpsMesh;
    }
    
    scene.add(camera);
    switchWeapon(1); toggleCamera();
    
    playerPos.set(0, 0, 0);
    playerContainer.position.copy(playerPos);

    window.addEventListener('resize', () => { camera.aspect = window.innerWidth / window.innerHeight; camera.updateProjectionMatrix(); renderer.setSize(window.innerWidth, window.innerHeight); });
    
    buildShopUI(); 
    
    lastActionTime = performance.now();
}

function buildShopUI() {
    const container = document.getElementById('shop-items');
    container.innerHTML = '';
    
    for(let i=2; i<=5; i++) { 
        const w = weapons[i];
        const div = document.createElement('div');
        div.className = 'shop-item';
        div.innerHTML = `
            <span>${w.name}</span>
            <span style="color:#0f0">$${w.price}</span>
            <button class="shop-btn" id="btn-buy-${i}">КУПИТИ</button>
        `;
        container.appendChild(div);
        
        document.getElementById(`btn-buy-${i}`).addEventListener('click', () => buyWeapon(i));
    }
}

function updateShopButtons() {
    for(let i=2; i<=5; i++) {
        const btn = document.getElementById(`btn-buy-${i}`);
        if(ownedWeapons.includes(i)) {
            btn.innerText = "КУПЛЕНО";
            btn.classList.add('owned');
            btn.disabled = true;
        } else {
            btn.innerText = "КУПИТИ";
            btn.disabled = money < weapons[i].price;
            btn.classList.remove('owned');
        }
    }
}

function buyWeapon(id) {
    if(money >= weapons[id].price && !ownedWeapons.includes(id)) {
        money -= weapons[id].price;
        ownedWeapons.push(id);
        updateUI();
        updateShopButtons(); 
        switchWeapon(id); 
    }
}

function closeShop() {
    isShopOpen = false;
    document.getElementById('shop-menu').style.display = 'none';
    controls.lock(); 
}

function resetGame() {
    hp = 100;
    score = 0;
    money = 0;
    ownedWeapons = [1]; 
    weaponIdx = 1;
    isGameOver = false;
    playerPos.set(0, 0, 0);
    velocityY = 0;
    playerKnockback.set(0,0,0);
    
    zombies.forEach(z => scene.remove(z)); zombies = [];
    bullets.forEach(b => scene.remove(b)); bullets = [];
    explosions.forEach(e => scene.remove(e)); explosions = [];
    coins.forEach(c => scene.remove(c)); coins = [];

    updateUI();
    switchWeapon(1);
    document.getElementById('damage-overlay').style.opacity = 0;
    document.querySelector('#start-screen h1').innerText = "ГУБІК ЗОМБІ СТРІЛЯТИ 3D"; 
    document.querySelector('#start-screen h1').style.color = "#0f0";
    lastActionTime = performance.now();
}

function switchWeapon(idx) {
    if(!ownedWeapons.includes(idx)) return;
    weaponIdx = idx; updateUI();
    if(currentFpsMesh) currentFpsMesh.visible = false; currentFpsMesh = fpsWeapons[idx]; if(!isThirdPerson) currentFpsMesh.visible = true;
    if(currentTpsMesh) currentTpsMesh.visible = false; currentTpsMesh = tpsWeapons[idx]; if(isThirdPerson) currentTpsMesh.visible = true;
}

function toggleCamera() {
    isThirdPerson = !isThirdPerson; 
    playerModel.visible = isThirdPerson;
    if(currentFpsMesh) currentFpsMesh.visible = !isThirdPerson; 
    if(currentTpsMesh) currentTpsMesh.visible = isThirdPerson;
    document.getElementById('aim').style.opacity = isThirdPerson ? '0.2' : '1';
}

function spawnCoin() {
    if (Math.random() > CONFIG.coinSpawnChance) return; 
    const coin = Utils.createCoin();
    const angle = Math.random() * Math.PI * 2;
    const dist = 10 + Math.random() * 40;
    const x = playerPos.x + Math.cos(angle) * dist;
    const z = playerPos.z + Math.sin(angle) * dist;
    coin.position.set(x, 1, z);
    coin.position.x = THREE.MathUtils.clamp(coin.position.x, -CONFIG.playAreaHalf, CONFIG.playAreaHalf);
    coin.position.z = THREE.MathUtils.clamp(coin.position.z, -CONFIG.playAreaHalf, CONFIG.playAreaHalf);
    scene.add(coin);
    coins.push(coin);
}

function spawnZombie() {
    if(zombies.length > 25 || Math.random() > CONFIG.zombieSpawnChance) return;
    
    const isTank = Math.random() < 0.15;   
    const isFast = Math.random() < 0.20;   
    const isStrong = Math.random() < 0.20; 

    let zHp = 100;
    let zSpeed = CONFIG.zombieBaseSpeed;
    let zScale = 1.0;
    let zDamage = 8; 
    let zReward = CONFIG.zombieBaseReward;
    let zColor = 0x558855;
    // Опір відкиданню (чим вище число, тим важче відкинути)
    let zResist = 1.0; 

    if (isTank) { 
        zHp *= 3.0; zScale = 1.5; zSpeed *= 0.7; zDamage *= 1.5; 
        zReward += 30; zColor = 0x225522; 
        zResist = 3.0; // Танк важкий
    }
    if (isStrong) { 
        zHp *= 1.5; zDamage *= 2.5; zReward += 20; zColor = 0x884444; 
        zResist = 1.5;
    }
    if (isFast) { 
        zSpeed *= 1.8; zHp *= 0.7; zReward += 15; zColor = 0x555588; 
        zResist = 0.8; // Легкий, відлітає далеко
    }

    zHp *= (0.9 + Math.random() * 0.2);
    zSpeed *= (0.9 + Math.random() * 0.2);

    const zData = Utils.createZombieModel(); 
    const mesh = zData.mesh;
    
    const newSkinMat = zData.materials.skin.clone();
    newSkinMat.color.setHex(zColor);
    mesh.traverse((child) => { if (child.isMesh && child.material === zData.materials.skin) { child.material = newSkinMat; } });

    mesh.scale.set(zScale, zScale, zScale);

    let x, z;
    let valid = false;
    for(let i=0; i<10; i++) {
        const angle = Math.random() * Math.PI * 2; 
        const dist = CONFIG.zombieMinSpawnDist + Math.random() * 30; 
        x = playerPos.x + Math.cos(angle) * dist;
        z = playerPos.z + Math.sin(angle) * dist;
        if (Math.hypot(x - CONFIG.shopPos.x, z - CONFIG.shopPos.z) > CONFIG.safeZoneRadius) {
            valid = true;
            break;
        }
    }
    if(!valid) return;

    mesh.position.set(x, 0, z);
    mesh.position.x = THREE.MathUtils.clamp(mesh.position.x, -CONFIG.playAreaHalf + 5, CONFIG.playAreaHalf - 5);
    mesh.position.z = THREE.MathUtils.clamp(mesh.position.z, -CONFIG.playAreaHalf + 5, CONFIG.playAreaHalf - 5);
    const hpSprite = Utils.createHealthSprite(zHp); 
    hpSprite.position.y += (zScale - 1) * 2;
    mesh.add(hpSprite);
    
    mesh.userData = { 
        hp: zHp, maxHp: zHp, speed: zSpeed, damage: zDamage, reward: Math.floor(zReward),
        parts: zData.parts, offset: Math.random() * 100, hpSprite: hpSprite, 
        isProvoked: false, wanderTarget: new THREE.Vector3(), wanderTimer: 0,
        velocity: new THREE.Vector3(), velocityY: 0, attackTimer: 0,
        knockbackResist: zResist // Зберігаємо опір
    };
    scene.add(mesh); zombies.push(mesh);
}

function createExplosion(pos, radius) {
    const geo = new THREE.IcosahedronGeometry(1, 1); const mat = new THREE.MeshBasicMaterial({ color: 0xff4400, transparent: true, opacity: 0.8 });
    const sphere = new THREE.Mesh(geo, mat); sphere.position.copy(pos); sphere.userData = { scale: 1, maxScale: radius, life: 0.5 }; scene.add(sphere); explosions.push(sphere);
    for(let i = zombies.length - 1; i >= 0; i--) {
        const z = zombies[i]; const dist = z.position.distanceTo(pos);
        if (dist < radius) {
            const dmg = weapons[4].damage * (1 - (dist/radius)); z.userData.hp -= dmg; Utils.updateHealthSprite(z.userData.hpSprite, z.userData.hp);
            z.userData.isProvoked = true; 
            
            const push = new THREE.Vector3().subVectors(z.position, pos).normalize().multiplyScalar(15 / z.userData.knockbackResist);
            z.userData.velocity.add(push);
            z.userData.velocityY = 10 / z.userData.knockbackResist;

            if(z.userData.hp <= 0) { 
                scene.remove(z); zombies.splice(i, 1); 
                score++; money += z.userData.reward; 
                updateUI(); 
            }
        }
    }
}

function shoot() {
    if(inShopZone) return;

    lastActionTime = performance.now(); 

    const now = performance.now(); if(now - lastShot < weapons[weaponIdx].delay) return; lastShot = now; const w = weapons[weaponIdx];
    if(currentFpsMesh && !isThirdPerson) { currentFpsMesh.children[0].position.z += 0.15; currentFpsMesh.children[0].rotation.x += 0.1; }
    const startPos = new THREE.Vector3();
    let activeWeaponGroup = isThirdPerson ? currentTpsMesh : currentFpsMesh.children[0];
    const muzzle = activeWeaponGroup.getObjectByName('muzzle');
    if (muzzle) { muzzle.getWorldPosition(startPos); } else { startPos.copy(isThirdPerson ? playerPos : camera.position); }
    let finalDir;
    if(isThirdPerson) {
        const rayDir = new THREE.Vector3(); camera.getWorldDirection(rayDir);
        const targetPoint = camera.position.clone().add(rayDir.multiplyScalar(50));
        finalDir = new THREE.Vector3().subVectors(targetPoint, startPos).normalize();
    } else { finalDir = new THREE.Vector3(); camera.getWorldDirection(finalDir); }
    for (let i = 0; i < w.count; i++) {
        const dir = finalDir.clone(); if (w.spread > 0) { dir.x += (Math.random() - 0.5) * w.spread; dir.y += (Math.random() - 0.5) * w.spread; dir.z += (Math.random() - 0.5) * w.spread; dir.normalize(); }
        const vel = dir.multiplyScalar(w.speed); const size = w.type === 'explosive' ? 0.3 : 0.08;
        const bullet = new THREE.Mesh(new THREE.BoxGeometry(size, size, 0.5), new THREE.MeshBasicMaterial({ color: w.color }));
        bullet.position.copy(startPos); bullet.lookAt(startPos.clone().add(vel)); bullet.userData = { vel: vel, life: 2.0, damage: w.damage, type: w.type, aoe: w.aoe || 0 }; scene.add(bullet); bullets.push(bullet);
    }
}

function updateUI() {
    document.getElementById('weapon').innerText = weapons[weaponIdx].name; document.getElementById('weapon').style.color = '#' + weapons[weaponIdx].color.toString(16).padStart(6, '0');
    document.getElementById('hp').innerText = Math.ceil(hp); 
    document.getElementById('score').innerText = score;
    document.getElementById('money').innerText = '$' + money;
}

function animate() {
    requestAnimationFrame(animate); 
    if(isGameOver) return; 

    const time = performance.now(); const dt = (time - lastTime) / 1000; lastTime = time;

    if (!controls.isLocked && !inShopZone) {
        renderer.render(scene, camera); 
        return; 
    }

    if (!inShopZone && hp < 100 && (time - lastActionTime > 2000)) {
        regenAccumulator += dt;
        if (regenAccumulator >= 1.0) { 
            hp = Math.min(100, hp + 1); 
            regenAccumulator = 0;
            updateUI();
        }
    } else {
        regenAccumulator = 0; 
    }

    barrier.children.forEach((wall, i) => { wall.material.emissiveIntensity = 0.8 + Math.sin(time * 0.003 + i * 1.7) * 0.6; });
    clouds.forEach(c => { 
        c.mesh.position.x += c.speedX * dt * 0.5; c.mesh.position.z += c.speedZ * dt * 0.5; 
        if(c.mesh.position.x > 300) c.mesh.position.x -= 600; if(c.mesh.position.x < -300) c.mesh.position.x += 600; 
        if(c.mesh.position.z > 300) c.mesh.position.z -= 600; if(c.mesh.position.z < -300) c.mesh.position.z += 600; 
    });

    renderer.render(scene, camera); 
    
    if(hp <= 0) {
        if(!isGameOver) {
            isGameOver = true;
            controls.unlock();
            document.getElementById('final-score').innerText = score;
            document.getElementById('game-over').style.display = 'flex';
        }
        return;
    }
    
    const distToShop = Math.hypot(playerPos.x - CONFIG.shopPos.x, playerPos.z - CONFIG.shopPos.z);
    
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
    
    const forward = new THREE.Vector3(0, 0, -1).applyQuaternion(camera.quaternion); forward.y = 0; forward.normalize();
    const right = new THREE.Vector3(1, 0, 0).applyQuaternion(camera.quaternion); right.y = 0; right.normalize();
    const moveSpeed = CONFIG.speed * dt; const moveVec = new THREE.Vector3();
    
    if (canMove) {
        if (moveForward) { moveVec.add(forward); lastActionTime = time; }
        if (moveBackward) { moveVec.sub(forward); lastActionTime = time; }
        if (moveRight) { moveVec.add(right); lastActionTime = time; }
        if (moveLeft) { moveVec.sub(right); lastActionTime = time; }
    }
    
    if(moveVec.length() > 0) { 
        moveVec.normalize().multiplyScalar(moveSpeed);
    }

    moveVec.addScaledVector(playerKnockback, dt);

    if(moveVec.length() > 0) {
        const nextPos = playerPos.clone().add(moveVec);
        let collision = false;
        for(let tree of treeColliders) {
            const dist = Math.hypot(nextPos.x - tree.x, nextPos.z - tree.z);
            if(dist < (tree.radius + 0.2)) { collision = true; break; }
        }
        if (!collision) {
             const distToKiosk = Math.hypot(nextPos.x - CONFIG.shopPos.x, nextPos.z - CONFIG.shopPos.z);
             if (distToKiosk < 3.5) collision = true; 
        }
        if(!collision) { playerPos.add(moveVec); }
    }

    playerPos.y += velocityY * dt; if (playerPos.y < 0) { playerPos.y = 0; velocityY = 0; canJump = true; }
    playerPos.x = THREE.MathUtils.clamp(playerPos.x, -CONFIG.playAreaHalf, CONFIG.playAreaHalf); 
    playerPos.z = THREE.MathUtils.clamp(playerPos.z, -CONFIG.playAreaHalf, CONFIG.playAreaHalf);
    playerContainer.position.copy(playerPos);

    if(isThirdPerson) {
        const camEuler = new THREE.Euler(0, 0, 0, 'YXZ'); camEuler.setFromQuaternion(camera.quaternion);
        playerContainer.rotation.y = camEuler.y;
        const camDir = new THREE.Vector3(0, 0, 1).applyQuaternion(camera.quaternion);
        const targetCamPos = playerPos.clone().add(new THREE.Vector3(0, CONFIG.camHeight3rd, 0)).add(camDir.multiplyScalar(CONFIG.camDist3rd));
        camera.position.copy(targetCamPos);

        const isMoving = moveVec.length() > 0.01;
        if(isMoving) { const t = time * 0.015; playerParts.lLeg.rotation.x = Math.sin(t); playerParts.rLeg.rotation.x = Math.sin(t + Math.PI); } 
        else { playerParts.lLeg.rotation.x = 0; playerParts.rLeg.rotation.x = 0; }

        const pose = weapons[weaponIdx].pose;
        let forward = new THREE.Vector3(0,0,-1); forward.applyQuaternion(playerContainer.quaternion); forward.normalize();
        let flatForward = new THREE.Vector3(forward.x, 0, forward.z); flatForward.normalize();
        let aimAngle = Math.atan2(forward.y, flatForward.length()); aimAngle = Math.max(-1.2, Math.min(1.2, aimAngle));
        const baseR = pose.rRot; const baseL = pose.lRot;
        const combinedR = new THREE.Euler(baseR.x - aimAngle, baseR.y, baseR.z, 'YXZ');
        const combinedL = new THREE.Euler(baseL.x - aimAngle, baseL.y, baseL.z, 'YXZ');
        playerParts.rArm.rotation.copy(combinedR); playerParts.lArm.rotation.copy(combinedL);

    } else {
        camera.position.copy(playerPos).add(new THREE.Vector3(0, CONFIG.camHeight, 0));
        playerContainer.rotation.y = camera.rotation.y;
    }

    if(currentFpsMesh && !isThirdPerson) {
        let defPos; const wM = currentFpsMesh.children[0];
        if(weaponIdx===1) defPos = new THREE.Vector3(0.2, -0.2, -0.4);
        else if(weaponIdx===2) defPos = new THREE.Vector3(0.2, -0.25, -0.4);
        else if(weaponIdx===3) defPos = new THREE.Vector3(0.25, -0.3, -0.5);
        else if(weaponIdx===4) defPos = new THREE.Vector3(0.25, -0.15, -0.2);
        else defPos = new THREE.Vector3(0.25, -0.25, -0.5);
        wM.position.z = THREE.MathUtils.lerp(wM.position.z, defPos.z, 0.1);
        wM.rotation.x = THREE.MathUtils.lerp(wM.rotation.x, 0, 0.1);
        const sway = Math.sin(time * 0.005) * 0.002; wM.position.y = THREE.MathUtils.lerp(wM.position.y, defPos.y + sway, 0.1);
    }

    for(let i = bullets.length - 1; i >= 0; i--) {
        const b = bullets[i]; b.position.addScaledVector(b.userData.vel, dt); b.userData.life -= dt;
        if(Math.abs(b.position.x) > CONFIG.playAreaHalf + 10 || Math.abs(b.position.z) > CONFIG.playAreaHalf + 10) { scene.remove(b); bullets.splice(i, 1); continue; }
        if (b.userData.type === 'explosive' && b.position.y < 0) { createExplosion(b.position, b.userData.aoe); scene.remove(b); bullets.splice(i, 1); continue; }
        if(b.userData.life <= 0) { scene.remove(b); bullets.splice(i, 1); }
    }
    for(let i = explosions.length - 1; i >= 0; i--) {
        const ex = explosions[i]; ex.userData.life -= dt; const scale = ex.userData.scale + (ex.userData.maxScale * 2 * dt); ex.scale.set(scale, scale, scale); ex.material.opacity = ex.userData.life * 2;
        if(ex.userData.life <= 0) { scene.remove(ex); explosions.splice(i, 1); }
    }

    spawnZombie();
    spawnCoin(); 

    for(let i = coins.length - 1; i >= 0; i--) {
        const c = coins[i];
        c.rotation.y += dt * 2; 
        if(playerPos.distanceTo(c.position) < 1.5) {
            money += CONFIG.coinValue;
            updateUI();
            scene.remove(c);
            coins.splice(i, 1);
        }
    }
    
    for(let i = zombies.length - 1; i >= 0; i--) {
        const z = zombies[i]; if (!z) continue;
        
        z.userData.velocityY -= CONFIG.gravity * dt;
        z.userData.velocity.multiplyScalar(0.9); 
        
        z.position.addScaledVector(z.userData.velocity, dt); 
        z.position.y += z.userData.velocityY * dt; 

        if (z.position.y < 0) {
            z.position.y = 0;
            z.userData.velocityY = 0;
        }

        z.userData.attackTimer -= dt;

        const realTarget = playerPos.clone(); 
        const dirToPlayer = new THREE.Vector3().subVectors(realTarget, z.position); 
        const dist = dirToPlayer.length(); 
        dirToPlayer.y = 0; 
        dirToPlayer.normalize();
        
        if(z.userData.hpSprite) { z.userData.hpSprite.visible = (dist < 20); }
        
        const distToShop = Math.hypot(z.position.x - CONFIG.shopPos.x, z.position.z - CONFIG.shopPos.z);
        
        if (distToShop < CONFIG.shopRadius + 0.5) {
            const pushDir = new THREE.Vector3().subVectors(z.position, CONFIG.shopPos).normalize();
            pushDir.y = 0;
            z.position.addScaledVector(pushDir, 5 * dt);
        } else {
            let shouldChase = false;

            if (z.userData.isProvoked) {
                if (dist < CONFIG.zombieProvokedRange) shouldChase = true;
                else z.userData.isProvoked = false; 
            } else {
                if (dist < CONFIG.zombieAggroRange) shouldChase = true;
            }

            if (shouldChase) {
                z.userData.wanderTimer = 0; 
                
                if (dist <= CONFIG.zombieAttackRange) {
                    const lookTarget = new THREE.Vector3(realTarget.x, z.position.y, realTarget.z);
                    z.lookAt(lookTarget);

                    if (z.userData.attackTimer <= 0) {
                        if(!inShopZone) {
                            hp -= z.userData.damage;
                            lastActionTime = time; 
                            updateUI();
                            document.getElementById('damage-overlay').style.opacity = 0.5; 
                            setTimeout(()=>document.getElementById('damage-overlay').style.opacity=0, 50);
                            
                            const knockDir = dirToPlayer.clone().multiplyScalar(20); 
                            knockDir.y = 0;
                            playerKnockback.copy(knockDir);
                            velocityY = 9; 
                            
                            z.userData.attackTimer = CONFIG.zombieAttackCooldown;
                        }
                    }
                    if (z.userData.attackTimer > CONFIG.zombieAttackCooldown - 0.3) {
                        z.userData.parts.rArm.rotation.x = -1.5 - Math.sin((CONFIG.zombieAttackCooldown - z.userData.attackTimer) * 20);
                    } else {
                        z.userData.parts.rArm.rotation.x = -1.5; 
                    }

                } else {
                    z.position.addScaledVector(dirToPlayer, z.userData.speed * dt); 
                    const lookTarget = new THREE.Vector3(realTarget.x, z.position.y, realTarget.z);
                    z.lookAt(lookTarget);

                    const t = time * 0.015 * (z.userData.speed / CONFIG.zombieBaseSpeed) + z.userData.offset; 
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
                    const dShop = Math.hypot(wx - CONFIG.shopPos.x, wz - CONFIG.shopPos.z);
                    if (dShop > CONFIG.safeZoneRadius && Math.abs(wx) < CONFIG.playAreaHalf && Math.abs(wz) < CONFIG.playAreaHalf) {
                        z.userData.wanderTarget.set(wx, 0, wz);
                    } else {
                        z.userData.wanderTarget.copy(z.position); 
                        z.userData.wanderTimer = 0.5; 
                    }
                }
                const dirToWander = new THREE.Vector3().subVectors(z.userData.wanderTarget, z.position);
                const distToWander = dirToWander.length();
                dirToWander.y = 0; 
                if (distToWander > 0.5) {
                    dirToWander.normalize();
                    z.position.addScaledVector(dirToWander, CONFIG.zombieWanderSpeed * dt);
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
        
        z.position.x = THREE.MathUtils.clamp(z.position.x, -CONFIG.playAreaHalf, CONFIG.playAreaHalf);
        z.position.z = THREE.MathUtils.clamp(z.position.z, -CONFIG.playAreaHalf, CONFIG.playAreaHalf);
        
        const box = new THREE.Box3().setFromObject(z);
        for(let j = bullets.length - 1; j >= 0; j--) {
            const b = bullets[j]; if(!b) continue;
            if(box.containsPoint(b.position)) {
                if (b.userData.type === 'explosive') { createExplosion(b.position, b.userData.aoe); scene.remove(b); bullets.splice(j, 1); continue; }
                
                z.userData.hp -= b.userData.damage; 
                z.userData.isProvoked = true; 
                
                // ВІДКИДАННЯ ЗОМБІ (НОВЕ - ПІДКИДАННЯ ВГОРУ)
                const knockbackForce = (b.userData.damage * CONFIG.zombieKnockbackFactor) / (z.scale.x * z.userData.knockbackResist); 
                const knockDir = b.userData.vel.clone().normalize().multiplyScalar(knockbackForce);
                
                z.userData.velocity.add(knockDir); // Горизонтальний поштовх
                
                // --- ЛІМІТ ВИСОТИ ---
                // Якщо зомбі вже високо, не підкидаємо вище, просто тримаємо
                if (z.position.y < CONFIG.zombieMaxAirY) {
                    z.userData.velocityY = 5.0 / z.userData.knockbackResist; // Підкидаємо
                } else {
                    z.userData.velocityY = 2.0; // Легкий поштовх, щоб не падав (жонглювання)
                }

                scene.remove(b); bullets.splice(j, 1); 
                Utils.updateHealthSprite(z.userData.hpSprite, z.userData.hp);
                
                z.children.forEach(c => { 
                    if(c.isGroup) c.children.forEach(gc => { if(gc.isMesh && gc.material.emissive) gc.material.emissive.setHex(0xff0000); }); 
                    else if(c.isMesh && c.material.emissive) c.material.emissive.setHex(0xff0000); 
                });
                
                setTimeout(() => { if(z) z.children.forEach(c => { 
                    if(c.isGroup) c.children.forEach(gc => { if(gc.isMesh && gc.material.emissive) gc.material.emissive.setHex(0x000000); });
                    else if(c.isMesh && c.material.emissive) c.material.emissive.setHex(0x000000); 
                }); }, 100);

                if(z.userData.hp <= 0) { 
                    scene.remove(z); zombies.splice(i, 1); 
                    score++; money += z.userData.reward; 
                    updateUI(); break; 
                }
            }
        }
    }
}