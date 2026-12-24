const parser = require('@typescript-eslint/parser');
module.exports = [
    { files: ['lib/**/*.ts'], languageOptions: { parser } },
    { files: ['test/e2e/*.cjs', 'gulpfile.js'], languageOptions: { sourceType: 'commonjs' } },
    {
        files: ['lib/**/*.ts', 'test/e2e/*.cjs', 'gulpfile.js'],
        rules: {
            'no-debugger': 'error',
            'no-dupe-keys': 'error',
            'no-duplicate-case': 'error',
            'no-unreachable': 'error',
            'no-cond-assign': 'error',
            'no-unsafe-finally': 'error',
            'no-constant-binary-expression': 'error',
            'no-async-promise-executor': 'error',
            'no-fallthrough': 'error',
            'no-eval': 'error',
            'no-self-assign': 'error',
            'no-unused-expressions': 'error',
            'prefer-const': ['error', { ignoreReadBeforeAssign: true }],
        },
    },
];
