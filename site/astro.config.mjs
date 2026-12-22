import { defineConfig } from "astro/config";

// The Pages workflow supplies the project URL, including its path prefix.
const url = new URL(process.env.PAGES_URL || "https://hagbert.pages.dev");
export default defineConfig({
  site: url.origin,
  base: url.pathname,
});
