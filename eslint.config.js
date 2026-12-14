import js from '@eslint/js'
import globals from 'globals'

export default [
  { ignores: ['dist/**', 'coverage/**', '.matilda/**', 'supabase/functions/**', 'supabase/.temp/**'] },
  {
    files: ['**/*.{js,jsx,cjs,mjs}'],
    languageOptions: {
      ecmaVersion: 'latest',
      sourceType: 'module',
      parserOptions: { ecmaFeatures: { jsx: true } },
      globals: { ...globals.browser, ...globals.node },
    },
    rules: js.configs.recommended.rules,
  },
]
