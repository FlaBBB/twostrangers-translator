import { describe, expect, test } from "bun:test";
import { hasLetters, mask, unmask } from "../../src/mask";

describe("mask", () => {
  test("protects URLs", () => {
    const { text, slots } = mask("look https://example.com/a?b=1 now");
    expect(text).not.toContain("example.com");
    expect(slots[0]).toBe("https://example.com/a?b=1");
    expect(unmask(text, slots)).toEqual({ text: "look https://example.com/a?b=1 now", ok: true });
  });

  test("protects emails and handles", () => {
    const { text, slots } = mask("mail me@example.com or @someone");
    expect(unmask(text, slots).text).toBe("mail me@example.com or @someone");
  });

  test("protects inline code", () => {
    const { text, slots } = mask("run `bun test` first");
    expect(unmask(text, slots).text).toBe("run `bun test` first");
  });

  test("handles several protected spans", () => {
    const input = "a https://x.dev b @nick c user@mail.co d";
    const { text, slots } = mask(input);
    expect(slots).toHaveLength(3);
    expect(unmask(text, slots)).toEqual({ text: input, ok: true });
  });

  test("fails closed when the model drops a sentinel", () => {
    const { text, slots } = mask("see https://example.com");
    const mangled = text.replace(/X\s*\d+\s*X/gi, "");
    const result = unmask(mangled, slots);
    expect(result.ok).toBe(false);
    expect(result.text).toBe(mangled);
  });

  test("fails on duplicate sentinels", () => {
    const { slots } = mask("a https://x.dev b https://y.dev");
    const duplicated = "X0X X0X";
    expect(unmask(duplicated, slots).ok).toBe(false);
  });

  test("tolerates spaces inserted inside sentinel brackets", () => {
    const { slots } = mask("see https://example.com");
    expect(unmask("ver X 0 X", slots)).toEqual({ text: "ver https://example.com", ok: true });
  });

  test("leaves plain text untouched", () => {
    expect(mask("hello 世界").text).toBe("hello 世界");
  });
});

describe("hasLetters", () => {
  test("finds letters in any script", () => {
    expect(hasLetters("こんにちは")).toBe(true);
    expect(hasLetters("مرحبا")).toBe(true);
  });

  test("rejects digits, punctuation, emoji", () => {
    expect(hasLetters("123 !?")).toBe(false);
    expect(hasLetters("😀😀")).toBe(false);
  });
});
