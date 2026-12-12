/**
 * Intrinsic size of the home page travel map PNGs. Declared on the `<img>`
 * tags so the browser reserves space before they load; a test checks the real
 * PNG headers against these values.
 */
export const TRAVEL_MAP_IMAGE_SIZE = { width: 1280, height: 640 } as const;

/** Public URLs of the map PNGs, keyed by colour scheme. */
export const TRAVEL_MAP_IMAGE_SOURCES = {
  light: "/images/visited-locations-light.png",
  dark: "/images/visited-locations-dark.png",
} as const;
