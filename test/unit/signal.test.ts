import { describe, expect, test } from "bun:test";
import { parseSignal } from "../../src/signal";

describe("matchmaking signals", () => {
  test("matched reads the nested country code", () => {
    expect(
      parseSignal({
        t: "matched",
        country: { code: "kr", name: "South Korea" },
        code: "KR",
        name: "South Korea",
      }),
    ).toEqual({ type: "matched", country: "KR" });
  });

  test("matched falls back to the top-level code", () => {
    expect(parseSignal({ t: "matched", code: "JP" })).toEqual({ type: "matched", country: "JP" });
  });

  test("invalid country codes become null", () => {
    expect(parseSignal({ t: "matched", country: { code: "Korea" } })).toEqual({
      type: "matched",
      country: null,
    });
  });

  test("control frames pass through", () => {
    for (const type of ["waiting", "next", "stop", "peer-left"] as const) {
      expect(parseSignal({ t: type })).toEqual({ type });
    }
  });

  test("unknown frames are ignored", () => {
    expect(parseSignal({ t: "message", text: "hi" })).toBeNull();
    expect(parseSignal({ type: "OPEN" })).toBeNull();
    expect(parseSignal("hello")).toBeNull();
    expect(parseSignal(null)).toBeNull();
  });
});
