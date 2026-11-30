import { fileURLToPath, URL } from "node:url";
import { defineConfig, mergeConfig } from "vitest/config";
import preset from "@neon-pixels/vitest-preset/vitepress";

export default mergeConfig(
  preset,
  defineConfig({
    resolve: {
      alias: {
        "@": fileURLToPath(new URL(".vitepress", import.meta.url)),
        "@components": fileURLToPath(
          new URL(".vitepress/theme/components", import.meta.url),
        ),
        "@theme": fileURLToPath(new URL(".vitepress/theme", import.meta.url)),
        "@typedef": fileURLToPath(new URL(".vitepress/types", import.meta.url)),
        "@typedefs": fileURLToPath(
          new URL(".vitepress/types", import.meta.url),
        ),
        "@data": fileURLToPath(new URL(".vitepress/data", import.meta.url)),
        "@composables": fileURLToPath(
          new URL(".vitepress/theme/composables", import.meta.url),
        ),
        "@content": fileURLToPath(
          new URL(".vitepress/content", import.meta.url),
        ),
        "@utils": fileURLToPath(
          new URL(".vitepress/theme/utils", import.meta.url),
        ),
        "@views": fileURLToPath(
          new URL(".vitepress/theme/views", import.meta.url),
        ),
      },
    },
    test: {
      include: [".vitepress/tests/**/*.test.{js,ts}"],
      // Needs a built site; run by `npm run test:dist` after the build.
      exclude: [".vitepress/tests/dist/**"],
      // Inlined so vi.resetModules() also resets the package's per-window state.
      server: { deps: { inline: ["@neon-pixels/consent"] } },
    },
  }),
);
