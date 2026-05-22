export function logicalToPhysical(value: number, scaleFactor: number): number {
  return Math.round(value * scaleFactor);
}

export function physicalToLogical(value: number, scaleFactor: number): number {
  if (scaleFactor <= 0) {
    return value;
  }
  return value / scaleFactor;
}

export function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}
