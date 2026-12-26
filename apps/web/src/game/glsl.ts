/** A number as GLSL writes it: `1` is an integer there, and does not mix with floats. */
export function glFloat(value: number): string {
  return Number.isInteger(value) ? `${value}.0` : String(value);
}
