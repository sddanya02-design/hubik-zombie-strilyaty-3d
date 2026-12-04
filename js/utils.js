import * as THREE from 'three';

// --- ЗБРОЯ ---
export function createWeaponMesh(idx) {
    const metalMat = new THREE.MeshStandardMaterial({ color: 0x333333, roughness: 0.3, metalness: 0.8 });
    const woodMat = new THREE.MeshStandardMaterial({ color: 0x8b4513, roughness: 0.8 });
    const greyMat = new THREE.MeshStandardMaterial({ color: 0x666666, roughness: 0.5 });
    const blackMat = new THREE.MeshStandardMaterial({ color: 0x111111, roughness: 0.5 });
    const group = new THREE.Group();
    
    const muzzle = new THREE.Object3D();
    muzzle.name = 'muzzle';

    if (idx === 1) { // GLOCK
        group.add(new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.06, 0.25), metalMat));
        const handle = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.12, 0.07), blackMat); handle.position.set(0, -0.08, 0.05); handle.rotation.x = 0.2; group.add(handle);
        const guard = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.01, 0.08), blackMat); guard.position.set(0, -0.06, -0.05); group.add(guard);
        muzzle.position.set(0, 0, -0.15);
    } 
    else if (idx === 2) { // SHOTGUN
        const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.8), metalMat); barrel.rotation.x = -Math.PI/2;
        const pump = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.25), woodMat); pump.rotation.x = -Math.PI/2; pump.position.z = 0.2;
        const body = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.1, 0.2), metalMat); body.position.z = 0.45;
        const stock = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.12, 0.35), woodMat); stock.position.z = 0.7;
        group.add(barrel, pump, body, stock);
        muzzle.position.set(0, 0, -0.45);
    }
    else if (idx === 3) { // MINIGUN
        const mainBody = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 0.5), greyMat); mainBody.rotation.x = -Math.PI/2;
        const barrelsGroup = new THREE.Group();
        for(let i = 0; i < 6; i++) { 
            const b = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 0.8), metalMat); 
            b.rotation.x = -Math.PI/2; 
            b.position.set(Math.cos(i * Math.PI / 3) * 0.06, Math.sin(i * Math.PI / 3) * 0.06, -0.4); 
            barrelsGroup.add(b); 
        }
        const handleTop = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.3), blackMat); handleTop.rotation.z = Math.PI/2; handleTop.position.set(0, 0.15, 0);
        group.add(mainBody, barrelsGroup, handleTop);
        muzzle.position.set(0, 0, -0.85);
    }
    else if (idx === 4) { // BAZOOKA
        const tube = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 1.4, 16), new THREE.MeshStandardMaterial({color: 0x2e3b2e})); tube.rotation.x = -Math.PI/2;
        const end = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.08, 0.2, 16), blackMat); end.rotation.x = -Math.PI/2; end.position.z = -0.7;
        const sight = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.1, 0.05), blackMat); sight.position.set(0.08, 0.05, -0.4);
        const grip = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.15, 0.05), blackMat); grip.position.set(0, -0.15, 0.2); grip.rotation.x = 0.2;
        group.add(tube, end, sight, grip);
        muzzle.position.set(0, 0, -0.8);
    }
    else if (idx === 5) { // AK-47
        const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 0.7), metalMat); barrel.rotation.x = -Math.PI/2; barrel.position.z = -0.3;
        const body = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.08, 0.3), metalMat);
        const stock = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.1, 0.3), woodMat); stock.position.z = 0.3;
        const mag = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.2, 0.08), new THREE.MeshStandardMaterial({color: 0x442200})); mag.position.set(0, -0.1, -0.1); mag.rotation.x = 0.3;
        const grip = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.12, 0.06), woodMat); grip.position.set(0, -0.1, 0.1); grip.rotation.x = 0.2;
        group.add(barrel, body, stock, mag, grip);
        muzzle.position.set(0, 0, -0.7);
    }
    
    group.add(muzzle);
    return group;
}

// --- РУКИ ДЛЯ FPS ---
export function createFPSHands() {
    const handMat = new THREE.MeshLambertMaterial({ color: 0xffccaa });
    const group = new THREE.Group();
    const lHand = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.08, 0.2), handMat); lHand.position.set(-0.15, -0.1, 0.1); lHand.rotation.y = -0.2;
    const rHand = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.08, 0.2), handMat); rHand.position.set(0.15, -0.1, 0.1); rHand.rotation.y = 0.2;
    group.add(lHand, rHand);
    return group;
}

// --- СПРАЙТИ ЗДОРОВ'Я ---
export function createHealthSprite(hpValue) {
    const canvas = document.createElement('canvas'); canvas.width = 128; canvas.height = 32;
    const ctx = canvas.getContext('2d'); ctx.fillStyle = '#555'; ctx.fillRect(0, 10, 128, 12);
    const pct = Math.max(0, hpValue / 100); if(pct > 0.5) ctx.fillStyle = '#0f0'; else if(pct > 0.25) ctx.fillStyle = '#ff0'; else ctx.fillStyle = '#f00';
    ctx.fillRect(2, 12, 124 * pct, 8); ctx.fillStyle = '#fff'; ctx.font = 'bold 20px Arial'; ctx.textAlign = 'center'; ctx.fillText(Math.ceil(hpValue), 64, 20);
    const tex = new THREE.CanvasTexture(canvas); const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex })); sprite.scale.set(2, 0.5, 1); sprite.position.y = 2.4;
    return sprite;
}

export function updateHealthSprite(sprite, hpValue) {
    if(!sprite) return;
    const ctx = sprite.material.map.image.getContext('2d'); ctx.clearRect(0, 0, 128, 32);
    ctx.fillStyle = 'rgba(0,0,0,0.5)'; ctx.fillRect(0, 8, 128, 16);
    const pct = Math.max(0, hpValue / sprite.parent.userData.maxHp); 
    if(pct > 0.5) ctx.fillStyle = '#0f0'; else if(pct > 0.2) ctx.fillStyle = '#ff0'; else ctx.fillStyle = '#f00';
    ctx.fillRect(2, 10, 124 * pct, 12); ctx.fillStyle = '#fff'; ctx.font = 'bold 24px Arial'; ctx.textAlign = 'center'; ctx.fillText(Math.ceil(hpValue), 64, 25);
    sprite.material.map.needsUpdate = true;
}

// --- МОДЕЛЬ ЗОМБІ (З ПРАВОЮ РУКОЮ ДЛЯ АНІМАЦІЇ) ---
export function createZombieModel() {
    const matSkin = new THREE.MeshLambertMaterial({ color: 0x558855 }); 
    const matClothes = new THREE.MeshLambertMaterial({ color: 0x333333 }); 
    const group = new THREE.Group(); 
    
    const body = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.8, 0.3), matClothes); body.position.y = 1.2; group.add(body); 
    const head = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.4, 0.4), matSkin); head.position.y = 1.8; group.add(head); 
    
    const lArm = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.7, 0.2), matSkin); lArm.position.set(-0.4, 1.4, 0.3); lArm.rotation.x = -1.5; group.add(lArm); 
    
    // ПРАВА РУКА В ГРУПІ
    const rArmGroup = new THREE.Group();
    rArmGroup.position.set(0.4, 1.4, 0.3);
    const rArmMesh = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.7, 0.2), matSkin);
    rArmMesh.position.y = -0.35; 
    rArmGroup.add(rArmMesh);
    rArmGroup.rotation.x = -1.5; 
    group.add(rArmGroup); 
    
    const lLeg = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.8, 0.2), matClothes); lLeg.position.set(-0.2, 0.4, 0); group.add(lLeg); 
    const rLeg = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.8, 0.2), matClothes); rLeg.position.set(0.2, 0.4, 0); group.add(rLeg); 
    
    return { mesh: group, parts: { lLeg, rLeg, rArm: rArmGroup }, materials: { skin: matSkin, clothes: matClothes } }; 
}

// --- МОДЕЛЬ ГРАВЦЯ ---
export function createPlayerModel() {
     const matSkin = new THREE.MeshLambertMaterial({ color: 0xffccaa }); const matClothes = new THREE.MeshLambertMaterial({ color: 0x0044ff });
     const group = new THREE.Group();
     const body = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.8, 0.3), matClothes); body.position.y = 0.8; group.add(body);
     const head = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.4, 0.4), matSkin); head.position.y = 1.4; group.add(head);
     const lArmGroup = new THREE.Group(); lArmGroup.position.set(-0.4, 1.0, 0);
     lArmGroup.rotation.order = 'YXZ';
     const lArmMesh = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.7, 0.2), matSkin); lArmMesh.position.y = -0.35; lArmGroup.add(lArmMesh); group.add(lArmGroup);
     const rArmGroup = new THREE.Group(); rArmGroup.position.set(0.4, 1.0, 0);
     rArmGroup.rotation.order = 'YXZ';
     const rArmMesh = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.7, 0.2), matSkin); rArmMesh.position.y = -0.35; rArmGroup.add(rArmMesh); group.add(rArmGroup);
     const lLeg = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.8, 0.2), matClothes); lLeg.position.set(-0.2, 0, 0); group.add(lLeg);
     const rLeg = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.8, 0.2), matClothes); rLeg.position.set(0.2, 0, 0); group.add(rLeg);
     group.children.forEach(c => c.position.y += 0.4);
     return { mesh: group, parts: { lLeg, rLeg, lArm: lArmGroup, rArm: rArmGroup } };
}

// --- БАР'ЄР ---
export function createBarrier() {
    const mat = new THREE.MeshStandardMaterial({ color: 0x00ffff, emissive: 0x0088ff, emissiveIntensity: 1.0, transparent: true, opacity: 0.65, side: THREE.DoubleSide });
    const group = new THREE.Group(); const size = 200, height = 35, thick = 5;
    const walls = [ new THREE.Vector3(0, height/2, -size/2 - thick/2), new THREE.Vector3(0, height/2, size/2 + thick/2), new THREE.Vector3(-size/2 - thick/2, height/2, 0), new THREE.Vector3(size/2 + thick/2, height/2, 0) ];
    walls.forEach(pos => { const geo = pos.z === 0 ? new THREE.BoxGeometry(thick, height, size + thick*2) : new THREE.BoxGeometry(size + thick*2, height, thick); const mesh = new THREE.Mesh(geo, mat); mesh.position.copy(pos); group.add(mesh); });
    return group;
}

// --- ХМАРИ ---
export function generateClouds(scene) {
    const mat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.8, depthWrite: false, fog: false, side: THREE.DoubleSide });
    const cloudPositions = [];
    const clouds = [];
    for(let i = 0; i < 30; i++) {
        let attempts = 0; let valid = false; let x, z, size;
        while(!valid && attempts < 100) {
            attempts++; x = (Math.random() - 0.5) * 500; z = (Math.random() - 0.5) * 500; size = 40 + Math.random() * 60; valid = true;
            for(let cp of cloudPositions) { if(Math.hypot(x - cp.x, z - cp.z) < (size/2 + cp.size/2 + 10)) { valid = false; break; } }
        }
        if(valid) {
            const geo = new THREE.PlaneGeometry(size, size * 0.7); const cloud = new THREE.Mesh(geo, mat);
            cloud.position.set(x, 60 + Math.random() * 40, z); cloud.rotation.x = -Math.PI / 2; cloud.rotation.z = Math.random() * Math.PI;
            scene.add(cloud); cloudPositions.push({x, z, size});
            clouds.push({ mesh: cloud, speedX: 0.5 + Math.random() * 1.5, speedZ: (Math.random() - 0.5) * 0.5 });
        }
    }
    return clouds;
}

// --- РОСЛИННІСТЬ ---
export function createVegetation(scene, areaSize) {
    const treeColliders = [];
    const dummy = new THREE.Object3D();

    const grassClumps = 3000;
    const grassGeo = new THREE.ConeGeometry(0.08, 0.7, 3);
    grassGeo.translate(0, 0.35, 0);
    const grassMat = new THREE.MeshLambertMaterial({ color: 0x44aa44 });

    const blade1 = new THREE.InstancedMesh(grassGeo, grassMat, grassClumps);
    const blade2 = new THREE.InstancedMesh(grassGeo, grassMat, grassClumps);
    const blade3 = new THREE.InstancedMesh(grassGeo, grassMat, grassClumps);

    for (let i = 0; i < grassClumps; i++) {
        const x = (Math.random() - 0.5) * areaSize;
        const z = (Math.random() - 0.5) * areaSize;
        const scale = 0.6 + Math.random() * 0.6;
        
        dummy.position.set(x, 0, z);
        dummy.rotation.set(Math.random()*0.2, Math.random()*Math.PI, Math.random()*0.2);
        dummy.scale.set(scale, scale, scale);
        dummy.updateMatrix();
        blade1.setMatrixAt(i, dummy.matrix);

        dummy.position.set(x + 0.1, 0, z + 0.1);
        dummy.rotation.set(0.3, Math.random()*Math.PI, 0.3);
        dummy.scale.set(scale*0.9, scale*0.9, scale*0.9);
        dummy.updateMatrix();
        blade2.setMatrixAt(i, dummy.matrix);

        dummy.position.set(x - 0.1, 0, z - 0.05);
        dummy.rotation.set(-0.3, Math.random()*Math.PI, -0.3);
        dummy.scale.set(scale*0.8, scale*0.8, scale*0.8);
        dummy.updateMatrix();
        blade3.setMatrixAt(i, dummy.matrix);
    }
    scene.add(blade1); scene.add(blade2); scene.add(blade3);

    const flowerCount = 200;
    const stemGeo = new THREE.CylinderGeometry(0.02, 0.02, 0.6, 4); stemGeo.translate(0, 0.3, 0);
    const stemMat = new THREE.MeshLambertMaterial({ color: 0x228822 });
    const stemMesh = new THREE.InstancedMesh(stemGeo, stemMat, flowerCount);

    const flowerHeadGeo = new THREE.DodecahedronGeometry(0.12); flowerHeadGeo.translate(0, 0.6, 0);
    const colors = [0xff0000, 0xffff00, 0xaa00ff, 0x00ffff, 0xffaabb];
    const headMeshes = [];
    colors.forEach(c => { headMeshes.push(new THREE.InstancedMesh(flowerHeadGeo, new THREE.MeshLambertMaterial({color: c}), Math.ceil(flowerCount/colors.length))); });

    let colorIdx = 0;
    let headCounter = 0;

    for (let i = 0; i < flowerCount; i++) {
        const x = (Math.random() - 0.5) * areaSize;
        const z = (Math.random() - 0.5) * areaSize;
        const scale = 0.8 + Math.random() * 0.4;

        dummy.position.set(x, 0, z);
        dummy.rotation.set(0, Math.random()*Math.PI, 0);
        dummy.scale.set(scale, scale, scale);
        dummy.updateMatrix();
        stemMesh.setMatrixAt(i, dummy.matrix);

        const currentHeadMesh = headMeshes[colorIdx];
        currentHeadMesh.setMatrixAt(headCounter, dummy.matrix);
        headCounter++;
        if(headCounter >= currentHeadMesh.count) {
            scene.add(currentHeadMesh);
            colorIdx++;
            headCounter = 0;
        }
    }
    scene.add(stemMesh);
    headMeshes.forEach(mesh => { if(mesh.parent !== scene) scene.add(mesh); });

    const treeCount = 80;
    const trunkMat = new THREE.MeshStandardMaterial({ color: 0x5d4037, roughness: 0.9 });
    const pineLeavesMat = new THREE.MeshStandardMaterial({ color: 0x1a472a, roughness: 0.8 });
    const oakLeavesMat = new THREE.MeshStandardMaterial({ color: 0x4caf50, roughness: 0.8 });

    const pineTrunkGeo = new THREE.CylinderGeometry(0.3, 0.5, 2, 6); pineTrunkGeo.translate(0, 1, 0);
    const pineLeavesGeo = new THREE.ConeGeometry(2.2, 5.5, 8); pineLeavesGeo.translate(0, 4.5, 0);
    const oakTrunkGeo = new THREE.CylinderGeometry(0.5, 0.7, 2.5, 8); oakTrunkGeo.translate(0, 1.25, 0);
    const oakLeavesGeo = new THREE.IcosahedronGeometry(2.5, 0); oakLeavesGeo.translate(0, 3.5, 0);

    const pineTrunks = new THREE.InstancedMesh(pineTrunkGeo, trunkMat, treeCount);
    const pineLeaves = new THREE.InstancedMesh(pineLeavesGeo, pineLeavesMat, treeCount);
    const oakTrunks = new THREE.InstancedMesh(oakTrunkGeo, trunkMat, treeCount);
    const oakLeaves = new THREE.InstancedMesh(oakLeavesGeo, oakLeavesMat, treeCount);

    let pineIdx = 0;
    let oakIdx = 0;

    for (let i = 0; i < treeCount; i++) {
        let x, z;
        let validPosition = false;
        let attempts = 0;

        while (!validPosition && attempts < 100) {
            attempts++;
            x = (Math.random() - 0.5) * areaSize;
            z = (Math.random() - 0.5) * areaSize;

            if (Math.hypot(x, z) < 15) continue;

            let overlap = false;
            for (const otherTree of treeColliders) {
                if (Math.hypot(x - otherTree.x, z - otherTree.z) < 6.0) {
                    overlap = true;
                    break;
                }
            }
            if (!overlap) validPosition = true;
        }
        
        const isOak = Math.random() > 0.6;
        const scale = 0.8 + Math.random() * 0.7;

        if (validPosition) {
            dummy.position.set(x, 0, z);
            dummy.rotation.set(0, Math.random() * Math.PI, 0);
            dummy.scale.set(scale, scale, scale);
            dummy.updateMatrix();
            
            if (isOak) {
                treeColliders.push({ x: x, z: z, radius: 0.4 * scale }); 
            } else {
                treeColliders.push({ x: x, z: z, radius: 0.25 * scale });
            }
        } else {
            dummy.position.set(0, -500, 0);
            dummy.scale.set(0, 0, 0);
            dummy.updateMatrix();
        }

        if (isOak) {
            oakTrunks.setMatrixAt(oakIdx, dummy.matrix);
            oakLeaves.setMatrixAt(oakIdx, dummy.matrix);
            oakIdx++;
        } else {
            pineTrunks.setMatrixAt(pineIdx, dummy.matrix);
            pineLeaves.setMatrixAt(pineIdx, dummy.matrix);
            pineIdx++;
        }
    }

    dummy.position.set(0, -1000, 0);
    dummy.scale.set(0, 0, 0);
    dummy.updateMatrix();

    for (let i = oakIdx; i < treeCount; i++) {
        oakTrunks.setMatrixAt(i, dummy.matrix);
        oakLeaves.setMatrixAt(i, dummy.matrix);
    }
    for (let i = pineIdx; i < treeCount; i++) {
        pineTrunks.setMatrixAt(i, dummy.matrix);
        pineLeaves.setMatrixAt(i, dummy.matrix);
    }

    scene.add(pineTrunks); scene.add(pineLeaves); scene.add(oakTrunks); scene.add(oakLeaves);

    return treeColliders;
}

// --- МАГАЗИН ---
export function createShop(radius) {
    const group = new THREE.Group();
    const kioskGroup = new THREE.Group();
    
    // Основа (висота 5, центр Y=2.5, верх Y=5)
    const baseGeo = new THREE.BoxGeometry(7, 5, 6);
    const baseMat = new THREE.MeshStandardMaterial({ color: 0x8b4513, roughness: 0.8 }); 
    const base = new THREE.Mesh(baseGeo, baseMat);
    base.position.y = 2.5;
    kioskGroup.add(base);

    // Дах (нижній край на Y=5)
    const roofGeo = new THREE.ConeGeometry(6, 3, 4);
    const roofMat = new THREE.MeshStandardMaterial({ color: 0x222222 });
    const roof = new THREE.Mesh(roofGeo, roofMat);
    roof.position.y = 6.5; 
    roof.rotation.y = Math.PI / 4;
    kioskGroup.add(roof);

    // Вікно видачі (Y=2, висота 2, верхня грань = 3.0)
    const windowGeo = new THREE.BoxGeometry(5, 2, 0.5);
    const windowMat = new THREE.MeshStandardMaterial({ color: 0x111111, metalness: 0.8 });
    const windowMesh = new THREE.Mesh(windowGeo, windowMat);
    windowMesh.position.set(0, 2, 3); 
    kioskGroup.add(windowMesh);
    
    // Вивіска
    const canvas = document.createElement('canvas'); canvas.width = 256; canvas.height = 64;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#000'; ctx.fillRect(0,0,256,64);
    ctx.fillStyle = '#0f0'; ctx.font = 'bold 40px Arial'; ctx.textAlign = 'center'; ctx.fillText('SHOP', 128, 45);
    const signTex = new THREE.CanvasTexture(canvas);
    
    const sign = new THREE.Mesh(new THREE.BoxGeometry(4, 1, 0.1), new THREE.MeshBasicMaterial({ map: signTex }));
    sign.position.set(0, 4, 3.1); 
    kioskGroup.add(sign);

    group.add(kioskGroup);

    // Червоний бар'єр
    const barrierGeo = new THREE.CylinderGeometry(radius, radius, 10, 32, 1, true);
    const barrierMat = new THREE.MeshBasicMaterial({ 
        color: 0xff0000, transparent: true, opacity: 0.2, 
        side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending
    });
    const barrier = new THREE.Mesh(barrierGeo, barrierMat);
    barrier.position.y = 5;
    group.add(barrier);

    const ringGeo = new THREE.RingGeometry(radius - 0.3, radius, 32);
    const ringMat = new THREE.MeshBasicMaterial({ color: 0xff0000, side: THREE.DoubleSide });
    const ring = new THREE.Mesh(ringGeo, ringMat);
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.05;
    group.add(ring);

    return group;
}

export function createCoin() {
    const geo = new THREE.CylinderGeometry(0.4, 0.4, 0.1, 16);
    geo.rotateX(Math.PI / 2);

    const mat = new THREE.MeshStandardMaterial({
        color: 0xffd700,
        metalness: 1.0,
        roughness: 0.3,
        emissive: 0xaa8800,
        emissiveIntensity: 0.2
    });

    const coin = new THREE.Mesh(geo, mat);
    coin.position.y = 1.0;
    return coin;
}