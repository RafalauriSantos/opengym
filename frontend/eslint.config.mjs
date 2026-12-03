import js from '@eslint/js'
import globals from 'globals'
import reactHooks from 'eslint-plugin-react-hooks'

// Legacy findings are downgraded, not fixed: errors fail the build, warnings do not.
const warnIn = (rule, ...files) => ({ files, rules: { [rule]: 'warn' } })

export default [
  {
    ignores: [
      'node_modules', 'dist', 'coverage', 'android', 'ios', 'garmin', 'pdf-samples',
      // Declares todayISO twice, a parse error that no rule setting can downgrade.
      'src/lib/coach-local.test.js',
    ],
  },
  js.configs.recommended,
  { files: ['**/*.{js,jsx,mjs}'], languageOptions: { parserOptions: { ecmaFeatures: { jsx: true } } } },
  { files: ['src/**'], languageOptions: { globals: { ...globals.browser, __APP_VERSION__: 'readonly' } } },
  { files: ['public/sw.js'], languageOptions: { globals: globals.serviceworker } },
  { files: ['scripts/**', '*.{js,mjs}', '**/*.test.{js,jsx,mjs}', 'src/test-setup.js'], languageOptions: { globals: globals.node } },
  {
    // Only the two classic hook rules: the plugin's recommended set adds React Compiler rules
    // with about 180 findings in the existing code.
    plugins: { 'react-hooks': reactHooks },
    rules: {
      'react-hooks/rules-of-hooks': 'error',
      'react-hooks/exhaustive-deps': 'warn', // ~120 legacy findings
      'no-unused-vars': 'warn', // ~630 legacy findings, many are unused React imports
      'no-useless-assignment': 'warn', // ~40 legacy findings
      'no-useless-escape': 'warn', // legacy, cosmetic
      'no-control-regex': 'off', // the input sanitizers match control characters on purpose
    },
  },
  // Mostly functions named use* that are not hooks.
  warnIn('react-hooks/rules-of-hooks',
    'scripts/pdf/render-samples.mjs', 'src/components/{PhotoCamera,ShareWorkout}.jsx',
    'src/lib/coach.js', 'src/views/CoachSetup.jsx', 'src/views/Stats.recovery.test.jsx'),
  warnIn('no-irregular-whitespace', 'src/lib/{import-apps,import-csv}.js', 'src/lib/{bands-csv,tempo-io}.test.js'),
  warnIn('no-dupe-keys', 'src/lib/sister-nutrition.js', 'src/store/useStore.js', 'src/views/Workout.test.jsx'),
  warnIn('no-empty', 'public/sw.js'),
  warnIn('no-extra-boolean-cast', 'src/lib/coach-adapt.js'),
  warnIn('no-regex-spaces', 'src/views/settings-pages.test.jsx'),
]
