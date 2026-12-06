export class Game {
  constructor(frame) {
    this.frame = frame;
    this.previous = 0;
    this.running = false;
  }
  resetClock() { this.previous = 0; }
  start() {
    if (this.running) return;
    this.running = true;
    const tick = time => {
      const dt = this.previous ? Math.min(.032, (time - this.previous) / 1000) : 0;
      this.previous = time;
      this.frame(dt);
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  }
}
