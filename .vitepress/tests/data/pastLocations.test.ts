import { describe, it, expect } from "vitest";
import { PAST_LOCATIONS } from "@data/resume";

describe("PAST_LOCATIONS", () => {
  // PAST_LOCATIONS dedupes with a Set, which only drops identical object
  // references, so a repeated entry in past-locations.json survives it and the
  // footer rotation shows that city twice in a row.
  it("lists each city and state once so the footer never repeats a stop", () => {
    const keys = PAST_LOCATIONS.map(
      (location) => `${location.city}, ${location.state}`,
    );

    expect(new Set(keys).size).toBe(keys.length);
  });
});
