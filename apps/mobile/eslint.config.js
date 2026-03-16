// https://docs.expo.dev/guides/using-eslint/
const { defineConfig } = require("eslint/config");
const expoConfig = require("eslint-config-expo/flat");

module.exports = defineConfig([
  expoConfig,
  {
    ignores: ["dist/*"],
  },
  {
    // Prevent importing server-only packages into the mobile app.
    // The mobile JS bundle can be reverse-engineered — any server code,
    // DB connection strings, or secrets bundled into it are extractable.
    // Only @rakoi/domain is safe (pure constants, schemas, types).
    rules: {
      "no-restricted-imports": [
        "error",
        {
          patterns: [
            {
              group: ["@rakoi/infra-db", "@rakoi/infra-db/*"],
              message:
                "Do not import DB infrastructure into the mobile app. Use @rakoi/domain for shared types/constants.",
            },
            {
              group: ["@rakoi/infra-auth", "@rakoi/infra-auth/*"],
              message:
                "Do not import server-side auth into the mobile app. Use @rakoi/domain for shared types/constants.",
            },
            {
              group: ["@rakoi/application", "@rakoi/application/*"],
              message:
                "Do not import server-side use cases into the mobile app. The mobile app should call the API instead.",
            },
          ],
        },
      ],
    },
  },
]);
