/**
 * Intrinsic size of the home page travel map PNGs. Declared on the `<img>`
 * tags so the browser reserves space before they load; a test checks the real
 * PNG headers against these values.
 */
export const TRAVEL_MAP_IMAGE_SIZE = { width: 1280, height: 640 } as const;
