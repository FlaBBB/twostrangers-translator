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

  test("peer-country reads nested and top-level codes", () => {
    expect(parseSignal({ t: "peer-country", country: { code: "py", name: "Paraguay" } })).toEqual({
      type: "peer-country",
      country: "PY",
    });
    expect(parseSignal({ t: "peer-country", code: "fr" })).toEqual({
      type: "peer-country",
      country: "FR",
    });
  });

  test("invalid country codes become null", () => {
    expect(parseSignal({ t: "matched", country: { code: "Korea" } })).toEqual({
      type: "matched",
      country: null,
    });
  });

  test("control frames pass through", () => {
    for (const type of ["waiting", "next", "stop", "peer-left", "busy"] as const) {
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
