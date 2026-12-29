export const ACID = { splash: 4.5, radius: 2.6, life: 6, poison: 3.5, linger: 2, dps: 9 };
export const HONEY = { radius: 3, life: 8, duration: 3, linger: 1 };
export const BURN = { duration: 3, dps: 10 };
export const WOOD_THRESHOLD = 10;

const names = {
  slime: "слаймовий", stone: "кам’яний", fire: "вогняний", ice: "крижаний", wood: "дерев’яний",
  wind: "вітряний", iron: "залізний", aluminium: "алюмінієвий", tungsten: "вольфрамовий",
};

export function zombieName(type, { isStrong, isFast, isTank }) {
  const parts = [];
  if (isStrong) parts.push("сильний");
  if (isFast) parts.push("швидкий");
  if (isTank) parts.push("гігантський");
  if (names[type]) parts.push(names[type]);
  if (type === "sanya") parts.push("Саня");
  else {
    if (!parts.length) parts.push("звичайний");
    parts.push("зомбі");
  }
  const label = parts.join(" ");
  return label[0].toUpperCase() + label.slice(1);
}

export function shotDamage(weapon, metres) {
  if (!weapon.distanceScaled) return weapon.damage;
  return weapon.damage * Math.max(0.5, Math.min(1.5, 1 + (metres - 40) / 70));
}

export const variants = {
  slime: {
    hp: 1.7, speed: 1, attack: 1.1, push: 40, resist: 1, reward: 52, score: 16,
    damage: {},
  },
  stone: {
    hp: 3, speed: 0.4, attack: 1.3, push: 28, resist: 1, reward: 78, score: 20,
    damage: { honey: 0, standard: 0.5, explosive: 3, flame: 0.5 }, thornsImmune: true, burnImmune: true,
  },
  fire: {
    hp: 0.65, speed: 1.55, attack: 1, push: 20, resist: 1, reward: 40, score: 15,
    damage: { water: 3, flame: 0 }, burnImmune: true,
  },
  ice: {
    hp: 1.25, speed: 0.65, attack: 1, push: 20, resist: 1, reward: 40, score: 15,
    damage: { water: 0.5, flame: 2 },
  },
  wood: {
    hp: 1.8, speed: 0.95, attack: 1.15, push: 24, resist: 1.2, reward: 63, score: 18,
    damage: { water: 0, flame: 2 }, thornsImmune: true, burnDuration: 6,
  },
  wind: {
    hp: 0.45, speed: 2.3, attack: 0.5, push: 44, resist: 1, reward: 50, score: 16,
    damage: {}, thornsImmune: true,
  },
  iron: {
    hp: 4.2, speed: 0.35, attack: 2.5, push: 42, resist: 3, reward: 140, score: 36,
    damage: { honey: 0, standard: 0, explosive: 0.25, water: 0.25, acid: 3 },
    impulse: { standard: 0, explosive: 0.25, water: 0.25 },
    thornsImmune: true, burnImmune: true, after: 300, chance: 0.05,
  },
  aluminium: {
    hp: 2.4, speed: 1.2, attack: 1.6, push: 31, resist: 1.35, reward: 125, score: 32,
    damage: { honey: 0, standard: 0.5, explosive: 0.5, water: 0, acid: 3, flame: 1.5 },
    impulse: { water: 0 },
    thornsImmune: true, burnImmune: true, after: 240, chance: 0.05,
  },
  tungsten: {
    hp: 5.8, speed: 0.21, attack: 3.25, push: 54, resist: 1.8, reward: 165, score: 42,
    damage: { honey: 0, standard: 0.75, explosive: 1.5, water: 0, acid: 0.25, flame: 0 },
    impulse: { water: 0 },
    thornsImmune: true, burnImmune: true, after: 360, chance: 0.04,
  },
};

function weight(chance, seconds, start) {
  return seconds < start ? 0 : chance * Math.min(1, 0.25 + (seconds - start) / 80);
}

export function chooseType(roll, diff, seconds, trees) {
  const weights = [
    ["sanya", weight(0.05, seconds, 60)],
    ["fire", weight(0.06 + 0.04 * diff, seconds, 60)],
    ["ice", weight(0.05 + 0.03 * diff, seconds, 60)],
    ["wind", weight(0.08, seconds, 120)],
    ["stone", weight(0.05 + 0.03 * diff, seconds, 180)],
    ["slime", weight(0.065, seconds, 210)],
    ["wood", trees >= WOOD_THRESHOLD ? 0.1 : 0],
  ];
  for (const type of ["aluminium", "iron", "tungsten"]) {
    const v = variants[type];
    weights.push([type, weight(v.chance, seconds, v.after)]);
  }
  for (const [type, chance] of weights) {
    roll -= chance;
    if (roll < 0) return type;
  }
  return null;
}

export function newEffects() {
  return { poison: 0, puddle: 0, honey: 0, sticky: 0, burn: 0, slow: 0, regenDelay: 0, dodgeCooldown: 0 };
}

export function damageZombie(data, source, amount) {
  const damage = amount * (variants[data.specialType]?.damage[source] ?? 1);
  if (damage <= 0) return 0;
  data.hp -= damage;
  data.regenDelay = 3;
  return damage;
}

export function directHit(data, source, amount, headshot = false, duration = 1) {
  const type = data.specialType;
  const v = variants[type];
  if (v?.damage[source] === 0 && impulseFactor(data, source) === 0) return 0;
  data.isProvoked = true;
  if (source === "water" && type === "iron") data.slow = 1.5 * duration;
  if (source === "honey") data.honey = HONEY.duration * duration;
  if (source === "acid") data.poison = ACID.poison * duration;
  if (source === "flame" && !v?.burnImmune) data.burn = (v?.burnDuration ?? BURN.duration) * duration;
  return damageZombie(data, source, amount * (headshot ? 1.25 : 1));
}

export function impulseFactor(data, source) {
  if (source === "flame") return 0;
  return (variants[data.specialType]?.impulse?.[source] ?? 1) / data.knockbackResist;
}

export function tickEffects(data, dt, inPuddle, duration = 1, damage = 1, inHoney = false) {
  if (inHoney) {
    data.sticky = HONEY.linger;
    data.isProvoked = true;
  }
  const stickyTime = inHoney ? dt : Math.min(dt, data.sticky);
  const honeyTime = Math.min(dt, data.honey);
  if (!inHoney) data.sticky = Math.max(0, data.sticky - dt);
  data.honey = Math.max(0, data.honey - dt);
  if (inPuddle) {
    data.puddle = ACID.linger * duration;
    data.isProvoked = true;
  }
  const acidTime = Math.min(dt, Math.max(data.poison, data.puddle));
  const burnTime = Math.min(dt, data.burn);
  damageZombie(data, "acid", acidTime * ACID.dps * damage);
  damageZombie(data, "flame", burnTime * BURN.dps * damage);
  if (!inPuddle) data.puddle = Math.max(0, data.puddle - dt);
  data.poison = Math.max(0, data.poison - dt);
  data.burn = Math.max(0, data.burn - dt);
  const slowedTime = Math.min(dt, data.slow);
  data.slow = Math.max(0, data.slow - dt);
  data.dodgeCooldown = Math.max(0, data.dodgeCooldown - dt);
  if (data.regenDelay > 0) data.regenDelay = Math.max(0, data.regenDelay - dt);
  else if (data.specialType === "wood" && data.hp > 0) {
    data.hp = Math.min(data.maxHp, data.hp + data.maxHp * 0.045 * dt);
  }
  if (dt <= 0) return 1;
  const reduction = 0.6 * Math.max(slowedTime, honeyTime, stickyTime)
    + 0.1 * Math.max(honeyTime, stickyTime) + 0.2 * stickyTime;
  return 1 - reduction / dt;
}
