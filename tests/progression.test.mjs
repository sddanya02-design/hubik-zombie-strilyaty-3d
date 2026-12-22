import test from "node:test";
import assert from "node:assert/strict";
import { MAX_LEVEL, MAX_RANK, playerStats, xpNeeded, newProgress, grantKillXP, offerUpgrades,
  takeUpgrade, canReroll, rerollUpgrades, scaledWhole, zombieSpeedFactor, zombieGrowth, scaleZombie } from "../js/progression.js";
import { ACID, directHit, newEffects, tickEffects } from "../js/combat.js";

test("level one starts with one pick and no XP", () => {
  const p = newProgress();
  assert.equal(p.level, 1);
  assert.equal(p.xp, 0);
  assert.equal(p.pending, 1);
  offerUpgrades(p);
  assert.equal(new Set(p.choices).size, 3);
  assert.ok(takeUpgrade(p, p.choices[0]));
  assert.equal(p.pending, 0);
  assert.equal(p.level, 1);
  assert.deepEqual(p.choices, []);
});

test("rewards carry over across multiple levels and choices are queued", () => {
  const p = newProgress();
  offerUpgrades(p);
  takeUpgrade(p, p.choices.find(k => k !== "experience"));
  grantKillXP(p, 112);
  assert.equal(p.xp, 44.8);
  assert.equal(p.level, 1);
  grantKillXP(p, 175);
  assert.equal(p.level, 3);
  assert.equal(p.xp, 12.8);
  assert.equal(p.pending, 2);
  offerUpgrades(p);
  assert.equal(takeUpgrade(p, "unknown"), false);
  assert.ok(takeUpgrade(p, p.choices[0]));
  assert.equal(p.pending, 1);
  assert.equal(p.choices.length, 3);
  assert.ok(takeUpgrade(p, p.choices[0]));
  assert.equal(p.pending, 0);
});

test("XP per dollar grows from 0.4 to 0.5 with five additive XP ranks", () => {
  for (let rank = 0; rank <= MAX_RANK; rank++) {
    const p = newProgress();
    p.ranks.experience = rank;
    for (let i = 0; i < 50; i++) grantKillXP(p, 1);
    assert.equal(p.xp, 20 + rank);
  }
});

test("reroll is limited to once per run and prioritizes unseen cards", () => {
  const p = newProgress();
  offerUpgrades(p);
  const initial = p.choices;
  assert.equal(rerollUpgrades(p), true);
  assert.ok(p.choices.every(k => !initial.includes(k)));
  const next = p.choices;
  assert.equal(rerollUpgrades(p), false);
  assert.equal(p.choices, next);
  takeUpgrade(p, next[1]);
  grantKillXP(p, 125);
  offerUpgrades(p);
  assert.equal(canReroll(p), false);
  assert.equal(newProgress().reroll, true);
});

test("30 levels grant exactly 30 picks, with no duplicate or maxed cards", () => {
  const p = newProgress();
  grantKillXP(p, 999999);
  assert.equal(p.pending, 30);
  assert.equal(p.level, 30);
  offerUpgrades(p);
  for (let level = 1; level <= MAX_LEVEL; level++) {
    if (level > 1 && level < MAX_LEVEL) assert.ok(xpNeeded(level) > xpNeeded(level - 1));
    assert.equal(p.choices.length, 3);
    assert.equal(new Set(p.choices).size, 3);
    assert.ok(p.choices.every(key => p.ranks[key] < MAX_RANK));
    assert.ok(takeUpgrade(p, p.choices[0]));
  }
  grantKillXP(p, 100);
  assert.equal(p.pending, 0);
  assert.equal(p.xp, 0);
  const ranks = Object.values(p.ranks);
  assert.equal(ranks.length, 11);
  assert.ok(ranks.every(r => r <= MAX_RANK));
  assert.equal(ranks.reduce((a,b) => a+b), 30);
});

test("money and magazine sizes round half up from the original base", () => {
  const { ranks } = newProgress();
  const sizes = base => Array.from({length:6}, (_,magazine) =>
    scaledWhole(base,playerStats({...ranks,magazine}).magazine));
  assert.deepEqual(sizes(6), [6,7,7,8,8,9]);
  assert.deepEqual(sizes(1), [1,1,1,1,1,2]);
  assert.deepEqual(sizes(25), [25,28,30,33,35,38]);
  assert.deepEqual(sizes(100), [100,110,120,130,140,150]);
  const rewards = Array.from({length:6}, (_,money) =>
    scaledWhole(50, playerStats({...ranks,money}).money));
  assert.deepEqual(rewards,[50,53,55,58,60,63]);
  assert.equal(scaledWhole(8,1.05),8);
  assert.equal(scaledWhole(8,1.10),9);
});

test("speed changes preserve stone, iron and tungsten movement", () => {
  for (const type of ["iron","stone","tungsten"]) assert.equal(zombieSpeedFactor(type), 1);
  for (const type of [null,"wind","aluminium","wood","sanya","fire","ice"]) {
    assert.equal(zombieSpeedFactor(type), 0.8);
  }
});

test("all eleven modifiers are additive and all sources of damage can be halved", () => {
  const { ranks } = newProgress();
  assert.equal(playerStats(ranks).health, 100);
  for (const key of Object.keys(ranks)) ranks[key] = 5;
  assert.deepEqual(playerStats(ranks), {
    health: 200, damage: 1.5, speed: 1.5, reload: 1.5, delay: 0.5,
    armor: 0.5, magazine: 1.5, experience: 1.25, velocity: 1.5, money: 1.25, duration: 1.5,
  });
});

test("upgrades scale poison, puddle residue, burning, water slow and periodic damage", () => {
  const data = { ...newEffects(), hp: 500, specialType: "iron" };
  directHit(data, "acid", 0, false, 1.5);
  assert.equal(data.poison, 5.25);
  directHit(data, "water", 1, false, 1.5);
  assert.equal(data.slow, 2.25);
  const before = data.hp;
  tickEffects(data, 1, true, 1.5, 1.5);
  assert.equal(data.puddle, 3);
  assert.equal(before - data.hp, 1.5 * 3 * ACID.dps);
  directHit(data, "flame", 10, false, 1.5);
  assert.equal(data.burn, 0);
  data.specialType = "wood";
  directHit(data, "flame", 10, false, 1.5);
  assert.equal(data.burn, 9);
});

test("zombie growth starts after seven minutes and preserves the injured HP fraction", () => {
  const data = { hp: 35, maxHp: 100, baseHp: 100, baseDamage: 8 };
  for (const [seconds,hp,damage] of [[0,100,8],[419,100,8],[420,100,8],[870,175,11],[1320,250,14],[9000,250,14]]) {
    scaleZombie(data,zombieGrowth(seconds));
    assert.equal(data.maxHp, hp);
    assert.equal(data.damage, damage);
    assert.ok(Math.abs(data.hp / hp - 0.35) < 1e-9);
  }
});
