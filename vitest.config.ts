import { defineConfig } from "vitest/config";
import react from "@vitejs/plugin-react-swc";
import path from "path";

export default defineConfig({
  plugins: [react()],
  test: {
    environment: "jsdom",
    globals: true,
    setupFiles: ["./tests/setup.ts"],
    include: ["tests/**/*.{test,spec}.{ts,tsx}"],
    // Heavy UI tests (e.g. AiDeckDialog) exceed the 5s default when the whole suite runs in parallel
    testTimeout: 20000,
  },
  resolve: {
    alias: [
      { find: "@", replacement: path.resolve(__dirname, "./src") },
      // Deno edge functions import npm packages through `npm:` specifiers
      { find: /^npm:@supabase\/supabase-js@2$/, replacement: "@supabase/supabase-js" },
    ],
  },
});
