module.exports = {
  testMatch:['<rootDir>/tests/**/*.test.ts'],
  transform:{'^.+\\.ts$':'<rootDir>/scripts/transform.cjs'},
  testEnvironment:'node'
};
