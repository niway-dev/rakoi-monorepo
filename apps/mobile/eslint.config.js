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
    // Only @raiko/domain is safe (pure constants, schemas, types).
    rules: {
      "no-restricted-imports": [
        "error",
        {
          patterns: [
            {
              group: ["@raiko/infra-db", "@raiko/infra-db/*"],
              message:
                "Do not import DB infrastructure into the mobile app. Use @raiko/domain for shared types/constants.",
            },
            {
              group: ["@raiko/infra-auth", "@raiko/infra-auth/*"],
              message:
                "Do not import server-side auth into the mobile app. Use @raiko/domain for shared types/constants.",
            },
            {
              group: ["@raiko/application", "@raiko/application/*"],
              message:
                "Do not import server-side use cases into the mobile app. The mobile app should call the API instead.",
            },
          ],
        },
      ],
    },
  },
]);
