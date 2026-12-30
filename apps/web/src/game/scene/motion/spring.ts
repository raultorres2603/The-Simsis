/** A critically damped spring: gets there as fast as it can without passing by, and starts smoothly. */
export class Spring {
  value = 0;
  private speed = 0;

  /** `rate` per second: most of the way is done after `4 / rate` seconds. */
  constructor(private readonly rate: number) {}

  snap(target: number): void {
    this.value = target;
    this.speed = 0;
  }

  follow(target: number, delta: number): number {
    const fade = Math.exp(-this.rate * delta);
    const away = this.value - target;
    const pull = this.speed + away * this.rate;
    this.value = target + (away + pull * delta) * fade;
    this.speed = (this.speed - pull * this.rate * delta) * fade;
    return this.value;
  }
}
