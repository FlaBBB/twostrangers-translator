import { describe, expect, test } from "bun:test";
import { countryFromText, createSession, isMatchNote, isPeerLeftNote } from "../../src/session";

describe("session notes", () => {
  test("reads the country from the flag", () => {
    expect(countryFromText("🇯🇵 Stranger from Japan.")).toBe("JP");
    expect(countryFromText("🇧🇷 Stranger from Brazil.")).toBe("BR");
  });

  test("handles notes without a flag", () => {
    expect(countryFromText("Stranger from Japan.")).toBeNull();
    expect(countryFromText("Connected. Say hi.")).toBeNull();
  });

  test("detects match and peer-left notes", () => {
    expect(isMatchNote("Connected. Say hi.")).toBe(true);
    expect(isMatchNote("🇰🇷 Stranger from South Korea.")).toBe(true);
    expect(isMatchNote("The stranger left.")).toBe(false);
    expect(isPeerLeftNote("The stranger left.")).toBe(true);
  });

  test("new sessions start on until the country resolver runs", () => {
    const a = createSession();
    const b = createSession();
    expect(a.override).toBe("on");
    expect(a.manual).toBe(false);
    expect(a.country).toBeNull();
    expect(a.id).not.toBe(b.id);
  });
});
