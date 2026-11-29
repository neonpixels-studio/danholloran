import { defineConfig, globalIgnores } from "eslint/config";
import vitepress from "@neon-pixels/eslint-config/vitepress";

export default defineConfig([
  ...vitepress,
  {
    // These files render trusted markup via v-html: static SVG icons, resume
    // and theme copy, and search results escaped by highlightMatch.
    files: [
      ".vitepress/theme/components/AppSearch.vue",
      ".vitepress/theme/components/AppSocialLinks.vue",
      ".vitepress/theme/views/GrimicornNeonThemesView.vue",
      ".vitepress/theme/views/GrimicornThemesView.vue",
      ".vitepress/theme/views/ResumeView.vue",
    ],
    rules: { "vue/no-v-html": "off" },
  },
  {
    // Post frontmatter is untyped YAML, so these helpers take loosely typed
    // records. The Shiki theme JSON does not satisfy VitePress's theme type.
    files: [
      ".vitepress/config.ts",
      ".vitepress/theme/utils/generateFeed.ts",
      ".vitepress/theme/utils/loadPublishedPosts.ts",
    ],
    rules: { "@typescript-eslint/no-explicit-any": "off" },
  },
  {
    // Tests build partial fixtures and mocks of untyped frontmatter and
    // VitePress config objects, where an exact type adds noise, not safety.
    files: [
      ".vitepress/tests/helpers/mockPostFiles.ts",
      ".vitepress/tests/posts/slug-paths.test.ts",
      ".vitepress/tests/utils/archivePaths.test.ts",
      ".vitepress/tests/utils/generateFeed.test.ts",
      ".vitepress/tests/utils/generateLlmsTxt.test.ts",
      ".vitepress/tests/utils/gitLastModified.test.ts",
      ".vitepress/tests/utils/loadPublishedPosts.test.ts",
      ".vitepress/tests/utils/pageTransform.test.ts",
      ".vitepress/tests/utils/posts.test.ts",
      ".vitepress/tests/utils/sitemap.test.ts",
    ],
    rules: { "@typescript-eslint/no-explicit-any": "off" },
  },
  {
    // The harness components are throwaway wrappers declared inline per test.
    files: [
      ".vitepress/tests/composables/useFocusTrap.test.ts",
      ".vitepress/tests/utils/errorReporting.test.ts",
    ],
    rules: { "vue/one-component-per-file": "off" },
  },
  globalIgnores([
    ".vitepress/dist/**",
    ".vitepress/cache/**",
    "node_modules/**",
  ]),
]);
