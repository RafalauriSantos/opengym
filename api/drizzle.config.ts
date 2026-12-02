import { defineConfig } from 'drizzle-kit';

// Generates SQL migrations from src/db/schema.ts into ./drizzle. Generating needs no database.
// Applying them to Neon is a separate, approved step (see docs/PROJECT_WORKFLOW.md).
export default defineConfig({
  dialect: 'postgresql',
  schema: './src/db/schema.ts',
  out: './drizzle',
});
