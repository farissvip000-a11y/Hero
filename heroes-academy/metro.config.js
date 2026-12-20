const { getDefaultConfig } = require('expo/metro-config');

const config = getDefaultConfig(__dirname);

// Recorded voice clips are .ogg (opus) assets in assets/audio/
if (!config.resolver.assetExts.includes('ogg')) {
  config.resolver.assetExts.push('ogg');
}

// Cycle 2 (A2): SDK 52 experimental tree-shaking. Expo's default
// getTransformOptions hard-codes experimentalImportSupport:false, so
// override it here; with EXPO_UNSTABLE_TREE_SHAKING=1 +
// EXPO_UNSTABLE_METRO_OPTIMIZE_GRAPH=1 at export time (set by
// scripts/publish-web.sh unless HA_TREESHAKE=0) Metro drops unused
// ESM exports. Only ESM modules shake; require() graphs are untouched.
// Bound transform workers on memory-constrained builders (tree-shaking
// graph optimization is memory-heavy; HA_MAX_WORKERS=2 avoids OOM).
if (process.env.HA_MAX_WORKERS) {
  config.maxWorkers = parseInt(process.env.HA_MAX_WORKERS, 10);
}

const defaultGetTransformOptions = config.transformer.getTransformOptions;
config.transformer.getTransformOptions = async (...args) => {
  const options = defaultGetTransformOptions ? await defaultGetTransformOptions(...args) : {};
  return {
    ...options,
    transform: { ...(options.transform ?? {}), experimentalImportSupport: true },
  };
};

module.exports = config;
