// Runs before any test module is loaded so config.ts sees the test database.
process.env.DATABASE_URL =
  process.env.TEST_DATABASE_URL ??
  process.env.DATABASE_URL ??
  'postgresql://postgres:postgres@localhost:5432/feed_grain_test?schema=public';
process.env.JWT_SECRET = 'test-only-secret-change-me';
process.env.NODE_ENV = 'test';
process.env.MEDIA_LOCAL_DIR = './.test-uploads';
delete process.env.VEHICLE_CHECK_URL;
delete process.env.VEHICLE_CHECK_TOKEN;
