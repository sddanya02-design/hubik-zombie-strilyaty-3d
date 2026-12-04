import * as THREE from "three";
import { CONFIG } from "./config.js";

export function createWeaponMesh(idx) {
  const metalMat = new THREE.MeshStandardMaterial({
    color: 0x2a2a2a,
    roughness: 0.25,
    metalness: 0.95,
  });
  const metalLightMat = new THREE.MeshStandardMaterial({
    color: 0x555555,
    roughness: 0.3,
    metalness: 0.85,
  });
  const woodMat = new THREE.MeshStandardMaterial({
    color: 0x7b3f00,
    roughness: 0.85,
  });
  const woodDarkMat = new THREE.MeshStandardMaterial({
    color: 0x5c2e00,
    roughness: 0.9,
  });
  const blackMat = new THREE.MeshStandardMaterial({
    color: 0x0d0d0d,
    roughness: 0.5,
  });
  const glassMat = new THREE.MeshStandardMaterial({
    color: 0x334466,
    roughness: 0.05,
    metalness: 0.1,
    transparent: true,
    opacity: 0.7,
  });
  const group = new THREE.Group();

  const muzzle = new THREE.Object3D();
  muzzle.name = "muzzle";

  if (idx === 1) {
    const slide = new THREE.Mesh(
      new THREE.BoxGeometry(0.055, 0.065, 0.28),
      metalMat,
    );
    slide.position.set(0, 0.01, 0);
    group.add(slide);

    const slideRail = new THREE.Mesh(
      new THREE.BoxGeometry(0.065, 0.015, 0.22),
      metalLightMat,
    );
    slideRail.position.set(0, -0.025, 0.01);
    group.add(slideRail);

    const barrel = new THREE.Mesh(
      new THREE.CylinderGeometry(0.012, 0.012, 0.18, 8),
      metalLightMat,
    );
    barrel.rotation.x = -Math.PI / 2;
    barrel.position.set(0, 0.005, -0.07);
    group.add(barrel);

    const handle = new THREE.Mesh(
      new THREE.BoxGeometry(0.052, 0.115, 0.075),
      blackMat,
    );
    handle.position.set(0, -0.082, 0.08);
    handle.rotation.x = 0.15;
    group.add(handle);

    const triggerGuard = new THREE.Mesh(
      new THREE.TorusGeometry(0.022, 0.006, 6, 10, Math.PI),
      blackMat,
    );
    triggerGuard.position.set(0, -0.03, 0.04);
    triggerGuard.rotation.z = Math.PI;
    group.add(triggerGuard);

    const trigger = new THREE.Mesh(
      new THREE.BoxGeometry(0.008, 0.022, 0.01),
      metalLightMat,
    );
    trigger.position.set(0, -0.038, 0.03);
    group.add(trigger);

    const frontSight = new THREE.Mesh(
      new THREE.BoxGeometry(0.005, 0.012, 0.005),
      metalLightMat,
    );
    frontSight.position.set(0, 0.038, -0.13);
    group.add(frontSight);

    const rearSight = new THREE.Mesh(
      new THREE.BoxGeometry(0.025, 0.01, 0.005),
      metalLightMat,
    );
    rearSight.position.set(0, 0.038, 0.12);
    group.add(rearSight);

    muzzle.position.set(0, 0.005, -0.15);
  } else if (idx === 2) {
    const barrel = new THREE.Mesh(
      new THREE.CylinderGeometry(0.028, 0.028, 0.85, 10),
      metalMat,
    );
    barrel.rotation.x = -Math.PI / 2;
    barrel.position.z = -0.02;
    group.add(barrel);

    const barrel2 = new THREE.Mesh(
      new THREE.CylinderGeometry(0.028, 0.028, 0.85, 10),
      metalMat,
    );
    barrel2.rotation.x = -Math.PI / 2;
    barrel2.position.set(0.04, 0, -0.02);
    group.add(barrel2);

    const ribTop = new THREE.Mesh(
      new THREE.BoxGeometry(0.005, 0.005, 0.8),
      metalLightMat,
    );
    ribTop.position.set(0.02, 0.03, -0.02);
    group.add(ribTop);

    const pump = new THREE.Mesh(
      new THREE.CylinderGeometry(0.042, 0.042, 0.22, 8),
      woodMat,
    );
    pump.rotation.x = -Math.PI / 2;
    pump.position.set(0.02, 0, 0.2);
    group.add(pump);

    const pumpGroove = new THREE.Mesh(
      new THREE.BoxGeometry(0.095, 0.006, 0.2),
      woodDarkMat,
    );
    pumpGroove.position.set(0.02, -0.035, 0.2);
    group.add(pumpGroove);

    const body = new THREE.Mesh(
      new THREE.BoxGeometry(0.1, 0.095, 0.22),
      metalMat,
    );
    body.position.set(0.02, 0, 0.45);
    group.add(body);

    const receiver = new THREE.Mesh(
      new THREE.BoxGeometry(0.085, 0.04, 0.12),
      metalLightMat,
    );
    receiver.position.set(0.02, -0.04, 0.45);
    group.add(receiver);

    const stock = new THREE.Mesh(
      new THREE.BoxGeometry(0.065, 0.12, 0.35),
      woodMat,
    );
    stock.position.set(0.02, 0.005, 0.72);
    group.add(stock);

    const stockButt = new THREE.Mesh(
      new THREE.BoxGeometry(0.065, 0.13, 0.02),
      woodDarkMat,
    );
    stockButt.position.set(0.02, 0.005, 0.895);
    group.add(stockButt);

    const frontBead = new THREE.Mesh(
      new THREE.SphereGeometry(0.007, 6, 6),
      metalLightMat,
    );
    frontBead.position.set(0.02, 0.035, -0.44);
    group.add(frontBead);

    muzzle.position.set(0.02, 0, -0.45);
  } else if (idx === 3) {
    const mainBody = new THREE.Mesh(
      new THREE.CylinderGeometry(0.13, 0.13, 0.55, 12),
      metalMat,
    );
    mainBody.rotation.x = -Math.PI / 2;
    group.add(mainBody);

    const backPlate = new THREE.Mesh(
      new THREE.CylinderGeometry(0.14, 0.14, 0.06, 12),
      blackMat,
    );
    backPlate.rotation.x = -Math.PI / 2;
    backPlate.position.z = 0.3;
    group.add(backPlate);

    const frontRing = new THREE.Mesh(
      new THREE.CylinderGeometry(0.14, 0.14, 0.04, 12),
      metalLightMat,
    );
    frontRing.rotation.x = -Math.PI / 2;
    frontRing.position.z = -0.31;
    group.add(frontRing);

    const barrelsGroup = new THREE.Group();
    for (let i = 0; i < 6; i++) {
      const angle = (i * Math.PI) / 3;
      const cx = Math.cos(angle) * 0.065;
      const cy = Math.sin(angle) * 0.065;
      const b = new THREE.Mesh(
        new THREE.CylinderGeometry(0.016, 0.016, 0.85, 7),
        metalMat,
      );
      b.rotation.x = -Math.PI / 2;
      b.position.set(cx, cy, -0.42);
      barrelsGroup.add(b);
      const bTip = new THREE.Mesh(
        new THREE.CylinderGeometry(0.014, 0.016, 0.04, 7),
        metalLightMat,
      );
      bTip.rotation.x = -Math.PI / 2;
      bTip.position.set(cx, cy, -0.86);
      barrelsGroup.add(bTip);
    }
    group.add(barrelsGroup);

    const handleTop = new THREE.Mesh(
      new THREE.CylinderGeometry(0.022, 0.022, 0.35, 8),
      blackMat,
    );
    handleTop.rotation.z = Math.PI / 2;
    handleTop.position.set(0, 0.18, 0);
    group.add(handleTop);

    const handleGrip = new THREE.Mesh(
      new THREE.BoxGeometry(0.055, 0.14, 0.06),
      blackMat,
    );
    handleGrip.position.set(0, -0.2, 0.1);
    group.add(handleGrip);

    const ammoBox = new THREE.Mesh(
      new THREE.BoxGeometry(0.18, 0.12, 0.14),
      metalMat,
    );
    ammoBox.position.set(0.2, -0.07, 0.1);
    group.add(ammoBox);

    muzzle.position.set(0, 0, -0.9);
  } else if (idx === 4) {
    const barrel = new THREE.Mesh(
      new THREE.CylinderGeometry(0.014, 0.014, 0.68, 8),
      metalMat,
    );
    barrel.rotation.x = -Math.PI / 2;
    barrel.position.z = -0.28;
    group.add(barrel);

    const muzzleBrake = new THREE.Mesh(
      new THREE.CylinderGeometry(0.02, 0.018, 0.06, 8),
      metalLightMat,
    );
    muzzleBrake.rotation.x = -Math.PI / 2;
    muzzleBrake.position.z = -0.64;
    group.add(muzzleBrake);

    const gasBlock = new THREE.Mesh(
      new THREE.BoxGeometry(0.035, 0.03, 0.06),
      metalMat,
    );
    gasBlock.position.set(0, 0.02, -0.28);
    group.add(gasBlock);

    const gasTube = new THREE.Mesh(
      new THREE.CylinderGeometry(0.008, 0.008, 0.45, 6),
      metalMat,
    );
    gasTube.rotation.x = -Math.PI / 2;
    gasTube.position.set(0, 0.05, -0.05);
    group.add(gasTube);

    const receiver = new THREE.Mesh(
      new THREE.BoxGeometry(0.07, 0.075, 0.32),
      metalMat,
    );
    receiver.position.set(0, 0, 0.02);
    group.add(receiver);

    const receiverCover = new THREE.Mesh(
      new THREE.BoxGeometry(0.065, 0.01, 0.28),
      metalLightMat,
    );
    receiverCover.position.set(0, 0.045, 0.02);
    group.add(receiverCover);

    const mag = new THREE.Mesh(
      new THREE.BoxGeometry(0.045, 0.22, 0.07),
      blackMat,
    );
    mag.position.set(0, -0.115, -0.04);
    mag.rotation.x = 0.15;
    group.add(mag);

    const magBottom = new THREE.Mesh(
      new THREE.BoxGeometry(0.048, 0.015, 0.072),
      blackMat,
    );
    magBottom.position.set(0, -0.23, -0.04);
    group.add(magBottom);

    const stock = new THREE.Mesh(
      new THREE.BoxGeometry(0.048, 0.095, 0.3),
      woodMat,
    );
    stock.position.z = 0.31;
    group.add(stock);

    const stockButt = new THREE.Mesh(
      new THREE.BoxGeometry(0.048, 0.105, 0.02),
      woodDarkMat,
    );
    stockButt.position.z = 0.465;
    group.add(stockButt);

    const pistolGrip = new THREE.Mesh(
      new THREE.BoxGeometry(0.04, 0.12, 0.058),
      woodMat,
    );
    pistolGrip.position.set(0, -0.09, 0.12);
    pistolGrip.rotation.x = 0.25;
    group.add(pistolGrip);

    const handguard = new THREE.Mesh(
      new THREE.BoxGeometry(0.065, 0.065, 0.26),
      woodMat,
    );
    handguard.position.z = -0.14;
    group.add(handguard);

    const rearSightBase = new THREE.Mesh(
      new THREE.BoxGeometry(0.032, 0.012, 0.016),
      metalLightMat,
    );
    rearSightBase.position.set(0, 0.05, 0.1);
    group.add(rearSightBase);
    const rearSight = new THREE.Mesh(
      new THREE.BoxGeometry(0.026, 0.016, 0.006),
      metalLightMat,
    );
    rearSight.position.set(0, 0.062, 0.1);
    group.add(rearSight);

    const frontSightBlock = new THREE.Mesh(
      new THREE.BoxGeometry(0.03, 0.036, 0.03),
      metalLightMat,
    );
    frontSightBlock.position.set(0, 0.018, -0.54);
    group.add(frontSightBlock);
    const frontSightPost = new THREE.Mesh(
      new THREE.BoxGeometry(0.007, 0.016, 0.007),
      metalLightMat,
    );
    frontSightPost.position.set(0, 0.04, -0.54);
    group.add(frontSightPost);
    const frontSightTip = new THREE.Mesh(
      new THREE.BoxGeometry(0.016, 0.006, 0.012),
      metalLightMat,
    );
    frontSightTip.position.set(0, 0.05, -0.54);
    group.add(frontSightTip);

    muzzle.position.set(0, 0, -0.68);
  } else if (idx === 5) {
    const barrel = new THREE.Mesh(
      new THREE.CylinderGeometry(0.016, 0.018, 0.9, 10),
      metalMat,
    );
    barrel.rotation.x = -Math.PI / 2;
    barrel.position.z = -0.35;
    group.add(barrel);

    const muzzleFlash = new THREE.Mesh(
      new THREE.CylinderGeometry(0.024, 0.016, 0.07, 8),
      metalLightMat,
    );
    muzzleFlash.rotation.x = -Math.PI / 2;
    muzzleFlash.position.z = -0.815;
    group.add(muzzleFlash);

    const receiver = new THREE.Mesh(
      new THREE.BoxGeometry(0.068, 0.08, 0.35),
      metalMat,
    );
    group.add(receiver);

    const receiverTop = new THREE.Mesh(
      new THREE.BoxGeometry(0.06, 0.015, 0.32),
      metalLightMat,
    );
    receiverTop.position.set(0, 0.048, 0);
    group.add(receiverTop);

    const boltHandle = new THREE.Mesh(
      new THREE.CylinderGeometry(0.01, 0.01, 0.12, 6),
      metalLightMat,
    );
    boltHandle.rotation.z = Math.PI / 2;
    boltHandle.position.set(0.1, 0.01, 0.08);
    group.add(boltHandle);

    const boltKnob = new THREE.Mesh(
      new THREE.SphereGeometry(0.018, 8, 8),
      metalLightMat,
    );
    boltKnob.position.set(0.12, 0.01, 0.08);
    group.add(boltKnob);

    const mag = new THREE.Mesh(
      new THREE.BoxGeometry(0.04, 0.18, 0.06),
      blackMat,
    );
    mag.position.set(0, -0.1, 0.05);
    group.add(mag);

    const stockMain = new THREE.Mesh(
      new THREE.BoxGeometry(0.055, 0.085, 0.38),
      woodMat,
    );
    stockMain.position.set(0, -0.002, 0.36);
    group.add(stockMain);

    const cheekRest = new THREE.Mesh(
      new THREE.BoxGeometry(0.06, 0.035, 0.2),
      woodDarkMat,
    );
    cheekRest.position.set(0, 0.055, 0.33);
    group.add(cheekRest);

    const stockButt = new THREE.Mesh(
      new THREE.BoxGeometry(0.06, 0.11, 0.03),
      blackMat,
    );
    stockButt.position.set(0, 0.01, 0.56);
    group.add(stockButt);

    const pistolGrip = new THREE.Mesh(
      new THREE.BoxGeometry(0.042, 0.125, 0.055),
      blackMat,
    );
    pistolGrip.position.set(0, -0.1, 0.15);
    pistolGrip.rotation.x = 0.22;
    group.add(pistolGrip);

    const handguard = new THREE.Mesh(
      new THREE.BoxGeometry(0.06, 0.065, 0.32),
      blackMat,
    );
    handguard.position.z = -0.2;
    group.add(handguard);

    const bipod1 = new THREE.Mesh(
      new THREE.CylinderGeometry(0.007, 0.007, 0.22, 5),
      metalLightMat,
    );
    bipod1.position.set(-0.04, -0.15, -0.35);
    bipod1.rotation.z = 0.2;
    group.add(bipod1);

    const bipod2 = new THREE.Mesh(
      new THREE.CylinderGeometry(0.007, 0.007, 0.22, 5),
      metalLightMat,
    );
    bipod2.position.set(0.04, -0.15, -0.35);
    bipod2.rotation.z = -0.2;
    group.add(bipod2);

    const scopeBody = new THREE.Mesh(
      new THREE.CylinderGeometry(0.032, 0.032, 0.32, 12),
      blackMat,
    );
    scopeBody.rotation.x = -Math.PI / 2;
    scopeBody.position.set(0, 0.085, -0.02);
    group.add(scopeBody);

    const scopeObjective = new THREE.Mesh(
      new THREE.CylinderGeometry(0.04, 0.032, 0.07, 12),
      blackMat,
    );
    scopeObjective.rotation.x = -Math.PI / 2;
    scopeObjective.position.set(0, 0.085, -0.195);
    group.add(scopeObjective);

    const scopeOcular = new THREE.Mesh(
      new THREE.CylinderGeometry(0.028, 0.035, 0.06, 12),
      blackMat,
    );
    scopeOcular.rotation.x = -Math.PI / 2;
    scopeOcular.position.set(0, 0.085, 0.15);
    group.add(scopeOcular);

    const scopeLens = new THREE.Mesh(
      new THREE.CylinderGeometry(0.036, 0.036, 0.01, 12),
      glassMat,
    );
    scopeLens.rotation.x = -Math.PI / 2;
    scopeLens.position.set(0, 0.085, -0.235);
    group.add(scopeLens);

    const adjKnob = new THREE.Mesh(
      new THREE.CylinderGeometry(0.018, 0.018, 0.04, 8),
      blackMat,
    );
    adjKnob.position.set(0, 0.12, -0.02);
    group.add(adjKnob);

    const mountRail1 = new THREE.Mesh(
      new THREE.BoxGeometry(0.07, 0.014, 0.06),
      metalLightMat,
    );
    mountRail1.position.set(0, 0.055, -0.08);
    group.add(mountRail1);

    const mountRail2 = new THREE.Mesh(
      new THREE.BoxGeometry(0.07, 0.014, 0.06),
      metalLightMat,
    );
    mountRail2.position.set(0, 0.055, 0.06);
    group.add(mountRail2);

    muzzle.position.set(0, 0, -0.85);
  } else if (idx === 6) {
    const tube = new THREE.Mesh(
      new THREE.CylinderGeometry(0.085, 0.085, 1.45, 16),
      new THREE.MeshStandardMaterial({
        color: 0x2a3a2a,
        roughness: 0.8,
        metalness: 0.3,
      }),
    );
    tube.rotation.x = -Math.PI / 2;
    group.add(tube);

    const frontBand = new THREE.Mesh(
      new THREE.CylinderGeometry(0.095, 0.095, 0.04, 16),
      metalMat,
    );
    frontBand.rotation.x = -Math.PI / 2;
    frontBand.position.z = -0.68;
    group.add(frontBand);

    const rearBand = new THREE.Mesh(
      new THREE.CylinderGeometry(0.095, 0.095, 0.04, 16),
      metalMat,
    );
    rearBand.rotation.x = -Math.PI / 2;
    rearBand.position.z = 0.68;
    group.add(rearBand);

    const end = new THREE.Mesh(
      new THREE.CylinderGeometry(0.11, 0.085, 0.22, 16),
      blackMat,
    );
    end.rotation.x = -Math.PI / 2;
    end.position.z = -0.79;
    group.add(end);

    const muzzleFlare = new THREE.Mesh(
      new THREE.CylinderGeometry(0.07, 0.11, 0.06, 12),
      blackMat,
    );
    muzzleFlare.rotation.x = -Math.PI / 2;
    muzzleFlare.position.z = 0.79;
    group.add(muzzleFlare);

    const sight = new THREE.Mesh(
      new THREE.BoxGeometry(0.05, 0.12, 0.05),
      blackMat,
    );
    sight.position.set(0.12, 0.06, -0.35);
    group.add(sight);

    const sightTop = new THREE.Mesh(
      new THREE.CylinderGeometry(0.018, 0.018, 0.06, 8),
      metalLightMat,
    );
    sightTop.position.set(0.12, 0.13, -0.35);
    group.add(sightTop);

    const grip = new THREE.Mesh(
      new THREE.BoxGeometry(0.05, 0.16, 0.055),
      blackMat,
    );
    grip.position.set(0, -0.16, 0.22);
    grip.rotation.x = 0.2;
    group.add(grip);

    const triggerAssembly = new THREE.Mesh(
      new THREE.BoxGeometry(0.09, 0.05, 0.1),
      metalMat,
    );
    triggerAssembly.position.set(0, -0.065, 0.2);
    group.add(triggerAssembly);

    const shoulder = new THREE.Mesh(
      new THREE.CylinderGeometry(0.055, 0.1, 0.16, 12),
      new THREE.MeshStandardMaterial({ color: 0x334433, roughness: 0.9 }),
    );
    shoulder.rotation.x = -Math.PI / 2;
    shoulder.position.z = 0.5;
    group.add(shoulder);

    muzzle.position.set(0, 0, -0.85);
  }

  group.add(muzzle);
  return group;
}

export function createFPSHands() {
  const skinMat = new THREE.MeshStandardMaterial({
    color: 0xd4956a,
    roughness: 0.7,
  });
  const glovesMat = new THREE.MeshStandardMaterial({
    color: 0x1a1a1a,
    roughness: 0.6,
  });
  const sleevesMat = new THREE.MeshStandardMaterial({
    color: 0x2a3a5c,
    roughness: 0.7,
  });
  const group = new THREE.Group();

  const lForearm = new THREE.Mesh(
    new THREE.BoxGeometry(0.075, 0.075, 0.22),
    sleevesMat,
  );
  lForearm.position.set(-0.16, -0.1, 0.08);
  lForearm.rotation.y = -0.22;
  group.add(lForearm);

  const lHand = new THREE.Mesh(
    new THREE.BoxGeometry(0.07, 0.07, 0.1),
    glovesMat,
  );
  lHand.position.set(-0.17, -0.1, -0.04);
  lHand.rotation.y = -0.22;
  group.add(lHand);

  const lThumb = new THREE.Mesh(
    new THREE.BoxGeometry(0.025, 0.04, 0.025),
    glovesMat,
  );
  lThumb.position.set(-0.22, -0.08, -0.02);
  group.add(lThumb);

  const rForearm = new THREE.Mesh(
    new THREE.BoxGeometry(0.075, 0.075, 0.22),
    sleevesMat,
  );
  rForearm.position.set(0.16, -0.1, 0.08);
  rForearm.rotation.y = 0.22;
  group.add(rForearm);

  const rHand = new THREE.Mesh(
    new THREE.BoxGeometry(0.07, 0.07, 0.1),
    glovesMat,
  );
  rHand.position.set(0.17, -0.1, -0.04);
  rHand.rotation.y = 0.22;
  group.add(rHand);

  const rThumb = new THREE.Mesh(
    new THREE.BoxGeometry(0.025, 0.04, 0.025),
    glovesMat,
  );
  rThumb.position.set(0.22, -0.08, -0.02);
  group.add(rThumb);

  return group;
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

let patchMat = null;
function getPatchMaterial() {
  if (!patchMat) {
    const canvas = document.createElement("canvas");
    canvas.width = 64;
    canvas.height = 64;
    const ctx = canvas.getContext("2d");
    ctx.fillStyle = "#ff0000";
    ctx.fillRect(0, 0, 64, 64);
    ctx.fillStyle = "#ffffff";
    ctx.beginPath();
    ctx.arc(32, 32, 20, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#000000";
    ctx.font = "bold 28px sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText("Z", 32, 34);
    const patchTex = new THREE.CanvasTexture(canvas);
    patchMat = new THREE.MeshLambertMaterial({ map: patchTex });
  }
  return patchMat;
}

function buildZombie(opts, type = null) {
  const matSkin = new THREE.MeshLambertMaterial({ color: opts.skin });
  if (type === "stone") matSkin.roughness = 1.0;

  const matClothes = new THREE.MeshLambertMaterial({ color: opts.clothes });
  const matClothesWorn = new THREE.MeshLambertMaterial({
    color: opts.clothesWorn,
  });
  const matBlood = new THREE.MeshLambertMaterial({ color: opts.blood });
  const matBone = new THREE.MeshLambertMaterial({ color: opts.bone });
  const matEye = new THREE.MeshLambertMaterial({
    color: opts.eye,
    emissive: opts.eyeEmissive || 0x880000,
  });

  const group = new THREE.Group();

  const body = new THREE.Mesh(
    new THREE.BoxGeometry(0.62, 0.82, 0.32),
    matClothes,
  );
  body.position.y = 1.22;
  group.add(body);

  const shirtTear = new THREE.Mesh(
    new THREE.BoxGeometry(0.2, 0.25, 0.34),
    matSkin,
  );
  shirtTear.position.set(0.15, 1.1, 0);
  group.add(shirtTear);

  const belt = new THREE.Mesh(
    new THREE.BoxGeometry(0.64, 0.06, 0.34),
    matClothesWorn,
  );
  belt.position.y = 0.84;
  group.add(belt);

  const head = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.42, 0.38), matSkin);
  head.position.y = 1.82;
  group.add(head);

  const neck = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.14, 0.18), matSkin);
  neck.position.y = 1.6;
  group.add(neck);

  const eyeL = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.06, 0.08), matEye);
  eyeL.position.set(-0.1, 1.88, 0.2);
  group.add(eyeL);

  const eyeR = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.06, 0.08), matEye);
  eyeR.position.set(0.1, 1.88, 0.2);
  group.add(eyeR);

  const earL = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.08, 0.06), matSkin);
  earL.position.set(-0.22, 1.86, 0);
  group.add(earL);

  const earR = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.08, 0.06), matSkin);
  earR.position.set(0.22, 1.86, 0);
  group.add(earR);

  const mouth = new THREE.Mesh(
    new THREE.BoxGeometry(0.2, 0.05, 0.06),
    matClothesWorn,
  );
  mouth.position.set(0, 1.67, 0.2);
  group.add(mouth);

  if (type === "sanya") {
    const cig = new THREE.Mesh(
      new THREE.CylinderGeometry(0.015, 0.015, 0.1),
      new THREE.MeshLambertMaterial({ color: 0xffffff }),
    );
    cig.rotation.x = Math.PI / 2;
    cig.position.set(0.05, 1.67, 0.25);
    const ash = new THREE.Mesh(
      new THREE.CylinderGeometry(0.015, 0.015, 0.02),
      new THREE.MeshLambertMaterial({ color: 0xff4400, emissive: 0xff4400 }),
    );
    ash.position.set(0, -0.06, 0);
    cig.add(ash);
    group.add(cig);
  } else {
    const teeth = new THREE.Mesh(
      new THREE.BoxGeometry(0.16, 0.035, 0.06),
      matBone,
    );
    teeth.position.set(0, 1.67, 0.21);
    group.add(teeth);

    const scratchL = new THREE.Mesh(
      new THREE.BoxGeometry(0.04, 0.12, 0.01),
      matBlood,
    );
    scratchL.position.set(-0.15, 1.86, 0.2);
    group.add(scratchL);
  }

  const lArmGroup = new THREE.Group();
  lArmGroup.position.set(-0.41, 1.4, 0);
  const lArmMesh = new THREE.Mesh(
    new THREE.BoxGeometry(0.2, 0.68, 0.22),
    matSkin,
  );
  lArmMesh.position.y = -0.34;
  lArmGroup.add(lArmMesh);
  lArmGroup.rotation.x = -1.5;
  group.add(lArmGroup);

  const rArmGroup = new THREE.Group();
  rArmGroup.position.set(0.41, 1.4, 0);
  const rArmMesh = new THREE.Mesh(
    new THREE.BoxGeometry(0.2, 0.68, 0.22),
    matSkin,
  );
  rArmMesh.position.y = -0.34;
  rArmGroup.add(rArmMesh);

  if (type !== "sanya") {
    const rKnuckles = new THREE.Mesh(
      new THREE.BoxGeometry(0.2, 0.06, 0.1),
      matBone,
    );
    rKnuckles.position.y = -0.7;
    rArmGroup.add(rKnuckles);
  } else {
    const beerMat = new THREE.MeshLambertMaterial({
      color: 0x114411,
      transparent: true,
      opacity: 0.85,
    });
    const labelMat = new THREE.MeshBasicMaterial({ color: 0xeeeecc });
    const bottleBody = new THREE.Mesh(
      new THREE.CylinderGeometry(0.08, 0.08, 0.3),
      beerMat,
    );
    bottleBody.position.set(0, -0.75, 0.1);
    bottleBody.rotation.x = Math.PI / 2;

    const bottleLabel = new THREE.Mesh(
      new THREE.CylinderGeometry(0.081, 0.081, 0.12),
      labelMat,
    );
    bottleBody.add(bottleLabel);

    const bottleNeck = new THREE.Mesh(
      new THREE.CylinderGeometry(0.03, 0.08, 0.15),
      beerMat,
    );
    bottleNeck.position.set(0, 0.225, 0);
    bottleBody.add(bottleNeck);

    const bottleCap = new THREE.Mesh(
      new THREE.CylinderGeometry(0.032, 0.032, 0.02),
      new THREE.MeshBasicMaterial({ color: 0x888888 }),
    );
    bottleCap.position.set(0, 0.08, 0);
    bottleNeck.add(bottleCap);

    rArmGroup.add(bottleBody);

    const hair = new THREE.Mesh(
      new THREE.BoxGeometry(0.44, 0.08, 0.4),
      new THREE.MeshLambertMaterial({ color: 0x331100 }),
    );
    hair.position.y = 2.05;
    group.add(hair);
  }

  rArmGroup.rotation.x = -1.5;
  group.add(rArmGroup);

  if (type !== "sanya") {
    const patchMatLocal = getPatchMaterial();
    const lPatch = new THREE.Mesh(
      new THREE.BoxGeometry(0.22, 0.22, 0.24),
      patchMatLocal,
    );
    lPatch.position.y = 0.15;
    lArmMesh.add(lPatch);

    const rPatch = new THREE.Mesh(
      new THREE.BoxGeometry(0.22, 0.22, 0.24),
      patchMatLocal,
    );
    rPatch.position.y = 0.15;
    rArmMesh.add(rPatch);
  }

  const lLegGroup = new THREE.Group();
  lLegGroup.position.set(-0.2, 0.82, 0);

  const lLegMesh = new THREE.Mesh(
    new THREE.BoxGeometry(0.22, 0.82, 0.22),
    matClothes,
  );
  lLegMesh.position.set(0, -0.41, 0);
  lLegGroup.add(lLegMesh);

  if (type !== "sanya") {
    const lLegTear = new THREE.Mesh(
      new THREE.BoxGeometry(0.24, 0.18, 0.24),
      matSkin,
    );
    lLegTear.position.set(0, -0.6, 0);
    lLegGroup.add(lLegTear);
  }

  const lBoot = new THREE.Mesh(
    new THREE.BoxGeometry(0.24, 0.12, 0.3),
    matClothesWorn,
  );
  lBoot.position.set(0, -0.76, 0.04);
  lLegGroup.add(lBoot);

  group.add(lLegGroup);

  const rLegGroup = new THREE.Group();
  rLegGroup.position.set(0.2, 0.82, 0);

  const rLegMesh = new THREE.Mesh(
    new THREE.BoxGeometry(0.22, 0.82, 0.22),
    matClothes,
  );
  rLegMesh.position.set(0, -0.41, 0);
  rLegGroup.add(rLegMesh);

  const rBoot = new THREE.Mesh(
    new THREE.BoxGeometry(0.24, 0.12, 0.3),
    matClothesWorn,
  );
  rBoot.position.set(0, -0.76, 0.04);
  rLegGroup.add(rBoot);

  group.add(rLegGroup);

  if (type === "fire") {
    for (let i = 0; i < 6; i++) {
      const p = new THREE.Mesh(
        new THREE.BoxGeometry(0.12, 0.12, 0.12),
        new THREE.MeshBasicMaterial({
          color: 0xffaa00,
          transparent: true,
          opacity: 0.8,
        }),
      );
      p.position.set(
        (Math.random() - 0.5) * 0.8,
        0.8 + Math.random() * 0.8,
        (Math.random() - 0.5) * 0.6,
      );
      group.add(p);
    }
  }
  if (type === "ice") {
    const crystals = new THREE.Mesh(
      new THREE.DodecahedronGeometry(0.4),
      new THREE.MeshLambertMaterial({
        color: 0x88ccff,
        transparent: true,
        opacity: 0.6,
      }),
    );
    crystals.position.set(0.3, 1.5, -0.2);
    group.add(crystals);
  }

  return {
    mesh: group,
    parts: {
      lLeg: lLegGroup,
      rLeg: rLegGroup,
      lArm: lArmGroup,
      rArm: rArmGroup,
    },
    materials: { skin: matSkin, clothes: matClothes },
  };
}

export function createZombieModel() {
  return buildZombie({
    skin: 0x558855,
    clothes: 0x2a2a2a,
    clothesWorn: 0x1a1a1a,
    blood: 0x6b0000,
    bone: 0xd4c9a8,
    eye: 0xff2200,
    eyeEmissive: 0x880000,
  });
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

export function createPlayerModel() {
  const matSkin = new THREE.MeshLambertMaterial({ color: 0xd4956a });
  const matClothes = new THREE.MeshLambertMaterial({ color: 0x1e3a5f });
  const matVest = new THREE.MeshLambertMaterial({ color: 0x4a4a4a });
  const matBelt = new THREE.MeshLambertMaterial({ color: 0x2a1f00 });
  const matBoots = new THREE.MeshLambertMaterial({ color: 0x1a1008 });
  const matHelmet = new THREE.MeshLambertMaterial({ color: 0x2a3a2a });
  const matVisor = new THREE.MeshLambertMaterial({
    color: 0x334466,
    transparent: true,
    opacity: 0.6,
  });

  const group = new THREE.Group();

  const body = new THREE.Mesh(
    new THREE.BoxGeometry(0.64, 0.82, 0.34),
    matClothes,
  );
  body.position.y = 0.82;
  group.add(body);

  const vest = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.62, 0.38), matVest);
  vest.position.y = 0.9;
  group.add(vest);

  const vestCollar = new THREE.Mesh(
    new THREE.BoxGeometry(0.42, 0.1, 0.36),
    matVest,
  );
  vestCollar.position.y = 1.22;
  group.add(vestCollar);

  const belt = new THREE.Mesh(new THREE.BoxGeometry(0.66, 0.08, 0.36), matBelt);
  belt.position.y = 0.62;
  group.add(belt);

  const pocketL = new THREE.Mesh(
    new THREE.BoxGeometry(0.14, 0.14, 0.04),
    matVest,
  );
  pocketL.position.set(-0.2, 0.88, 0.2);
  group.add(pocketL);

  const pocketR = new THREE.Mesh(
    new THREE.BoxGeometry(0.14, 0.14, 0.04),
    matVest,
  );
  pocketR.position.set(0.2, 0.88, 0.2);
  group.add(pocketR);

  const neck = new THREE.Mesh(new THREE.BoxGeometry(0.17, 0.12, 0.17), matSkin);
  neck.position.y = 1.32;
  group.add(neck);

  const head = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.42, 0.38), matSkin);
  head.position.y = 1.56;
  group.add(head);

  const earL = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.08, 0.06), matSkin);
  earL.position.set(-0.22, 1.6, 0);
  group.add(earL);

  const earR = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.08, 0.06), matSkin);
  earR.position.set(0.22, 1.6, 0);
  group.add(earR);

  const helmet = new THREE.Mesh(
    new THREE.BoxGeometry(0.48, 0.25, 0.44),
    matHelmet,
  );
  helmet.position.y = 1.8;
  group.add(helmet);

  const helmetBrim = new THREE.Mesh(
    new THREE.BoxGeometry(0.52, 0.05, 0.48),
    matHelmet,
  );
  helmetBrim.position.y = 1.68;
  group.add(helmetBrim);

  const helmetVisorBrim = new THREE.Mesh(
    new THREE.BoxGeometry(0.48, 0.04, 0.14),
    matHelmet,
  );
  helmetVisorBrim.position.set(0, 1.67, 0.27);
  group.add(helmetVisorBrim);

  const visor = new THREE.Mesh(
    new THREE.BoxGeometry(0.32, 0.1, 0.04),
    matVisor,
  );
  visor.position.set(0, 1.56, 0.2);
  group.add(visor);

  const lArmGroup = new THREE.Group();
  lArmGroup.position.set(-0.42, 1.05, 0);
  lArmGroup.rotation.order = "YXZ";
  const lArmMesh = new THREE.Mesh(
    new THREE.BoxGeometry(0.22, 0.72, 0.22),
    matClothes,
  );
  lArmMesh.position.y = -0.36;
  lArmGroup.add(lArmMesh);
  const lGlove = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.14, 0.2), matBelt);
  lGlove.position.y = -0.75;
  lArmGroup.add(lGlove);
  group.add(lArmGroup);

  const rArmGroup = new THREE.Group();
  rArmGroup.position.set(0.42, 1.05, 0);
  rArmGroup.rotation.order = "YXZ";
  const rArmMesh = new THREE.Mesh(
    new THREE.BoxGeometry(0.22, 0.72, 0.22),
    matClothes,
  );
  rArmMesh.position.y = -0.36;
  rArmGroup.add(rArmMesh);
  const rGlove = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.14, 0.2), matBelt);
  rGlove.position.y = -0.75;
  rArmGroup.add(rGlove);
  group.add(rArmGroup);

  const lLeg = new THREE.Mesh(
    new THREE.BoxGeometry(0.24, 0.82, 0.24),
    matClothes,
  );
  lLeg.position.set(-0.2, 0, 0);
  group.add(lLeg);

  const rLeg = new THREE.Mesh(
    new THREE.BoxGeometry(0.24, 0.82, 0.24),
    matClothes,
  );
  rLeg.position.set(0.2, 0, 0);
  group.add(rLeg);

  const lBoot = new THREE.Mesh(
    new THREE.BoxGeometry(0.26, 0.14, 0.32),
    matBoots,
  );
  lBoot.position.set(-0.2, -0.38, 0.04);
  group.add(lBoot);

  const rBoot = new THREE.Mesh(
    new THREE.BoxGeometry(0.26, 0.14, 0.32),
    matBoots,
  );
  rBoot.position.set(0.2, -0.38, 0.04);
  group.add(rBoot);

  group.children.forEach((c) => (c.position.y += 0.42));

  return {
    mesh: group,
    parts: { lLeg, rLeg, lArm: lArmGroup, rArm: rArmGroup },
  };
}

export function createBarrier() {
  const mat = new THREE.MeshStandardMaterial({
    color: 0x00ffff,
    emissive: 0x0088ff,
    emissiveIntensity: 1.0,
    transparent: true,
    opacity: 0.65,
    side: THREE.DoubleSide,
  });
  const group = new THREE.Group();
  const size = 300,
    height = 35,
    thick = 5;
  const walls = [
    new THREE.Vector3(0, height / 2, -size / 2 - thick / 2),
    new THREE.Vector3(0, height / 2, size / 2 + thick / 2),
    new THREE.Vector3(-size / 2 - thick / 2, height / 2, 0),
    new THREE.Vector3(size / 2 + thick / 2, height / 2, 0),
  ];
  walls.forEach((pos) => {
    const geo =
      pos.z === 0
        ? new THREE.BoxGeometry(thick, height, size + thick * 2)
        : new THREE.BoxGeometry(size + thick * 2, height, thick);
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.copy(pos);
    mesh.position.y -= 0.5;
    group.add(mesh);
  });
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
  const isInShopArea = (vx, vz) =>
    Math.hypot(vx - CONFIG.shopPos.x, vz - CONFIG.shopPos.z) < 14;
  const isNearBarrier = (vx, vz) =>
    Math.abs(vx) > areaSize / 2 - 4 || Math.abs(vz) > areaSize / 2 - 4;

  for (let i = 0; i < grassClumps; i++) {
    let x, z;
    let tries = 0;
    do {
      x = (Math.random() - 0.5) * areaSize;
      z = (Math.random() - 0.5) * areaSize;
      tries++;
    } while ((isInShopArea(x, z) || isNearBarrier(x, z)) && tries < 12);
    if (isInShopArea(x, z) || isNearBarrier(x, z)) continue;
    const scale = 0.6 + Math.random() * 0.6;
    dummy.position.set(x, 0, z);
    dummy.rotation.set(
      Math.random() * 0.2,
      Math.random() * Math.PI,
      Math.random() * 0.2,
    );
    dummy.scale.set(scale, scale, scale);
    dummy.updateMatrix();
    blade1.setMatrixAt(i, dummy.matrix);
    dummy.position.set(x + 0.1, 0, z + 0.1);
    dummy.rotation.set(0.3, Math.random() * Math.PI, 0.3);
    dummy.scale.set(scale * 0.9, scale * 0.9, scale * 0.9);
    dummy.updateMatrix();
    blade2.setMatrixAt(i, dummy.matrix);
    dummy.position.set(x - 0.1, 0, z - 0.05);
    dummy.rotation.set(-0.3, Math.random() * Math.PI, -0.3);
    dummy.scale.set(scale * 0.8, scale * 0.8, scale * 0.8);
    dummy.updateMatrix();
    blade3.setMatrixAt(i, dummy.matrix);
  }
  scene.add(blade1, blade2, blade3);

  const flowerCount = 200;
  const stemGeo = new THREE.CylinderGeometry(0.02, 0.02, 0.6, 4);
  stemGeo.translate(0, 0.3, 0);
  const stemMat = new THREE.MeshLambertMaterial({ color: 0x228822 });
  const stemMesh = new THREE.InstancedMesh(stemGeo, stemMat, flowerCount);
  const flowerHeadGeo = new THREE.DodecahedronGeometry(0.12);
  flowerHeadGeo.translate(0, 0.6, 0);
  const colors = [0xff0000, 0xffff00, 0xaa00ff, 0x00ffff, 0xffaabb];
  const headMeshes = [];
  colors.forEach((c) => {
    headMeshes.push(
      new THREE.InstancedMesh(
        flowerHeadGeo,
        new THREE.MeshLambertMaterial({ color: c }),
        Math.ceil(flowerCount / colors.length),
      ),
    );
  });
  let colorIdx = 0,
    headCounter = 0;
  for (let i = 0; i < flowerCount; i++) {
    let x, z;
    let tries = 0;
    do {
      x = (Math.random() - 0.5) * areaSize;
      z = (Math.random() - 0.5) * areaSize;
      tries++;
    } while ((isInShopArea(x, z) || isNearBarrier(x, z)) && tries < 12);
    if (isInShopArea(x, z) || isNearBarrier(x, z)) continue;
    const scale = 0.8 + Math.random() * 0.4;
    dummy.position.set(x, 0, z);
    dummy.rotation.set(0, Math.random() * Math.PI, 0);
    dummy.scale.set(scale, scale, scale);
    dummy.updateMatrix();
    stemMesh.setMatrixAt(i, dummy.matrix);
    const currentHeadMesh = headMeshes[colorIdx];
    currentHeadMesh.setMatrixAt(headCounter, dummy.matrix);
    headCounter++;
    if (headCounter >= currentHeadMesh.count) {
      scene.add(currentHeadMesh);
      colorIdx++;
      headCounter = 0;
    }
  }
  scene.add(stemMesh);
  headMeshes.forEach((mesh) => {
    if (mesh.parent !== scene) scene.add(mesh);
  });

  const treeCount = 80;
  const trunkMat = new THREE.MeshStandardMaterial({
    color: 0x5d4037,
    roughness: 0.9,
  });
  const pineLeavesMat = new THREE.MeshStandardMaterial({
    color: 0x1a472a,
    roughness: 0.8,
  });
  const oakLeavesMat = new THREE.MeshStandardMaterial({
    color: 0x4caf50,
    roughness: 0.8,
  });

  const pineTrunkGeo = new THREE.CylinderGeometry(0.3, 0.5, 2, 6);
  pineTrunkGeo.translate(0, 1, 0);
  const pineLeavesGeo = new THREE.Group();
  const cone1 = new THREE.Mesh(new THREE.ConeGeometry(2.2, 5.5, 8));
  cone1.position.y = 4.5;
  pineLeavesGeo.add(cone1);
  const cone2 = new THREE.Mesh(new THREE.ConeGeometry(1.8, 4.0, 8));
  cone2.position.y = 6.5;
  pineLeavesGeo.add(cone2);
  const cone3 = new THREE.Mesh(new THREE.ConeGeometry(1.2, 3.0, 8));
  cone3.position.y = 8.0;
  pineLeavesGeo.add(cone3);

  const oakTrunkGeo = new THREE.CylinderGeometry(0.5, 0.7, 2.5, 8);
  oakTrunkGeo.translate(0, 1.25, 0);

  const oakLeavesGeo = new THREE.Group();
  const sph1 = new THREE.Mesh(new THREE.IcosahedronGeometry(2.5, 0));
  sph1.position.set(0, 3.5, 0);
  oakLeavesGeo.add(sph1);
  const sph2 = new THREE.Mesh(new THREE.IcosahedronGeometry(1.8, 0));
  sph2.position.set(1.5, 4.5, 0);
  oakLeavesGeo.add(sph2);
  const sph3 = new THREE.Mesh(new THREE.IcosahedronGeometry(1.8, 0));
  sph3.position.set(-1.5, 4.0, 1.0);
  oakLeavesGeo.add(sph3);

  const treeMeshes = [];

  const barkMat = new THREE.MeshStandardMaterial({
    color: 0x3e2723,
    roughness: 1.0,
    emissive: 0x1a1100,
    emissiveIntensity: 0.2,
  });

  let pineIdx = 0,
    oakIdx = 0;

  for (let i = 0; i < treeCount; i++) {
    let x,
      z,
      validPosition = false,
      attempts = 0;
    while (!validPosition && attempts < 100) {
      attempts++;
      x = (Math.random() - 0.5) * areaSize;
      z = (Math.random() - 0.5) * areaSize;
      if (Math.hypot(x, z) < 15) continue;
      if (isInShopArea(x, z) || isNearBarrier(x, z)) continue;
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
    const trunkRadius = isOak ? 0.4 * scale : 0.25 * scale;
    const treeHp = CONFIG.treeBaseHp * scale;

    if (validPosition) {
      const treeObj = new THREE.Group();
      treeObj.position.set(x, 0, z);
      treeObj.rotation.set(0, Math.random() * Math.PI, 0);
      treeObj.scale.set(scale, scale, scale);

      const trunkMesh = new THREE.Mesh(
        isOak ? oakTrunkGeo : pineTrunkGeo,
        barkMat,
      );
      treeObj.add(trunkMesh);

      for (let r = 0; r < 4; r++) {
        const root = new THREE.Mesh(
          new THREE.CylinderGeometry(0.1, 0.2, 1.0, 4),
          barkMat,
        );
        root.rotation.x = Math.PI / 2 + 0.5;
        root.rotation.z = (Math.PI / 2) * r;
        root.position.set(
          Math.cos(root.rotation.z) * 0.4,
          0.1,
          Math.sin(root.rotation.z) * 0.4,
        );
        treeObj.add(root);
      }

      for (let b = 0; b < 3; b++) {
        const branch = new THREE.Mesh(
          new THREE.CylinderGeometry(0.05, 0.1, 1.5, 4),
          barkMat,
        );
        branch.rotation.z = Math.PI / 4;
        branch.rotation.y = Math.random() * Math.PI * 2;
        branch.position.y = 1.5 + Math.random() * 1.0;
        branch.position.x = Math.cos(branch.rotation.y) * 0.5;
        branch.position.z = Math.sin(branch.rotation.y) * 0.5;
        treeObj.add(branch);
      }

      const leavesGroup = (isOak ? oakLeavesGeo : pineLeavesGeo).clone();
      leavesGroup.children.forEach(
        (c) => (c.material = isOak ? oakLeavesMat : pineLeavesMat),
      );
      treeObj.add(leavesGroup);

      scene.add(treeObj);

      const treeData = {
        x,
        z,
        radius: trunkRadius,
        type: isOak ? "oak" : "pine",
        hp: treeHp,
        maxHp: treeHp,
        alive: true,
        respawnTimer: 0,
        meshGroup: treeObj,
      };

      const hpSprite = createHealthSprite(treeHp);
      hpSprite.position.y += isOak ? 6.5 : 8.5;
      hpSprite.visible = false;
      treeObj.add(hpSprite);
      treeData.hpSprite = hpSprite;

      treeColliders.push(treeData);
    }
  }

  return treeColliders;
}

export function hideTree(tree) {
  if (tree && tree.meshGroup) {
    tree.meshGroup.visible = false;
  }
}

export function showTree(tree) {
  if (tree && tree.meshGroup) {
    tree.meshGroup.visible = true;
    updateHealthSprite(tree.hpSprite, tree.hp, tree.maxHp);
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
  const glassMat = new THREE.MeshStandardMaterial({
    color: 0x334466,
    roughness: 0.05,
    metalness: 0.1,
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
  const flowerMat1 = new THREE.MeshLambertMaterial({ color: 0xff4488 });
  const flowerMat2 = new THREE.MeshLambertMaterial({ color: 0xffff44 });
  for (let side = -1; side <= 1; side += 2) {
    const pot = new THREE.Mesh(
      new THREE.CylinderGeometry(0.3, 0.22, 0.4, 8),
      flowerPotMat,
    );
    pot.position.set(side * 2.8, 0.5, 3.65);
    kioskGroup.add(pot);
    const plant = new THREE.Mesh(
      new THREE.IcosahedronGeometry(0.4, 0),
      side === -1 ? flowerMat1 : flowerMat2,
    );
    plant.position.set(side * 2.8, 1.05, 3.65);
    kioskGroup.add(plant);
  }

  const canvas = document.createElement("canvas");
  canvas.width = 512;
  canvas.height = 128;
  const ctx = canvas.getContext("2d");
  const grad = ctx.createLinearGradient(0, 0, 512, 0);
  grad.addColorStop(0, "#003300");
  grad.addColorStop(0.5, "#006600");
  grad.addColorStop(1, "#003300");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 512, 128);
  ctx.strokeStyle = "#00ff44";
  ctx.lineWidth = 4;
  ctx.strokeRect(6, 6, 500, 116);
  ctx.fillStyle = "#00ff44";
  ctx.font = "bold 72px Arial";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.shadowColor = "#00ff44";
  ctx.shadowBlur = 20;
  ctx.fillText("⚔ SHOP ⚔", 256, 64);
  const signTex = new THREE.CanvasTexture(canvas);

  const signBack = new THREE.Mesh(
    new THREE.BoxGeometry(5.2, 1.2, 0.15),
    trimMat,
  );
  signBack.position.set(0, 4.6, 3.3);
  kioskGroup.add(signBack);

  const sign = new THREE.Mesh(
    new THREE.BoxGeometry(5.0, 1.0, 0.1),
    new THREE.MeshBasicMaterial({ map: signTex }),
  );
  sign.position.set(0, 4.6, 3.38);
  kioskGroup.add(sign);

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

  group.add(kioskGroup);

  const barrierGeo = new THREE.CylinderGeometry(
    radius,
    radius,
    10,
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
  barrierMesh.position.y = 5;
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

  return group;
}

export function createCoin() {
  const coinGroup = new THREE.Group();
  const geo = new THREE.CylinderGeometry(0.4, 0.4, 0.1, 16);
  geo.rotateX(Math.PI / 2);
  const mat = new THREE.MeshStandardMaterial({
    color: 0xffd700,
    metalness: 1.0,
    roughness: 0.3,
    emissive: 0xaa8800,
    emissiveIntensity: 0.2,
  });
  const coin = new THREE.Mesh(geo, mat);
  coinGroup.add(coin);

  const innerGeo = new THREE.CylinderGeometry(0.28, 0.28, 0.12, 16);
  innerGeo.rotateX(Math.PI / 2);
  const innerMat = new THREE.MeshStandardMaterial({
    color: 0xffcc00,
    metalness: 0.8,
    roughness: 0.5,
  });
  const innerCoin = new THREE.Mesh(innerGeo, innerMat);
  coinGroup.add(innerCoin);

  const starGeo = new THREE.CylinderGeometry(0.12, 0.12, 0.14, 5);
  starGeo.rotateX(Math.PI / 2);
  const starMat = new THREE.MeshStandardMaterial({
    color: 0xffaa00,
    metalness: 0.2,
    roughness: 0.3,
    emissive: 0xff6600,
    emissiveIntensity: 1.0,
  });
  const star = new THREE.Mesh(starGeo, starMat);
  coinGroup.add(star);

  coinGroup.position.y = 1.0;
  return coinGroup;
}
