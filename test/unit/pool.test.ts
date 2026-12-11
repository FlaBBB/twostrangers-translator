import { describe, expect, test } from "bun:test";
import { runPool } from "../../src/pool";

const delay = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

describe("download pool", () => {
  test("runs every item without exceeding the limit", async () => {
    let active = 0;
    let peak = 0;
    const seen: number[] = [];
    await runPool([1, 2, 3, 4, 5, 6, 7], 3, async (item) => {
      active += 1;
      peak = Math.max(peak, active);
      await delay(5);
      seen.push(item);
      active -= 1;
    });
    expect(peak).toBe(3);
    expect(seen.sort((a, b) => a - b)).toEqual([1, 2, 3, 4, 5, 6, 7]);
  });

  test("a limit larger than the items still works", async () => {
    const seen: number[] = [];
    await runPool([1, 2], 8, async (item) => {
      seen.push(item);
    });
    expect(seen.sort((a, b) => a - b)).toEqual([1, 2]);
  });
});
