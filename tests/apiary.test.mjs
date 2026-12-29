import test from "node:test";
import assert from "node:assert/strict";
import {
  newFarm, FARM, purchaseEgg, eggPrice, placeEgg, takeEgg, resolveTheft, incubate,
  buildHive, collectHoney, tendBee, swapWeapon, absorbHit,
} from "../js/apiary.js";
import { chooseType, newEffects, directHit, tickEffects } from "../js/combat.js";

test("one egg per run through purchase, incubation, rescue and theft", () => {
  const farm = newFarm();
  const price = eggPrice(farm);
  assert.equal(purchaseEgg(farm, price - 1), 0);
  assert.equal(purchaseEgg(farm, price), price);
  assert.equal(purchaseEgg(farm, 10000), 0);
  assert.equal(incubate(farm, 180), false);
  assert.equal(placeEgg(farm), true);
  assert.equal(purchaseEgg(farm, 10000), 0);
  assert.equal(incubate(farm, 120), false);
  assert.equal(takeEgg(farm, 0), true);
  assert.equal(takeEgg(farm, 1), false);
  assert.equal(purchaseEgg(farm, 10000), 0);
  assert.equal(incubate(farm, 100), false);
  assert.equal(resolveTheft(farm, 1, false), false);
  assert.equal(resolveTheft(farm, 0, true), true);
  assert.equal(farm.hatchTime, 60);
  assert.equal(takeEgg(farm, 2), true);
  assert.equal(resolveTheft(farm, 2, false), true);
  assert.equal(farm.egg, null);
  assert.ok(purchaseEgg(farm, 10000) > price);
});

test("five bees, 180 seconds each, no extra purchase", () => {
  const farm = newFarm();
  let price = 0;
  for (let i = 0; i < 5; i++) {
    const paid = purchaseEgg(farm, 100000);
    assert.ok(paid > price);
    price = paid;
    placeEgg(farm);
    assert.equal(incubate(farm, 179.99), false);
    assert.equal(incubate(farm, 0.02), true);
    assert.equal(farm.bees.length, i + 1);
  }
  assert.equal(purchaseEgg(farm, 100000), 0);
});

test("bees visit flowers after crafting and wait for space to unload", () => {
  const farm = newFarm();
  purchaseEgg(farm, 1000);
  placeEgg(farm);
  incubate(farm, 180);
  const bee = farm.bees[0];
  tendBee(farm, bee, 300, true);
  assert.equal(bee.phase, "idle");
  assert.equal(farm.stock, 0);
  assert.equal(buildHive(farm), false);
  farm.wood = FARM.woodCost + 1;
  assert.equal(buildHive(farm), true);
  assert.equal(buildHive(farm), false);
  assert.equal(farm.wood, 1);
  for (const phase of ["home", "ready", "out", "gather", "return", "process"]) {
    tendBee(farm, bee, 5, true);
    assert.equal(bee.phase, phase);
  }
  farm.stock = FARM.capacity;
  tendBee(farm, bee, 10, true);
  assert.equal(bee.phase, "process");
  assert.equal(collectHoney(farm), FARM.capacity);
  tendBee(farm, bee, .05, true);
  assert.equal(collectHoney(farm), 1);
  assert.equal(collectHoney(farm), 0);
});

test("the spare gun swaps only with purchased weapons in the nine slots", () => {
  const farm = newFarm();
  const owned = [1, 4, 10];
  assert.equal(swapWeapon(farm, [1], 0), false);
  assert.equal(swapWeapon(farm, owned, 1), false);
  assert.equal(swapWeapon(farm, owned, 9), false);
  assert.equal(swapWeapon(farm, owned, 3), true);
  assert.equal(farm.slots[3], 10);
  assert.equal(swapWeapon(farm, owned, 0), true);
  assert.equal(farm.slots[0], 4);
  assert.equal(farm.slots.length, 9);
  assert.equal(new Set(farm.slots).size, 9);
});

test("vehicle absorbs only available HP and dismounts when broken", () => {
  const farm = newFarm();
  farm.vehicleHp = 3;
  assert.equal(absorbHit(farm, 10), 10);
  farm.riding = true;
  assert.equal(absorbHit(farm, 10), 8);
  assert.equal(farm.vehicleHp, 1);
  assert.equal(absorbHit(farm, 10), 9);
  assert.equal(farm.vehicleHp, 0);
  assert.equal(farm.riding, false);
});

test("honey slows every type even with damage immunity and lasts one second after exit", () => {
  for (const specialType of ["iron", "aluminium", "tungsten", "stone", "wind", "slime", "sanya", null]) {
    const z = { specialType, hp: 100, knockbackResist: 1, ...newEffects() };
    const immune = ["iron", "aluminium", "tungsten", "stone"].includes(specialType);
    assert.equal(directHit(z, "honey", 10, true), immune ? 0 : 12.5);
    const speed = (dt, pool = false) => +tickEffects(z, dt, false, 1.5, 1, pool).toFixed(3);
    assert.equal(speed(.5), .3);
    assert.equal(speed(4, true), .1);
    assert.equal(speed(.75), .1);
    assert.equal(speed(.25), .1);
    assert.equal(speed(.1), 1);
    assert.equal(z.hp, immune ? 100 : 87.5);
  }
});

test("slime starts at 3:30, between stone and the earliest metal", () => {
  const possible = sec => new Set(Array.from({ length: 1000 }, (_, i) => chooseType(i / 1000, .6, sec, 0)));
  assert.equal(possible(209).has("slime"), false);
  assert.ok(possible(210).has("slime"));
  assert.ok(possible(210).has("stone"));
  assert.equal(possible(239).has("aluminium"), false);
  assert.ok(possible(240).has("aluminium"));
});
