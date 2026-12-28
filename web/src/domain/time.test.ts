import { expect, it } from "vitest";
import { formatDuration } from "./time";
it("preserves short inspection windows and fractional hours without rounding", () => {
  expect(formatDuration(10n)).toBe("10 seconds");
  expect(formatDuration(3661n)).toBe("1 hour 1 minute 1 second");
  expect(formatDuration(86400n)).toBe("1 day");
  expect(formatDuration(0n)).toBe("0 seconds");
  expect(() => formatDuration(-1n)).toThrow();
});
