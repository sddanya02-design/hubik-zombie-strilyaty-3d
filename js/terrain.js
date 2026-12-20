function smooth(t) {
  t = Math.max(0, Math.min(1, t));
  return t * t * (3 - 2 * t);
}

function relief(x, z) {
  const u = x + 5 * Math.sin(z * 0.075);
  const v = z + 4 * Math.cos(x * 0.063);
  const hills = 2.65 * Math.sin(0.081 * u) * Math.cos(0.092 * v)
    + 1.55 * Math.cos(0.054 * u - 0.08 * v);
  const bumps = 0.56 * Math.sin(0.25 * u + 0.11 * z) * Math.sin(0.21 * v)
    + 0.075 * Math.cos(0.86 * x + 0.34 * z) * Math.sin(0.7 * z);
  const hollows = Math.max(0, Math.cos(0.142 * u) * Math.sin(0.19 * v));
  return hills + bumps - 1.85 * hollows ** 4;
}

export function createTerrain(half, shop) {
  const size = 2 * half;
  const stride = size + 1;
  const heights = new Float32Array(stride * stride);
  for (let z = -half; z <= half; z++) {
    for (let x = -half; x <= half; x++) {
      const plaza = smooth((Math.hypot(x - shop.x, z - shop.z) - 12) / 16);
      const spawn = smooth((Math.hypot(x, z) - 3) / 13);
      const edge = smooth((half - Math.max(Math.abs(x), Math.abs(z))) / 15);
      heights[(z + half) * stride + x + half] = relief(x, z) * plaza * spawn * edge;
    }
  }
  function heightAt(x, z) {
    if (Math.abs(x) >= half || Math.abs(z) >= half) return 0;
    const ix = Math.floor(x), iz = Math.floor(z);
    const u = x - ix, v = z - iz;
    const i = (iz + half) * stride + ix + half;
    const b = heights[i + stride], d = heights[i + 1];
    if (u + v <= 1) return (1 - u - v) * heights[i] + u * d + v * b;
    return (u + v - 1) * heights[i + stride + 1] + (1 - u) * b + (1 - v) * d;
  }

  function groundHit(origin, dir, length, clearance = 0) {
    const below = t => origin.y + t * dir.y - clearance <=
      heightAt(origin.x + t * dir.x, origin.z + t * dir.z);
    if (below(0)) return 0;
    const steps = Math.ceil(length / 0.4);
    for (let i = 1; i <= steps; i++) {
      let hi = i * length / steps;
      if (!below(hi)) continue;
      let lo = (i - 1) * length / steps;
      for (let j = 0; j < 8; j++) {
        const mid = (lo + hi) / 2;
        if (below(mid)) hi = mid;
        else lo = mid;
      }
      return hi;
    }
    return Infinity;
  }
  return { size, heights, heightAt, groundHit };
}
