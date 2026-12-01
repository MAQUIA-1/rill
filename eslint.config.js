import js from '@eslint/js'
import tseslint from 'typescript-eslint'

export default tseslint.config(
  { ignores: ['dist/', 'node_modules/', 'test-results/'] },
  { ...js.configs.recommended, files: ['src/**/*.{ts,tsx}', 'tests/**/*.test.ts'] },
  ...tseslint.configs.recommended,
)
