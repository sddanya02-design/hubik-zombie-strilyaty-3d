export const FARM = {
  hatch: 180, maxBees: 5, woodCost: 8, capacity: 40, sale: 12,
  vehiclePrice: 4500, vehicleHp: 150, vehicleSpeed: 25,
  nest: { x: -5, z: -8 }, hive: { x: 5, z: -8 },
};

export function newFarm() {
  return {
    wood: 0, bees: [], purchases: 0, egg: null, hatchTime: 0, carrier: null,
    raidDelay: 0, hive: false, stock: 0, vehicleHp: 0, riding: false,
    slots: [1, 2, 3, 4, 5, 6, 7, 8, 9],
  };
}

export function eggPrice(farm) {
  return 350 + 300 * farm.purchases + 75 * farm.purchases ** 2;
}

export function purchaseEgg(farm, money) {
  const price = eggPrice(farm);
  if (farm.egg || farm.bees.length >= FARM.maxBees || money < price) return 0;
  farm.purchases++;
  farm.egg = "packed";
  return price;
}

export function placeEgg(farm) {
  if (farm.egg !== "packed") return false;
  farm.egg = "incubating";
  farm.hatchTime = FARM.hatch;
  farm.raidDelay = 15;
  return true;
}

export function takeEgg(farm, id) {
  if (farm.egg !== "incubating") return false;
  farm.egg = "carried";
  farm.carrier = id;
  return true;
}

export function resolveTheft(farm, id, recovered) {
  if (farm.egg !== "carried" || farm.carrier !== id) return false;
  farm.carrier = null;
  farm.egg = recovered ? "incubating" : null;
  farm.raidDelay = 35;
  if (!recovered) farm.hatchTime = 0;
  return true;
}

export function incubate(farm, dt) {
  if (farm.egg !== "incubating") return false;
  farm.raidDelay -= dt;
  farm.hatchTime = Math.max(0, farm.hatchTime - dt);
  if (farm.hatchTime > 0) return false;
  farm.egg = null;
  farm.bees.push({ phase: "idle", time: 0, trip: 0 });
  return true;
}

export function buildHive(farm) {
  if (farm.hive || farm.wood < FARM.woodCost) return false;
  farm.wood -= FARM.woodCost;
  farm.hive = true;
  return true;
}

export function tendBee(farm, bee, dt, reached) {
  if (!farm.hive) return;
  bee.time = Math.max(0, bee.time - dt);
  switch (bee.phase) {
    case "idle":
      bee.phase = "home";
      break;
    case "home":
      if (reached) bee.phase = "ready";
      break;
    case "ready":
      if (farm.stock < FARM.capacity) bee.phase = "out";
      break;
    case "out":
      if (reached) {
        bee.phase = "gather";
        bee.time = 3;
      }
      break;
    case "gather":
      if (!bee.time) bee.phase = "return";
      break;
    case "return":
      if (reached) {
        bee.phase = "process";
        bee.time = 4;
      }
      break;
    case "process":
      if (!bee.time && farm.stock < FARM.capacity) {
        farm.stock++;
        bee.trip++;
        bee.phase = "ready";
      }
      break;
  }
}

export function collectHoney(farm) {
  const amount = farm.stock;
  farm.stock = 0;
  return amount;
}

export function swapWeapon(farm, owned, index) {
  const stowed = owned.find(id => !farm.slots.includes(id));
  if (!stowed || !owned.includes(farm.slots[index])) return false;
  farm.slots[index] = stowed;
  return true;
}

export function absorbHit(farm, damage) {
  if (!farm.riding) return damage;
  const blocked = Math.min(farm.vehicleHp, damage * 0.2);
  farm.vehicleHp -= blocked;
  if (!farm.vehicleHp) farm.riding = false;
  return damage - blocked;
}
