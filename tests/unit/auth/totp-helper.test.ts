import { describe, expect, it } from "vitest";
import { base32Decode, totp, wrongTotp } from "../../e2e/totp";

// The TOTP helper of the end-to-end specs (tests/e2e/totp.ts) against the
// test vectors of RFC 6238 (SHA-1, key « 12345678901234567890 »), cut to the
// 6 digits an authenticator app shows.

const KEY = "GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ";

describe("TOTP helper of the specs", () => {
  it("decodes a base32 key", () => {
    expect(base32Decode(KEY).toString("ascii")).toBe("12345678901234567890");
    expect(base32Decode("gezd gnbv gy3t qojq gezd gnbv gy3t qojq").toString("ascii")).toBe(
      "12345678901234567890",
    );
    expect(() => base32Decode("1nvalid!")).toThrow();
  });

  it("gives the codes of RFC 6238", () => {
    expect(totp(KEY, 59_000)).toBe("287082");
    expect(totp(KEY, 1_111_111_109_000)).toBe("081804");
    expect(totp(KEY, 1_111_111_111_000)).toBe("050471");
    expect(totp(KEY, 1_234_567_890_000)).toBe("005924");
    expect(totp(KEY, 2_000_000_000_000)).toBe("279037");
    expect(totp(KEY, 20_000_000_000_000)).toBe("353130");
  });

  it("a wrong code is none of the codes around now", () => {
    const at = 1_234_567_890_000;
    const wrong = wrongTotp(KEY, at);
    expect(wrong).toMatch(/^[0-9]{6}$/);
    for (const drift of [-30_000, 0, 30_000]) expect(wrong).not.toBe(totp(KEY, at + drift));
  });
});
