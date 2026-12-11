import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, it, expect } from "vitest";
import { TRAVEL_MAP_IMAGE_SIZE } from "../../theme/utils/travelMap";

const IMAGES_DIR = "public/images";
const MAP_VARIANTS = ["light", "dark"];
// A PNG starts with an 8-byte signature, then the IHDR chunk: 4-byte length,
// 4-byte type, then big-endian width and height as 32-bit integers.
const PNG_SIGNATURE = Buffer.from([
  0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a,
]);
const IHDR_TYPE_OFFSET = 12;
const IHDR_WIDTH_OFFSET = 16;
const IHDR_HEIGHT_OFFSET = 20;
const IHDR_END_OFFSET = 24;

function readPngSize(fileName: string) {
  const header = readFileSync(
    join(process.cwd(), IMAGES_DIR, fileName),
  ).subarray(0, IHDR_END_OFFSET);
  expect(header.subarray(0, PNG_SIGNATURE.length)).toEqual(PNG_SIGNATURE);
  expect(
    header.subarray(IHDR_TYPE_OFFSET, IHDR_WIDTH_OFFSET).toString("ascii"),
  ).toBe("IHDR");
  return {
    width: header.readUInt32BE(IHDR_WIDTH_OFFSET),
    height: header.readUInt32BE(IHDR_HEIGHT_OFFSET),
  };
}

describe("home page travel map images", () => {
  it.each(MAP_VARIANTS)(
    "keeps the %s map PNG at the size the component declares",
    (variant) => {
      expect(readPngSize(`visited-locations-${variant}.png`)).toEqual(
        TRAVEL_MAP_IMAGE_SIZE,
      );
    },
  );
});
