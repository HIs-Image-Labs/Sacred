/** @type {import('jest').Config} */
module.exports = {
  preset: 'jest-expo',
  forceExit: true,
  // The website has its own package.json and node_modules.
  testPathIgnorePatterns: ['/node_modules/', '<rootDir>/website/'],
  modulePathIgnorePatterns: ['<rootDir>/website/'],
  transformIgnorePatterns: [
    'node_modules/(?!((jest-)?react-native|@react-native(-community)?)|expo(nent)?|@expo(nent)?/.*|@expo-google-fonts/.*|react-navigation|@react-navigation/.*|@unimodules/.*|unimodules|sentry-expo|native-base|react-native-svg)',
  ],
  moduleNameMapper: {
    '^@/(.*)$': '<rootDir>/$1',
  },
};
