// Kept apart from AppSearch so tests can hold the lazy import pending or make
// it fail.
export function importSearchEngine() {
  return import("../../data/searchEngine.ts");
}
