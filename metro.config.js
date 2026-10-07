const {getDefaultConfig, mergeConfig} = require('@react-native/metro-config');

const defaultConfig = getDefaultConfig(__dirname);
const {
  resolver: {assetExts},
} = defaultConfig;

/**
 * Metro configuration for React Native 0.76.1
 * Configured to support .tflite model assets bundling.
 */
const config = {
  resolver: {
    assetExts: [...assetExts, 'tflite'],
  },
};

module.exports = mergeConfig(defaultConfig, config);
