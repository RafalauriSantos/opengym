import js from '@eslint/js'
import babelParser from '@babel/eslint-parser'
import globals from 'globals'

// Basic lint only: typescript-eslint does not support TypeScript 7 yet. Babel parses the TS
// syntax; the type checking itself is done by `next build`.
export default [
  { ignores: ['node_modules', '.next', 'public', 'next-env.d.ts'] },
  js.configs.recommended,
  {
    files: ['**/*.{ts,tsx,mjs}'],
    languageOptions: {
      parser: babelParser,
      parserOptions: {
        requireConfigFile: false,
        babelOptions: { babelrc: false, configFile: false, parserOpts: { plugins: ['typescript', 'jsx'] } },
      },
      globals: { ...globals.node, ...globals.browser },
    },
    // Both rules misread TS-only syntax (type names, type imports) without the TS plugin.
    rules: { 'no-undef': 'off', 'no-unused-vars': 'off' },
  },
]
