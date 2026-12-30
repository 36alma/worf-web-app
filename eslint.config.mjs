import nextVitals from 'eslint-config-next/core-web-vitals';
import nextTypescript from 'eslint-config-next/typescript';

const unused = {argsIgnorePattern: '^_', varsIgnorePattern: '^_', destructuredArrayIgnorePattern: '^_', ignoreRestSiblings: true};

/**
 * Every rule is an error. What broke one before the check existed is listed in `eslint-suppressions.json`: that list
 * can only get shorter. After fixing something in it, run `npm run lint -- --prune-suppressions`.
 */
const config = [
  {ignores: ['.next/**', '.claude/**', 'coverage/**', 'public/**', 'next-env.d.ts', '.tmp-*']},
  ...nextVitals,
  ...nextTypescript,
  {
    linterOptions: {reportUnusedDisableDirectives: 'error'},
    rules: {
      '@next/next/no-img-element': 'error',
      '@typescript-eslint/no-unused-expressions': ['error', {allowShortCircuit: true, allowTernary: true}],
      '@typescript-eslint/no-unused-vars': ['error', unused],
      eqeqeq: ['error', 'always', {null: 'ignore'}],
      'jsx-a11y/alt-text': 'error',
      'jsx-a11y/role-has-required-aria-props': 'error',
      'react-hooks/exhaustive-deps': 'error'
    }
  },
  {
    files: ['**/__tests__/**', 'test/**'],
    rules: {'@typescript-eslint/no-explicit-any': 'off'}
  }
];

export default config;
