// https://docs.expo.dev/guides/using-eslint/
const { defineConfig } = require('eslint/config');
const expoConfig = require("eslint-config-expo/flat");

module.exports = defineConfig([
  expoConfig,
  {
    ignores: [
      "dist/*",
      "src/models/**/*.js",
      "src/preprocessing/**/*.js",
      "src/pipeline/**/*.js",
      "src/storage/**/*.js",
      "src/types/**/*.js",
      "test_*.js",
    ],
  }
]);
