/**
 * TASK-096: the time that sheets of cloth take (curtains, clothes in the hands), for the budget
 * they share with the clothes people wear.
 */
let spentMs = 0;

export function spendOnSheets(ms: number): void {
  spentMs += ms;
}

/** What they have taken since the last call. */
export function takeSheetMs(): number {
  const taken = spentMs;
  spentMs = 0;
  return taken;
}
