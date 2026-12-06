export class Player {
  static get jumpSpeed() { return 525; }
  static get runSpeed() { return 220; }
  static fallingVelocity(velocity, dt) {
    return velocity + 1380 * dt;
  }
}
