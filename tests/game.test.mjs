import test from "node:test";
import assert from "node:assert/strict";
import {
  ACID, variants, chooseType, damageZombie, directHit, impulseFactor, newEffects, tickEffects,
  shotDamage, zombieName,
} from "../js/combat.js";
import { createTerrain } from "../js/terrain.js";
import { shopHit, traceShot } from "../js/trace.js";

function enemy(specialType) {
  return { specialType, hp: 1000, maxHp: 1000, knockbackResist: 1, ...newEffects() };
}

const factors = {
  stone:     [0.5, 3, 1, 1, 0.5],
  ice:       [1, 1, 1, 0.5, 2],
  fire:      [1, 1, 1, 3, 0],
  wind:      [1, 1, 1, 1, 1],
  wood:      [1, 1, 1, 0, 2],
  iron:      [0, 0.25, 3, 0.25, 1],
  aluminium: [0.5, 0.5, 3, 0, 1.5],
  tungsten:  [0.75, 1.5, 0.25, 0, 0],
};

for (const [type, expected] of Object.entries(factors)) {
  test(type + " damage, corrosion, burn and thorns", () => {
    const sources = ["standard", "explosive", "acid", "water", "flame"];
    const actual = sources.map(src => directHit(enemy(type), src, 100) / 100);
    assert.deepEqual(actual, expected);
    const z = enemy(type);
    directHit(z, "acid", 45);
    const before = z.hp;
    tickEffects(z, 1, false);
    assert.equal(before - z.hp, ACID.dps * expected[2]);
    directHit(z, "flame", 10);
    const burns = { wood: 6, ice: 3, wind: 3 };
    assert.equal(z.burn, burns[type] ?? 0);
    assert.equal(!!variants[type].thornsImmune, !["fire", "ice"].includes(type));
    assert.equal(impulseFactor(z, "flame"), 0);
  });
}

test("water push, immunities and exactly 1.5 seconds of slow", () => {
  const iron = enemy("iron");
  directHit(iron, "water", 12);
  assert.equal(impulseFactor(iron, "standard"), 0);
  for (const kind of ["water", "explosive"]) assert.equal(impulseFactor(iron, kind), 0.25);
  assert.equal(tickEffects(iron, 1, false), 0.4);
  assert.equal(tickEffects(iron, 0.5, false), 0.4);
  assert.equal(tickEffects(iron, 0.5, false), 1);
  for (const type of ["wood", "aluminium", "tungsten"]) {
    const z = enemy(type);
    assert.equal(directHit(z, "water", 12), 0);
    assert.equal(z.slow, 0);
    assert.equal(impulseFactor(z, "water"), type === "wood" ? 1 : 0);
  }
});

test("puddle refreshes contact and lingers two seconds, independently of splash", () => {
  const z = enemy(null);
  for (let i = 0; i < 120; i++) tickEffects(z, 1 / 24, true);
  assert.equal(z.puddle, 2);
  for (let i = 0; i < 100; i++) tickEffects(z, 0.03, false);
  assert.ok(Math.abs(1000 - z.hp - ACID.dps * 7) < 1e-7);
  z.poison = ACID.poison;
  tickEffects(z, 1, true);
  tickEffects(z, 5, false);
  assert.ok(Math.abs(1000 - z.hp - ACID.dps * (7 + ACID.poison)) < 1e-7);
});

test("wood regenerates only after damage stops and never above maximum health", () => {
  const z = enemy("wood");
  damageZombie(z, "standard", 80);
  tickEffects(z, 2, false);
  assert.equal(z.hp, 920);
  z.poison = 2;
  for (let i = 0; i < 20; i++) tickEffects(z, 0.1, false);
  assert.ok(Math.abs(z.hp - 902) < 1e-7);
  for (let i = 0; i < 40; i++) tickEffects(z, 0.1, false);
  assert.ok(z.hp > 902);
  tickEffects(z, 3, false);
  assert.equal(z.hp, 1000);
});

test("wood and metals have distinct spawn requirements and rewards", () => {
  function available(seconds, trees) {
    return new Set(Array.from({ length: 1000 }, (_, i) => chooseType(i / 1000, 0.7, seconds, trees)));
  }
  assert.equal(available(900, 9).has("wood"), false);
  assert.equal(available(0, 10).has("wood"), true);
  assert.deepEqual(available(59, 0), new Set([null]));
  for (const [type, time] of [["fire", 60], ["sanya", 60], ["ice", 60], ["wind", 120], ["stone", 180]]) {
    assert.equal(available(time - 1, 0).has(type), false);
    assert.equal(available(time, 0).has(type), true);
  }
  for (const [type, time] of [["aluminium", 240], ["iron", 300], ["tungsten", 360]]) {
    assert.equal(available(time - 1, 10).has(type), false);
    assert.equal(available(time, 0).has(type), true);
    assert.ok(variants[type].reward > variants.stone.reward);
  }
  assert.ok(variants.stone.reward > variants.wood.reward);
  assert.ok(variants.wood.reward > variants.wind.reward);
});

test("terrain has high and low areas, a level shop, and blocks shots on slopes", () => {
  const t = createTerrain(150, { x: -80, z: -80 });
  let low = 0, high = 0;
  for (const h of t.heights) { low = Math.min(low, h); high = Math.max(high, h); }
  assert.ok(low < -3 && high > 3);
  assert.equal(t.heightAt(-80, -71.5), 0);
  assert.equal(t.heightAt(0, 0), 0);
  for (const [x, z] of [[14.2, -12.5], [-39.5, 108.6], [67.3, 88.4]]) {
    const y = t.heightAt(x, z);
    const d = t.groundHit({ x, y: 8, z }, { x: 0, y: -1, z: 0 }, 20);
    assert.ok(Math.abs(8 - d - y) < 0.002);
  }
  assert.ok(Number.isFinite(t.groundHit({ x: 0, y: 1, z: 0 }, { x: 1, y: 0, z: 0 }, 100)));
});

test("only wind in front of a solid hit is pierced, once per projectile", () => {
  const origin = { x: 0, y: 1, z: 0 }, dir = { x: 0, y: 0, z: -1 };
  const zombie = (id, specialType) => ({
    userData: { id, specialType }, position: { x: 0, y: 0, z: -id }, scale: { x: 1, y: 1 },
  });
  const front = zombie(3, "wind"), solid = zombie(5, "iron"), rear = zombie(7, "wind");
  const bush = { alive: false, x: 0, y: 0, z: -2, height: 2, radius: 1 };
  const trace = pierced => traceShot(origin, dir, 10, { groundHit: () => Infinity },
    [bush], [rear, front, solid], pierced);
  assert.equal(trace().zombie, solid);
  assert.deepEqual(trace().wind.map(hit => hit.zombie), [front]);
  assert.equal(trace(new Set([3])).wind.length, 0);
  bush.alive = true;
  assert.equal(trace().plant, bush);
  assert.equal(trace().wind.length, 0);
});

test("names contain every active mutation", () => {
  const both = { isStrong: true, isTank: true };
  assert.equal(zombieName(null, {}), "Звичайний зомбі");
  assert.equal(zombieName(null, both), "Сильний гігантський зомбі");
  assert.equal(zombieName(null, { ...both, isFast: true }), "Сильний швидкий гігантський зомбі");
  assert.equal(zombieName("tungsten", { isTank: true }), "Гігантський вольфрамовий зомбі");
});

test("sniper drop and boost are bounded, other weapons stay constant", () => {
  const w = { distanceScaled: true, damage: 150 };
  for (const [m, expected] of [[0, 75], [5, 75], [22.5, 112.5], [40, 150], [75, 225], [200, 225]]) {
    assert.equal(shotDamage(w, m), expected);
    assert.equal(shotDamage({ damage: 25 }, m), 25);
  }
});

test("headshots respect immunity, scale with resistance and do not multiply corrosion", () => {
  const z = enemy("iron");
  assert.equal(directHit(z, "standard", 100, true), 0);
  assert.ok(!z.isProvoked);
  assert.equal(directHit(z, "acid", 100, true), 375);
  tickEffects(z, 1, false);
  assert.equal(z.hp, 1000 - 375 - 3 * ACID.dps);
  assert.equal(directHit(enemy("stone"), "standard", 100, true), 62.5);
  assert.equal(directHit(enemy("fire"), "flame", 50, true), 0);
});

test("head region follows terrain elevation and giant scale for all direct hits", () => {
  const floor = { groundHit: () => Infinity };
  const z = { position: { x: 0, y: 2, z: -5 }, scale: { x: 1.5, y: 1.5 }, userData: {} };
  const ray = (x, y) => traceShot({ x, y, z: 0 }, { x: 0, y: 0, z: -1 }, 10, floor, [], [z]);
  assert.equal(ray(0, 4.75).headshot, true);
  assert.equal(ray(0, 3.9).headshot, false);
  assert.equal(ray(0.55, 4.75).zombie, null);
  z.userData.specialType = "wind";
  assert.equal(ray(0, 4.75).wind[0].headshot, true);
});

test("shop shield absorbs fast shots in both directions and blocks targets behind it", () => {
  const shop = { shopPos: { x: -80, y: 0, z: -80 }, shopRadius: 10, shopHeight: 10 };
  const floor = { groundHit: () => Infinity };
  for (const sign of [-1, 1]) {
    const origin = { x: -80, y: 1, z: -80 + sign * 20 }, dir = { x: 0, y: 0, z: -sign };
    const target = { userData: {}, scale: { x: 1, y: 1 }, position: { x: -80, y: 0, z: -80 - sign * 14 } };
    assert.equal(shopHit(origin, dir, 9, shop), Infinity);
    assert.equal(shopHit(origin, dir, 50, shop), 10);
    const hit = traceShot(origin, dir, 50, floor, [], [target], null, shop);
    assert.ok(hit.blocked);
    assert.equal(hit.zombie, null);
    target.position.z = -80 + sign * 15;
    const near = traceShot(origin, dir, 50, floor, [], [target], null, shop);
    assert.equal(near.blocked, false);
    assert.equal(near.zombie, target);
    assert.equal(shopHit({ ...origin, z: -80 }, dir, 1, shop), 0);
  }
});
