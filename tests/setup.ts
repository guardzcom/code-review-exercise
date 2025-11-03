// Global test setup
beforeAll(() => {
  // Setup that runs before all tests
});

afterAll(() => {
  // Cleanup that runs after all tests
});

// Mock console to reduce noise during tests (optional)
global.console = {
  ...console,
  log: jest.fn(),
  error: jest.fn(),
};