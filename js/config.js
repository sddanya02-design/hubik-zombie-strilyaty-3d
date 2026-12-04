import * as THREE from 'three';

export const CONFIG = {
    speed: 15.0,
    camHeight: 1.7,
    camHeight3rd: 2.5,
    camDist3rd: 4.5,
    gravity: 40.0,
    jumpForce: 15.0,
    playAreaHalf: 98,

    // --- Налаштування Зомбі ---
    zombieBaseSpeed: 4.0,
    zombieWanderSpeed: 2.0,
    zombieSpawnChance: 0.01,
    zombieMinSpawnDist: 40.0,
    zombieBaseReward: 15,

    // AI (Агресія)
    zombieAggroRange: 40.0,
    zombieProvokedRange: 80.0,
    zombieAttackRange: 2.5,
    zombieAttackCooldown: 1.5,

    // --- Налаштування магазину ---
    shopPos: new THREE.Vector3(-80, 0, -80),
    shopRadius: 10.0,
    safeZoneRadius: 45.0,

    // --- Фізика відкидання ---
    playerKnockbackResist: 2.0,
    zombieKnockbackFactor: 0.4,
    zombieMaxAirY: 3.5,

    coinSpawnChance: 0.002,
    coinValue: 50
};

export const weapons = {
    1: { name: "GLOCK 17", price: 0, color: 0xffff00, delay: 350, damage: 25, speed: 80, spread: 0.01, count: 1, type: 'standard', 
         pose: { rRot: new THREE.Euler(1.5, 0.1, 0), lRot: new THREE.Euler(1.5, -0.5, 0) } }, 
    2: { name: "SHOTGUN", price: 1200, color: 0xff0000, delay: 800, damage: 15, speed: 70, spread: 0.15, count: 6, type: 'standard',
         pose: { rRot: new THREE.Euler(1.5, -0.2, 0), lRot: new THREE.Euler(1.5, -0.6, -0.3) } }, 
    3: { name: "MINIGUN", price: 4500, color: 0xaa00ff, delay: 50, damage: 8, speed: 90, spread: 0.08, count: 1, type: 'standard',
         pose: { rRot: new THREE.Euler(1.5, 0, 0), lRot: new THREE.Euler(1.3, -0.5, 0) } }, 
    4: { name: "BAZOOKA", price: 8000, color: 0x222222, delay: 1500, damage: 150, speed: 35, spread: 0.0, count: 1, type: 'explosive', aoe: 10.0,
         pose: { rRot: new THREE.Euler(1.57, 0, 0), lRot: new THREE.Euler(1.2, -0.5, 0) } }, 
    5: { name: "AK-47", price: 2500, color: 0xffaa00, delay: 150, damage: 22, speed: 100, spread: 0.03, count: 1, type: 'standard',
         pose: { rRot: new THREE.Euler(1.5, -0.3, 0), lRot: new THREE.Euler(1.5, -0.8, -0.2) } } 
};

export const tpsOffsets = {
    1: { pos: new THREE.Vector3(-0.05, -0.65, -0.15), rot: new THREE.Euler(Math.PI/2, Math.PI - 0.2, Math.PI) },
    2: { pos: new THREE.Vector3(-0.09, -1.05, -0.15), rot: new THREE.Euler(Math.PI/2, Math.PI - 0.2, Math.PI) },
    3: { pos: new THREE.Vector3(0, -0.5, 0.1), rot: new THREE.Euler(Math.PI/2, Math.PI - 0.2, Math.PI) },
    4: { pos: new THREE.Vector3(0, -0.65, -0.25), rot: new THREE.Euler(Math.PI/2, Math.PI - 0.1, Math.PI) },
    5: { pos: new THREE.Vector3(-0.05, -0.7, -0.15), rot: new THREE.Euler(Math.PI/2, Math.PI - 0.2, Math.PI) }
};