export const MAX_LEVEL = 30;
const XP_PER_DOLLAR = 0.4;
export const MAX_RANK = 5;

export const upgrades = {
  health:   { name: "Макс. здоров’я", step: 20, unit: " HP", color: "#ff787d" },
  damage:   { name: "Шкода", step: 10, color: "#ff935c" },
  speed:    { name: "Швидкість руху", step: 10, color: "#52e3ed" },
  reload:   { name: "Швидкість перезарядки", step: 10, color: "#9af571" },
  delay:    { name: "Час між пострілами", step: -10, color: "#ffe062" },
  armor:    { name: "Отримана шкода", step: -10, color: "#7dafff" },
  magazine: { name: "Розмір обойми", step: 10, color: "#c294ff" },
  experience: { name: "Досвід за зомбі", step: 5, color: "#85f35b" },
  velocity: { name: "Швидкість снарядів", step: 10, color: "#ffa766" },
  money:    { name: "Грошові нагороди", step: 5, color: "#ffda56" },
  duration: { name: "Тривалість ефектів", step: 10, color: "#71f4bb" },
};

const keys = Object.keys(upgrades);

export function newProgress() {
  return {
    level: 1, xp: 0, pending: 1, reroll: true, choices: [],
    ranks: Object.fromEntries(keys.map(key => [key, 0])),
  };
}

export function bonusText(key, rank) {
  const { step, unit = "%" } = upgrades[key];
  const amount = step * rank;
  return (amount > 0 ? "+" : "") + amount + unit;
}

export function playerStats(ranks) {
  return Object.fromEntries(keys.map(key => {
    const amount = ranks[key] * upgrades[key].step;
    return [key, key === "health" ? 100 + amount : (100 + amount) / 100];
  }));
}

export function scaledWhole(base, multiplier) {
  const percent = Math.round(multiplier * 100);
  return Math.round(base * percent / 100);
}

export function xpNeeded(level) {
  return level >= MAX_LEVEL ? 0 : 45 + (level - 1) * 12;
}

export function grantKillXP(progress, reward) {
  if (progress.level === MAX_LEVEL) return;
  const xpPercent = 100 + progress.ranks.experience * upgrades.experience.step;
  progress.xp = Math.round(progress.xp * 100 + reward * XP_PER_DOLLAR * xpPercent) / 100;
  while (progress.level < MAX_LEVEL && progress.xp >= xpNeeded(progress.level)) {
    progress.xp = Math.round((progress.xp - xpNeeded(progress.level)) * 100) / 100;
    progress.level++;
    progress.pending++;
  }
  if (progress.level === MAX_LEVEL) progress.xp = 0;
}

function draw(progress, exclude = []) {
  const available = keys.filter(key => progress.ranks[key] < MAX_RANK);
  const fresh = available.filter(key => !exclude.includes(key));
  const used = available.filter(key => exclude.includes(key));
  progress.choices = [];
  while (progress.choices.length < 3 && (fresh.length || used.length)) {
    const pool = fresh.length ? fresh : used;
    const index = Math.floor(Math.random() * pool.length);
    progress.choices.push(pool.splice(index, 1)[0]);
  }
}

export function offerUpgrades(progress) {
  if (progress.pending && !progress.choices.length) draw(progress);
}

export function canReroll(progress) {
  return progress.reroll && progress.choices.length > 0 &&
    keys.some(key => progress.ranks[key] < MAX_RANK && !progress.choices.includes(key));
}

export function rerollUpgrades(progress) {
  if (!canReroll(progress)) return false;
  draw(progress, progress.choices);
  progress.reroll = false;
  return true;
}

export function takeUpgrade(progress, key) {
  if (!progress.pending || !progress.choices.includes(key) || progress.ranks[key] >= MAX_RANK) return false;
  progress.ranks[key]++;
  progress.pending--;
  progress.choices = [];
  offerUpgrades(progress);
  return true;
}

export function zombieSpeedFactor(type) {
  return type === "iron" || type === "stone" || type === "tungsten" ? 1 : 0.8;
}

export function zombieDamageFactor(growth) {
  return 1 + growth * 0.75;
}

export function zombieGrowth(seconds) {
  return Math.min(1, Math.max(0, (seconds - 420) / 900));
}

export function scaleZombie(data, growth) {
  const maxHp = data.baseHp * (1 + growth * 1.5);
  if (maxHp !== data.maxHp) {
    data.hp *= maxHp / data.maxHp;
    data.maxHp = maxHp;
  }
  data.damage = data.baseDamage * zombieDamageFactor(growth);
}
