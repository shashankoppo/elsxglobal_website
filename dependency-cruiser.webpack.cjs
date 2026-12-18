const path = require('path');

/** Minimal webpack-resolve shim so dependency-cruiser honors `@/` → project root. */
module.exports = {
  resolve: {
    extensions: ['.ts', '.tsx', '.js', '.jsx', '.mjs', '.cjs', '.json'],
    alias: {
      '@': path.resolve(__dirname),
    },
  },
};
