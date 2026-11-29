export function mainTabBarInset(tablet: boolean, bottomInset: number): number {
  const barH = tablet ? 64 : 56;
  return barH + Math.max(bottomInset, 6) + 4;
}
