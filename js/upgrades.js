import * as THREE from "three";
import { upgrades, MAX_LEVEL, MAX_RANK, bonusText, xpNeeded, canReroll } from "./progression.js";

function model(key) {
  const group = new THREE.Group();
  const accent = upgrades[key].color;
  const light = "#efffff", dark = "#364960", gold = "#ffb324";
  function add(geometry, color, x, y, z, rot = 0) {
    const material = new THREE.MeshPhongMaterial({ color, shininess: 38, specular: 0x555555, flatShading: true });
    const part = new THREE.Mesh(geometry, material);
    part.position.set(x, y, z);
    part.rotation.z = rot;
    group.add(part);
    return part;
  }
  function box(x,y,z,w,h,d,color,rot) {
    return add(new THREE.BoxGeometry(w,h,d), color, x,y,z,rot);
  }
  function shape(points, color, z = 0, depth = .28, bevel = .035) {
    const path = new THREE.Shape(points.map(([x, y]) => new THREE.Vector2(x,y)));
    const geo = new THREE.ExtrudeGeometry(path, {
      depth, bevelEnabled: true, bevelSegments: 2, bevelSize: bevel, bevelThickness: bevel,
    });
    return add(geo, color, 0,0,z - depth / 2);
  }
  function disk(x,y,z,r,depth,color) {
    const obj = add(new THREE.CylinderGeometry(r,r,depth,32),color,x,y,z);
    obj.rotation.x = Math.PI / 2;
  }
  function cylinder(y,r,h,color) {
    return add(new THREE.CylinderGeometry(r,r,h,12),color,0,y,0);
  }
  if (key === "health") {
    shape([[0,-.83],[-.84,.05],[-.84,.48],[-.58,.74],[-.27,.74],[0,.49],[.27,.74],[.58,.74],[.84,.48],[.84,.05]], "#f42d51",0,.4,.07);
    box(0,.04,.29,.23,.73,.09,light);
    box(0,.04,.295,.71,.22,.095,light);
  } else if (key === "damage") {
    shape([[-.18,-.27],[-.18,.73],[0,1.03],[.18,.73],[.18,-.27]],light);
    shape([[.02,-.27],[.02,.93],[.16,.69],[.16,-.27]],"#9bb8d5",.19,.025,.008);
    box(0,-.38,0,.92,.16,.44,gold);
    box(0,-.7,0,.24,.48,.27,"#e64426");
    box(0,-.96,0,.32,.14,.35,gold);
    disk(0,-.38,.25,.125,.07,"#f54227");
    group.rotation.z = -.73;
  } else if (key === "speed") {
    shape([[-.61,.59],[.02,.59],[.15,.11],[.72,-.09],[.91,-.31],[.84,-.5],[-.68,-.5]],"#10bacc",0,.49);
    box(.09,-.56,0,1.59,.17,.6,light);
    for(let i=0;i<3;i++)box(-.08+i*.14,.22-i*.126,.28,.09,.27,.06,light,-.5);
    for(let i=0;i<3;i++)box(-.64,.38-i*.22,.31,.68-i*.12,.115,.12,"#fff488",.16);
    group.rotation.z = .18;
  } else if (key === "reload") {
    box(0,-.08,0,.6,1.04,.46,dark);
    for (const x of [-.16,.16]) {
      box(x,.49,0,.235,.4,.29,gold);
      box(x,-.1,.24,.088,.65,.045,light);
    }
    box(0,-.65,0,.74,.15,.54,"#b2cad8");
    const arc = add(new THREE.TorusGeometry(.8,.097,8,32,4.45),accent,0,0,.26);
    arc.rotation.z = 1.22;
    shape([[.92,-.38],[.39,-.51],[.69,-.87]],accent,.26,.19);
    group.rotation.z = -.27;
  } else if (key === "delay") {
    shape([[-.16,.91],[.59,.91],[.07,.18],[.62,.18],[-.36,-.99],[-.12,-.15],[-.64,-.15]],"#ffb710",0,.38,.045);
    shape([[-.105,.84],[.44,.84],[-.14,.06],[.43,.06],[-.19,-.7],[-.015,-.08],[-.54,-.08]],"#fff887",.25,.05,.01);
  } else if (key === "armor") {
    const outline = [[0,.91],[-.8,.61],[-.68,-.28],[-.47,-.59],[0,-.92],[.47,-.59],[.68,-.28],[.8,.61]];
    shape(outline,"#cedeee",0,.31);
    shape(outline.map(([x,y])=>[x*.81,y*.81]),"#2574e0",.195,.105);
    shape([[0,.65],[.59,.45],[.46,-.23],[.32,-.44],[0,-.65]],"#1952b4",.287,.028,.005);
    shape([[-.39,.07],[0,.35],[.39,.07],[.39,-.16],[0,.12],[-.39,-.16]],light,.34,.056,.012);
  } else if (key === "magazine") {
    for (const x of [-.43,0,.43]) {
      const casing = cylinder(.25,.176,.86,gold);
      casing.position.x = x;
      box(x,.58,0,.335,.075,.32,"#ffe6a0");
      add(new THREE.ConeGeometry(.173,.34,12),"#f47b37",x,.85,0);
    }
    box(0,-.32,0,1.44,.96,.57,"#55339e");
    box(0,.105,0,1.5,.14,.65,accent);
    box(0,-.77,0,1.52,.16,.68,accent);
    for (const x of [-.54,.54]) box(x,-.31,.3,.08,.54,.065,accent);
    box(0,-.33,.33,.16,.55,.075,light);
    box(0,-.33,.335,.55,.16,.08,light);
    group.rotation.z = -.19;
  } else if (key === "experience") {
    const hex = Array.from({ length: 6 }, (_, i) => {
      const angle = i * Math.PI / 3;
      return [.99 * Math.sin(angle), .99 * Math.cos(angle)];
    });
    shape(hex, "#398d35", 0, .38);
    shape(hex.map(([x,y]) => [x*.94,y*.94]),accent,.22,.14);
    shape(hex.map(([x,y]) => [x*.78,y*.78]),"#17413b",.325,.045,.015);
    for (const angle of [-.59,.59]) box(-.29,0,.415,.13,.67,.1,light,angle);
    box(.12,0,.415,.13,.61,.1,light);
    box(.31,.245,.415,.29,.12,.1,light);
    box(.31,-.04,.415,.29,.12,.1,light);
    box(.485,.1,.415,.12,.37,.1,light);
  } else if (key === "velocity") {
    cylinder(.15,.29,.78,gold);
    cylinder(-.26,.32,.12,"#fff6b0");
    cylinder(.45,.3,.11,light);
    add(new THREE.ConeGeometry(.29,.56,12),"#ff601e",0,.82,0);
    for (let i=-1;i<=1;i++)box(i*.22,-.58,0,.11,i===0?1:.57,.12,i===0?gold:light);
    group.rotation.z = -.91;
  } else if (key === "money") {
    for(let i=0;i<3;i++){
      const coin = cylinder(-.51+i*.19,.58,.17,i===1?"#f09612":gold);
      coin.position.x = -.29;
      coin.position.z = -.24;
    }
    disk(.22,.14,.19,.68,.24,"#ee8b00");
    disk(.22,.14,.33,.63,.08,"#ffdc3c");
    disk(.22,.14,.38,.51,.055,"#f7a315");
    const canvas=document.createElement("canvas");
    canvas.width=canvas.height=128;
    const ctx=canvas.getContext("2d");
    ctx.font="900 116px Arial";
    ctx.textAlign="center";
    ctx.fillStyle="#fff9b6";
    ctx.fillText("$",64,104);
    const stamp = add(new THREE.PlaneGeometry(1,1),light,.22,.14,.43);
    stamp.material.map = new THREE.CanvasTexture(canvas);
    stamp.material.transparent = true;
  } else if (key === "duration") {
    for(const side of [-1,1]){
      box(0,.76*side,0,1.45,.18,.69,gold);
      box(.58*side,0,0,.103,1.4,.18,dark);
      const glass=add(new THREE.CylinderGeometry(.45,.053,.61,10),"#41ccac",0,side*.34,0);
      if(side<0)glass.rotation.x = Math.PI;
    }
    shape([[-.31,.47],[.31,.47],[0,.04]],light,.37,.045,.007);
    shape([[-.4,-.6],[.4,-.6],[0,-.27]],light,.38,.045,.007);
    box(0,-.14,.37,.05,.4,.054,light);
    group.rotation.z = -.15;
  }
  group.rotation.x = .22;
  group.rotation.y = -.34;
  return group;
}

function renderIcons(renderer) {
  const scene = new THREE.Scene();
  const camera = new THREE.OrthographicCamera(-1.19,1.19,1.19,-1.19,.1,20);
  camera.position.z = 5;
  const keyLight = new THREE.DirectionalLight(0xfff5e3,2.35);
  keyLight.position.set(-3,6,5);
  const rim = new THREE.DirectionalLight(0xd5e5ff,1.5);
  rim.position.set(4,3,-2);
  scene.add(keyLight,rim,new THREE.HemisphereLight(0xffffff,0x9699af,1.5));
  const size = renderer.getSize(new THREE.Vector2());
  renderer.setSize(192,192);
  const icons = {};
  for (const key of Object.keys(upgrades)) {
    const mesh = model(key);
    scene.add(mesh);
    renderer.render(scene,camera);
    icons[key] = renderer.domElement.toDataURL();
    scene.remove(mesh);
    mesh.traverse(part => {
      part.geometry?.dispose();
      part.material?.map?.dispose();
      part.material?.dispose();
    });
  }
  renderer.setSize(size.x,size.y);
  return icons;
}

export function createUpgradeUI(renderer, choose, reroll) {
  const icons = renderIcons(renderer);
  const panel = document.getElementById("level-up");
  const cards = document.getElementById("upgrade-cards");
  const roll = document.getElementById("reroll");
  const bonuses = document.getElementById("bonuses");
  const xpBar = document.getElementById("xp-bar");
  const xpText = document.getElementById("xp-text");
  const level = document.getElementById("level");
  const next = document.getElementById("upgrade-level");
  roll.addEventListener("click", reroll);
  cards.addEventListener("click", event => {
    const card = event.target.closest("[data-upgrade]");
    if (card) choose(card.dataset.upgrade);
  });
  let lastRanks;
  return {
    reroll,
    update(p) {
      const needed = xpNeeded(p.level);
      level.textContent = "Рівень " + p.level;
      xpText.textContent = needed ? p.xp + " / " + needed + " XP" : "МАКС. РІВЕНЬ";
      xpBar.max = needed || 1;
      xpBar.value = needed ? p.xp : 1;
      const signature = Object.values(p.ranks).join("");
      if (signature === lastRanks) return;
      lastRanks = signature;
      bonuses.innerHTML = Object.entries(upgrades).filter(([key]) => p.ranks[key]).map(([key, u]) =>
        `<span style="--accent:${u.color}" title="${u.name}"><img src="${icons[key]}" alt="${u.name}">${bonusText(key,p.ranks[key])}</span>`
      ).join("");
    },
    show(p) {
      const choiceLevel = p.level - p.pending + 1;
      next.textContent = "РІВЕНЬ " + choiceLevel + " / " + MAX_LEVEL;
      document.getElementById("upgrade-title").textContent = choiceLevel === 1
        ? "Обери стартову прокачку" : "Обери прокачку";
      cards.innerHTML = p.choices.map((key,i) => {
        const u = upgrades[key], rank = p.ranks[key];
        const bars = Array.from({length: MAX_RANK}, (_,j) =>
          `<i class="${j < rank ? "owned" : j === rank ? "next" : ""}"></i>`).join("");
        return `<button type="button" class="upgrade" style="--accent:${u.color}" data-upgrade="${key}">
          <span class="rank-line"><kbd>${i+1}</kbd> <span>${rank + 1} / ${MAX_RANK}</span></span>
          <img src="${icons[key]}" alt="">
          <strong>${u.name}</strong>
          <span class="upgrade-value">${bonusText(key,1)}</span>
          <span class="rank-bars">${bars}</span>
          <span class="total-bonus">Разом ${bonusText(key,rank + 1)}</span>
        </button>`;
      }).join("");
      roll.disabled = !canReroll(p);
      roll.textContent = !p.reroll ? "Новий вибір використано" : roll.disabled ? "Інших прокачок немає" : "↻  Змінити вибір  [R]  ·  1/1";
      panel.hidden = false;
    },
    hide() { panel.hidden = true; },
  };
}
