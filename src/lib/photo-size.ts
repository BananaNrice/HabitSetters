// How big uploaded photos are. No imports, so tests can load it.

// Photos are shrunk so their longest side is at most this many pixels before upload. That is still
// sharp full screen on an iPhone, and keeps a photo around 150 to 300 KB instead of about 1 MB.
export const MAX_SIDE = 1280;
export const PHOTO_QUALITY = 0.7;

/**
 * The resize that keeps the longest side at most `max` pixels, or null when the photo is already
 * small enough. Only one side is given, so the photo keeps its shape.
 */
export function fitWithin(width: number, height: number | undefined, max = MAX_SIDE): { width: number } | { height: number } | null {
  const h = height ?? width;
  if (width <= max && h <= max) return null;
  return width >= h ? { width: max } : { height: max };
}
