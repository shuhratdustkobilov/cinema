// Favor common colors, while keeping neutral and low-light scenes usable.
export function artworkTone(pixels: Uint8ClampedArray): string | null {
  const bins = new Map<number, { sums: number[]; weight: number }>();
  for (let i = 0; i < pixels.length; i += 4) {
    const r = pixels[i], g = pixels[i + 1], b = pixels[i + 2];
    const high = Math.max(r, g, b);
    if (pixels[i + 3] < 128 || high < 12) continue;
    const weight = 0.1 + (high - Math.min(r, g, b)) / high;
    const key = (r >> 5) * 64 + (g >> 5) * 8 + (b >> 5);
    const bin = bins.get(key) ?? { sums: [0, 0, 0], weight: 0 };
    bin.sums[0] += r * weight;
    bin.sums[1] += g * weight;
    bin.sums[2] += b * weight;
    bin.weight += weight;
    bins.set(key, bin);
  }
  const best = Array.from(bins.values()).sort((a, b) => b.weight - a.weight)[0];
  if (!best) return null;
  const rgb = best.sums.map(value => value / best.weight);
  // Cap even the brightest channel at 54 to preserve white text contrast.
  const scale = Math.min(0.8, 44 / Math.max(...rgb));
  return "#" + rgb.map(value => Math.round(10 + scale * value).toString(16).padStart(2, "0")).join("");
}
