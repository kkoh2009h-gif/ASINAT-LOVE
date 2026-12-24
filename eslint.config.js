import firebaseRulesPlugin from '@firebase/eslint-plugin-security-rules';

export default [
  {
    ignores: ['dist/**/*', 'node_modules/**/*', 'app.js', 'fantasy.js', 'together.js', 'server.js', 'firebase-chat-core.js'],
  },
  firebaseRulesPlugin.configs['flat/recommended'],
];
