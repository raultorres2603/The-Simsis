import { createColliders } from '../../cloth/clothColliders';
import { createClothModel } from '../../cloth/clothModel';
import { FABRICS } from '../../cloth/fabrics';
import { spendOnSheets } from '../../cloth/sheetClock';
import { XpbdCloth, type ClothPose } from '../../cloth/xpbdSolver';
import { writeNormals } from './blanketMesh';
import type { BlanketShape } from './blanketShape';

/**
 * A blanket that moves as cloth while somebody pulls it (TASK-098). The shape says where it lies, and it never goes
 * under that, so it goes through nobody: the solver only says how far it swings and folds over it.
 */

/** Metres that it may be away from its shape, and at the edge that the hands hold. */
const REACH = 0.06;
const HELD_REACH = 0.012;
const STEP_SECONDS = 1 / 60;
/** Seconds that it takes to be cloth, and to lie still again. */
const FADE = { in: 0.35, out: 1.1 } as const;

export class BlanketCloth {
  private readonly solver: XpbdCloth;
  private readonly pose: ClothPose;
  private readonly solved: Float32Array;
  /** From its shape to where the cloth is. */
  private readonly offset: Float32Array;
  private readonly shown: Float32Array;
  private share = 0;
  private isMoving = false;

  constructor(private readonly shape: BlanketShape) {
    const { columns, rows, head, foot, half, hang } = shape.size;
    const count = columns * rows;
    const flat = new Float32Array(count * 3);
    for (let i = 0; i < count; i += 1) {
      const x = ((i % columns) / (columns - 1)) * (foot - head);
      const z = (Math.floor(i / columns) / (rows - 1)) * 2 * (half + hang);
      flat.set([x, 0, z], i * 3);
    }
    const reach = new Float32Array(count).fill(REACH).fill(HELD_REACH, count - columns);
    const fabric = FABRICS.wool;
    this.solver = new XpbdCloth(
      createClothModel({
        columns,
        rows,
        isRing: false,
        places: flat,
        reach,
        backstop: new Float32Array(count),
        margin: new Float32Array(count),
        fabric,
      }),
      { stepSeconds: STEP_SECONDS, drag: fabric.drag, friction: fabric.friction },
      0,
    );
    const vectors = () => new Float32Array(count * 3);
    this.pose = { targets: vectors(), normals: vectors(), colliders: createColliders(0, 0) };
    [this.solved, this.offset, this.shown] = [vectors(), vectors(), vectors()];
  }

  /** Whether it is where its shape says. */
  get isStill(): boolean {
    return this.share === 0;
  }

  /** The lower face now. `isPulled` while something moves it. */
  update(delta: number, isPulled: boolean): Float32Array {
    const drape = this.shape.places;
    if (!isPulled && this.share === 0) return drape;
    const started = performance.now();
    if (isPulled) this.solve(delta);
    this.isMoving = isPulled;
    this.share = Math.min(
      1,
      Math.max(0, this.share + (isPulled ? delta / FADE.in : -delta / FADE.out)),
    );
    const eased = this.share * this.share * (3 - 2 * this.share);
    for (let i = 0; i < drape.length; i += 1) {
      this.shown[i] = drape[i]! + this.offset[i]! * eased;
    }
    spendOnSheets(performance.now() - started);
    return this.shown;
  }

  private solve(delta: number): void {
    const { pose, solver, solved, offset, shape } = this;
    pose.targets.set(shape.places);
    writeNormals(shape.size, shape.places, pose.normals);
    if (!this.isMoving) solver.reset();
    solver.advance(delta, pose);
    solver.draw(pose, solved);
    for (let i = 0; i < solved.length; i += 1) {
      offset[i] = (solved[i]! - shape.places[i]!) * shape.freedom[Math.floor(i / 3)]!;
    }
  }
}
