import { FARM, eggPrice } from "./apiary.js";
import { weapons } from "./config.js";

const el = id => document.getElementById(id);

export function bindFarmUI(actions) {
  el("close-pack").onclick = actions.close;
  el("buy-vehicle").onclick = actions.vehicle;
  el("buy-egg").onclick = actions.egg;
  el("sell-honey").onclick = actions.sell;
  el("tab-weapons").onclick = () => selectTab(false);
  el("tab-farm").onclick = () => selectTab(true);
}

export function selectTab(farm) {
  el("tab-farm").setAttribute("aria-pressed", String(farm));
  el("tab-weapons").setAttribute("aria-pressed", String(!farm));
  el("shop-items").hidden = farm;
  el("farm-items").hidden = !farm;
}

export function refreshFarmShop(farm, money, honey, sale) {
  el("shop-money").textContent = "$" + money;
  const egg = el("buy-egg");
  const full = farm.bees.length >= FARM.maxBees;
  egg.disabled = full || !!farm.egg || money < eggPrice(farm);
  egg.textContent = full ? "5/5 бджіл" : farm.egg === "packed" ? "Куплено"
    : farm.egg === "incubating" ? "В інкубаторі" : farm.egg === "carried" ? "У Сані" : "$" + eggPrice(farm);
  el("buy-vehicle").disabled = farm.vehicleHp > 0 || money < FARM.vehiclePrice;
  el("buy-vehicle").textContent = farm.vehicleHp > 0 ? Math.ceil(farm.vehicleHp) + " HP" : "$" + FARM.vehiclePrice;
  el("sale-info").textContent = "У запасі " + honey + ". Продай весь запас або залиш його для HONEY CANNON. Заряджений мед збережеться.";
  el("sell-honey").disabled = !honey;
  el("sell-honey").textContent = honey ? "Продати за $" + sale : "Немає меду";
}

export function showPack(farm, honey, owned, image, swap) {
  el("backpack").hidden = false;
  el("pack-stock").innerHTML = [
    ["Деревина", farm.wood], ["Мед", honey], ["Бджоли", farm.bees.length + " / " + FARM.maxBees],
  ].map(([name, count]) => "<span>" + name + "<strong>" + count + "</strong></span>").join("");
  const guide = [];
  if (farm.egg === "packed") guide.push("Віднеси яйце в інкубатор ліворуч від старту [E].");
  else if (farm.egg === "carried") guide.push("Зупини Саню, доки він не добіг до бар’єра!");
  else if (farm.egg) guide.push("Захищай яйце від Сані до вилуплення.");
  else if (!farm.bees.length) guide.push("Купи яйце в магазині на вкладці «Пасіка й транспорт».");
  if (!farm.hive) guide.push("Зрубай " + FARM.woodCost + " дерев і збудуй вулик праворуч від старту [E].");
  else guide.push("У вулику " + farm.stock + " / " + FARM.capacity + " меду. Збери його [E] та продай в магазині або заряди гармату [R].");
  el("pack-guide").textContent = guide.join(" ");
  const list = el("pack-swap");
  const gun = owned.find(id => !farm.slots.includes(id));
  if (!gun) {
    list.textContent = "Запасної зброї немає. Після купівлі HONEY CANNON з’явиться тут.";
    return;
  }
  list.innerHTML = "У рюкзаку лежить <b>" + weapons[gun].name + "</b>. Вибери нижче, яку зброю покласти в рюкзак замість неї.<br>";
  farm.slots.forEach((id, i) => {
    if (!owned.includes(id)) return;
    const button = document.createElement("button");
    button.innerHTML = "[" + (i + 1) + '] <img alt="" src="' + image(id) + '">' + weapons[id].name;
    button.onclick = () => swap(i);
    list.appendChild(button);
  });
}

export function hidePack() {
  el("backpack").hidden = true;
}

export function distance(a, b) {
  return Math.hypot(a.x - b.x, a.z - b.z);
}

export function interaction(farm, player, vehicle) {
  if (farm.riding) return "exit";
  if (farm.egg === "packed" && distance(player, FARM.nest) <= 3) return "place";
  if (distance(player, FARM.hive) <= 3 && (farm.hive ? farm.stock : farm.wood >= FARM.woodCost)) {
    return farm.hive ? "collect" : "build";
  }
  if (farm.vehicleHp && distance(player, vehicle) <= 3) return "ride";
  return null;
}

const actions = {
  exit: "Злізти з туалета", ride: "Сісти на туалет", place: "Поставити яйце",
  build: "Збудувати вулик за " + FARM.woodCost + " од. деревини", collect: "Зібрати мед",
};

export function farmHUD(farm, player, yaw, vehicle, thief, time, notice, theft) {
  function marker(label, pos) {
    const angle = Math.atan2(pos.x - player.x, player.z - pos.z) + yaw;
    const arrow = "↑↗→↘↓↙←↖"[(Math.round(angle * 4 / Math.PI) + 8) % 8];
    return label + " " + arrow + " " + Math.ceil(distance(player, pos)) + " м";
  }
  const lines = [];
  if (farm.egg === "packed") lines.push(marker("Інкубатор", FARM.nest));
  if (farm.egg === "incubating") {
    lines.push(marker("Яйце " + time, FARM.nest));
    if (thief) lines.push(marker("Саня наближається", thief.position));
  }
  if (farm.egg === "carried" && thief) lines.push(marker("Зупини Саню!", thief.position));
  if (farm.hive) {
    lines.push(marker("Вулик " + farm.stock + "/" + FARM.capacity, FARM.hive));
    if (farm.stock >= FARM.capacity) lines.push("Збери мед із вулика!");
  } else if (farm.bees.length || farm.egg || farm.wood >= FARM.woodCost) {
    lines.push(marker("Вулик · дерево " + farm.wood + "/" + FARM.woodCost, FARM.hive));
  }
  if (farm.vehicleHp) {
    const label = "Туалет · " + Math.ceil(farm.vehicleHp) + " HP";
    lines.push(farm.riding ? label : marker(label, vehicle));
  }
  const action = interaction(farm, player, vehicle);
  let prompt = action ? "[E] " + actions[action] : "";
  if (!prompt && distance(player, FARM.nest) <= 3 && !farm.egg && farm.bees.length < FARM.maxBees) prompt = "Купи яйце в магазині";
  if (!prompt && distance(player, FARM.hive) <= 3 && !farm.hive) prompt = "Деревина для вулика · " + farm.wood + "/" + FARM.woodCost;
  const hud = lines.join("\n");
  if (el("farm-hud").textContent !== hud) el("farm-hud").textContent = hud;
  if (el("farm-prompt").textContent !== (notice || prompt)) el("farm-prompt").textContent = notice || prompt;
  if (el("theft").hidden === theft) el("theft").hidden = !theft;
}
