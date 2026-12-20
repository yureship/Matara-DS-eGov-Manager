import firebaseRulesPlugin from '@firebase/eslint-plugin-security-rules';

export default [
  {
    ignores: ['dist/**', 'node_modules/**', 'serverless/**'],
  },
  firebaseRulesPlugin.configs['flat/recommended'],
];
