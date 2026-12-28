import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, it, expect } from "vitest";
import { parse } from "yaml";

// Dependabot assigns a dependency to the first group whose patterns and
// update-types match it, so these tests mirror that order against the real
// package.json to prove the coupled toolchain families land their major bumps
// together and are not swallowed by the minor/patch catch-all group.
// Paths resolve from `process.cwd()` (the repo root vitest runs in).
const VALID_UPDATE_TYPES = ["major", "minor", "patch"];
const CATCH_ALL_GROUP = "minor-and-patch";
const MAJOR_UPDATE = "major";
const MINOR_UPDATE = "minor";
const SECURITY_UPDATES = "security-updates";
const REPO_FAMILIES = ["eslint", "vue", "tailwindcss"];

type DependabotGroup = {
  "applies-to"?: string;
  patterns?: string[];
  "update-types"?: string[];
};

type DependabotUpdate = {
  "package-ecosystem": string;
  "target-branch"?: string;
  ignore?: { "dependency-name": string; "update-types"?: string[] }[];
  groups?: Record<string, DependabotGroup>;
};

type DependabotConfig = {
  updates: DependabotUpdate[];
};

type PackageManifest = {
  dependencies?: Record<string, string>;
  devDependencies?: Record<string, string>;
};

function readFromRoot(fileName: string): string {
  return readFileSync(join(process.cwd(), fileName), "utf8");
}

function readUpdate(ecosystem: string): DependabotUpdate {
  const config = parse(
    readFromRoot(".github/dependabot.yml"),
  ) as DependabotConfig;
  const update = config.updates.find(
    (candidate) => candidate["package-ecosystem"] === ecosystem,
  );
  if (!update) {
    throw new Error(`No dependabot update block for ${ecosystem}`);
  }
  return update;
}

function readNpmGroups(): Record<string, DependabotGroup> {
  return readUpdate("npm").groups ?? {};
}

function declaredPackageNames(): string[] {
  const manifest = JSON.parse(readFromRoot("package.json")) as PackageManifest;
  return [
    ...Object.keys(manifest.dependencies ?? {}),
    ...Object.keys(manifest.devDependencies ?? {}),
  ];
}

// Dependabot patterns only support `*` as a wildcard.
function matchesPattern(packageName: string, pattern: string): boolean {
  const escaped = pattern
    .split("*")
    .map((part) => part.replace(/[.+?^${}()|[\]\\]/g, "\\$&"))
    .join(".*");
  return new RegExp(`^${escaped}$`).test(packageName);
}

function acceptsUpdate(group: DependabotGroup, updateType: string): boolean {
  const updateTypes = group["update-types"];
  return !updateTypes || updateTypes.includes(updateType);
}

function groupFor(
  packageName: string,
  groups: Record<string, DependabotGroup>,
  updateType: string,
): string | undefined {
  return Object.keys(groups).find(
    (groupName) =>
      groups[groupName]["applies-to"] !== SECURITY_UPDATES &&
      acceptsUpdate(groups[groupName], updateType) &&
      (groups[groupName].patterns ?? ["*"]).some((pattern) =>
        matchesPattern(packageName, pattern),
      ),
  );
}

describe("dependabot.yml groups", () => {
  it("lands the major bumps of every coupled toolchain package declared in package.json in one group per family", () => {
    const groups = readNpmGroups();
    const expectedFamilies: Record<string, string> = {
      vitest: "vite-vitepress",
      "@vitest/ui": "vite-vitepress",
      vitepress: "vite-vitepress",
      "@vitejs/plugin-vue": "vite-vitepress",
      eslint: "eslint",
      "@eslint/js": "eslint",
      "eslint-plugin-vue": "eslint",
      "eslint-config-prettier": "eslint",
      "typescript-eslint": "eslint",
      typescript: "eslint",
      vue: "vue",
      "vue-tsc": "vue",
      "@vue/test-utils": "vue",
      tailwindcss: "tailwindcss",
      "@tailwindcss/vite": "tailwindcss",
    };
    const declared = declaredPackageNames();

    for (const [packageName, family] of Object.entries(expectedFamilies)) {
      expect(declared, `${packageName} should be declared`).toContain(
        packageName,
      );
      expect(groupFor(packageName, groups, MAJOR_UPDATE), packageName).toBe(
        family,
      );
    }
  });

  it("does not filter update types on coupled families so major bumps stay grouped", () => {
    const groups = readNpmGroups();

    const groupsBeforeCatchAll = Object.keys(groups).slice(
      0,
      Object.keys(groups).indexOf(CATCH_ALL_GROUP),
    );

    expect(groupsBeforeCatchAll).toEqual(expect.arrayContaining(REPO_FAMILIES));
    for (const groupName of groupsBeforeCatchAll) {
      expect(groups[groupName]["update-types"], groupName).toBeUndefined();
    }
  });

  it("limits the catch-all to minor and patch and lists it after every unfiltered repo group", () => {
    const groups = readNpmGroups();
    const groupNames = Object.keys(groups);
    const catchAll = groups[CATCH_ALL_GROUP];
    const catchAllIndex = groupNames.indexOf(CATCH_ALL_GROUP);

    expect(catchAllIndex).toBeGreaterThan(-1);
    expect(catchAll.patterns).toBeUndefined();
    expect(catchAll["update-types"]).toEqual(["minor", "patch"]);
    for (const family of REPO_FAMILIES) {
      expect(groupNames.indexOf(family), family).toBeGreaterThan(-1);
      expect(groupNames.indexOf(family), family).toBeLessThan(catchAllIndex);
    }
  });

  it("claims shared packages first and leaves other minor bumps to the catch-all", () => {
    const groups = readNpmGroups();

    expect(groupFor("@neon-pixels/scripts", groups, MINOR_UPDATE)).toBe(
      "neon-pixels",
    );
    expect(groupFor("eslint", groups, MINOR_UPDATE)).toBe("eslint");
    expect(groupFor("vitest", groups, MINOR_UPDATE)).toBe(CATCH_ALL_GROUP);
  });

  it("mirrors the vite-vitepress patterns in its security twin", () => {
    const groups = readNpmGroups();

    expect(groups["vite-vitepress-security"]["applies-to"]).toBe(
      SECURITY_UPDATES,
    );
    expect(groups["vite-vitepress-security"].patterns).toEqual(
      groups["vite-vitepress"].patterns,
    );
  });

  it("keeps the typescript major-version ignore", () => {
    expect(readUpdate("npm").ignore).toEqual([
      {
        "dependency-name": "typescript",
        "update-types": ["version-update:semver-major"],
      },
    ]);
  });

  it("uses only update types Dependabot accepts", () => {
    const allGroups = [
      ...Object.values(readNpmGroups()),
      ...Object.values(readUpdate("github-actions").groups ?? {}),
    ];

    const updateTypes = allGroups.flatMap(
      (group) => group["update-types"] ?? [],
    );

    for (const updateType of updateTypes) {
      expect(VALID_UPDATE_TYPES).toContain(updateType);
    }
  });

  it("groups github-actions minor and patch updates under the actions group", () => {
    const groups = readUpdate("github-actions").groups ?? {};

    expect(Object.keys(groups)).toEqual(["shared-workflows", "actions"]);
    expect(groups["shared-workflows"]).toEqual({
      patterns: ["neonpixels-studio/packages/*"],
    });
    expect(groups.actions["update-types"]).toEqual(["minor", "patch"]);
    expect(groups.actions.patterns ?? ["*"]).toEqual(["*"]);
  });

  it("does not set target-branch on any update", () => {
    const config = parse(
      readFromRoot(".github/dependabot.yml"),
    ) as DependabotConfig;

    for (const update of config.updates) {
      expect(
        update["target-branch"],
        update["package-ecosystem"],
      ).toBeUndefined();
    }
  });
});
