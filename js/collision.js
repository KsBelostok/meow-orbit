export function landsOnPlatform(x, y, old, vy, p) {
  return vy>=0&&old<=p.y&&y>=p.y&&x+12>p.x&&x-12<p.x+p.w;
}
