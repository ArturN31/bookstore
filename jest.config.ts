const nextJest = require('next/jest');

const createJestConfig = nextJest({
    dir: './',
});

const customJestConfig = {
    setupFilesAfterEnv: ['<rootDir>/jest.setup.ts'],
    testEnvironment: 'jest-environment-jsdom',
    testPathIgnorePatterns: [
        '<rootDir>/node_modules/',
        '<rootDir>/.next/',
        '<rootDir>/__tests__/integration/',
    ],
    coverageProvider: 'v8',
    collectCoverage: true,
    verbose: true,
    silent: false,
    collectCoverageFrom: [
        'app/**/*.{js,jsx,ts,tsx}',
        'components/**/*.{js,jsx,ts,tsx}',
        'data/**/*.{js,jsx,ts,tsx}',
        'providers/**/*.{js,jsx,ts,tsx}',
        'hooks/**/*.{js,jsx,ts,tsx}',
        'utils/errors/**/*.{js,jsx,ts,tsx}',
        'utils/db/safeSupabaseQuery.ts',
        'utils/security/**/*.{js,jsx,ts,tsx}',
        '!**/node_modules/**',
        '!**/.next/**',
        '!**/app/globals.css.js',
        '!**/app/layout.tsx',
    ],
    coveragePathIgnorePatterns: [
        '<rootDir>/app/globals.css',
        '<rootDir>/data/checkout/CheckoutTypes.ts',
        '<rootDir>/app/checkout/success/OrderConfirmationTypes.ts',
    ],
    coverageThreshold: {
        global: {
            branches: 100,
            functions: 100,
            lines: 100,
            statements: 100,
        },
    },
    moduleNameMapper: {
        '^@/(.*)$': '<rootDir>/$1',
        '\\.(css|less|scss|sass)$': 'identity-obj-proxy',
    },
};

module.exports = createJestConfig(customJestConfig);
