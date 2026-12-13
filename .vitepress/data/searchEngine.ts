import MiniSearch from "minisearch";
import type { SearchItem } from "@typedefs";
import { data as postItems } from "../content/posts/search.data.ts";
import { data as staticItems } from "./staticSearch.data.ts";
import { mergeSearchIndex, SEARCH_PANEL_SIZE } from "./searchIndex.ts";

export const TITLE_BOOST = 3;
export const KEYWORD_BOOST = 2;
// Below the title and keyword boosts so a generic heading ("The takeaway")
// weighs less than a match on what the post is about. MiniSearch scores each
// field's term rarity separately, so this lowers the weight rather than
// guaranteeing an order against every possible corpus.
export const HEADINGS_BOOST = 0.5;

// AppSearch dynamic-imports this module the first time the panel opens. The
// post index and MiniSearch grow with every post, and loading them eagerly put
// them in every page's startup JS (and the index build in its hydration),
// which is what pushed /posts/ under the Lighthouse performance floor.
export type SearchEngine = {
  items: SearchItem[];
  search: (_query: string) => SearchItem[];
};

export function createSearchEngine(): SearchEngine {
  const items = mergeSearchIndex(staticItems, postItems);
  const index = new MiniSearch<SearchItem & { id: number }>({
    fields: ["title", "desc", "kw", "headings"],
    storeFields: ["type", "title", "desc", "href"],
    searchOptions: {
      boost: {
        title: TITLE_BOOST,
        kw: KEYWORD_BOOST,
        headings: HEADINGS_BOOST,
      },
      fuzzy: 0.2,
      prefix: true,
    },
  });
  index.addAll(items.map((item, id) => ({ ...item, id })));

  return {
    items,
    search: (query) =>
      index
        .search(query)
        .slice(0, SEARCH_PANEL_SIZE) as unknown as SearchItem[],
  };
}
