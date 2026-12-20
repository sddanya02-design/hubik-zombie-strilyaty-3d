function entry(o, d, x, y, z, radius, height, maxDist) {
  const dx = x - o.x, dz = z - o.z;
  if (Math.abs(dx) > radius + maxDist || Math.abs(dz) > radius + maxDist) return Infinity;
  let near = 0, far = maxDist;
  const a = d.x * d.x + d.z * d.z;
  const c = dx * dx + dz * dz - radius * radius;
  if (a < 1e-10) {
    if (c > 0) return Infinity;
  } else {
    const b = dx * d.x + dz * d.z;
    const det = b * b - a * c;
    if (det < 0) return Infinity;
    const root = Math.sqrt(det);
    near = Math.max(near, (b - root) / a);
    far = Math.min(far, (b + root) / a);
  }
  if (Math.abs(d.y) < 1e-8) {
    if (o.y < y || o.y > y + height) return Infinity;
  } else {
    const t1 = (y - o.y) / d.y, t2 = (y + height - o.y) / d.y;
    near = Math.max(near, Math.min(t1, t2));
    far = Math.min(far, Math.max(t1, t2));
  }
  return near <= far ? near : Infinity;
}

export function shopHit(origin, dir, range, shop) {
  const p = shop.shopPos;
  return entry(origin, dir, p.x, p.y, p.z, shop.shopRadius, shop.shopHeight, range);
}

export function traceShot(origin, dir, range, terrain, plants, zombies, pierced, shop) {
  let distance = terrain.groundHit(origin, dir, range);
  const shield = shop ? shopHit(origin, dir, range, shop) : Infinity;
  distance = Math.min(distance, shield);
  let headshot = false;
  let plant = null, zombie = null;
  const wind = [];
  for (const p of plants) {
    if (!p.alive) continue;
    const hit = entry(origin, dir, p.x, p.y, p.z, p.radius + 0.12, p.height, Math.min(range, distance));
    if (hit < distance) {
      plant = p;
      distance = hit;
    }
  }
  for (const z of zombies) {
    if (pierced?.has(z.userData.id)) continue;
    const pos = z.position;
    const limit = Math.min(range, distance);
    const sy = z.scale.y;
    const body = entry(origin, dir, pos.x, pos.y, pos.z, 0.56 * z.scale.x, 1.62 * sy, limit);
    const head = entry(origin, dir, pos.x, pos.y + 1.62 * sy, pos.z, 0.245 * z.scale.x, 0.45 * sy, limit);
    const hit = Math.min(body, head);
    if (hit >= distance) continue;
    if (z.userData.specialType === "wind") {
      wind.push({ zombie: z, distance: hit, headshot: head < body });
    } else {
      plant = null;
      zombie = z;
      headshot = head < body;
      distance = hit;
    }
  }
  return {
    distance, plant, zombie, headshot, blocked: shield !== Infinity && shield === distance,
    wind: wind.filter(w => w.distance < distance),
  };
}
