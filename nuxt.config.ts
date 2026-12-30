// https://nuxt.com/docs/api/configuration/nuxt-config
export default defineNuxtConfig({
  compatibilityDate: "2025-07-15",
  devtools: { enabled: true },
  css: ["~/assets/css/main.css"],
  modules: [
    "@nuxt/content",
    "@nuxt/eslint",
    "@nuxt/ui",
    "@nuxtjs/i18n",
  ],
  nitro: {
    compressPublicAssets: true,
    prerender: {
      crawlLinks: true,
      routes: [
        "/",
        "/es",
        "/articles",
        "/es/articles",
        "/categories",
        "/es/categories",
        "/reading-lists",
        "/es/reading-lists",
        "/sitemap.xml",
      ],
    },
  },
  routeRules: {
    "/images/**": {
      headers: { "cache-control": "public, max-age=31536000, immutable" },
    },
    "/og/**": {
      headers: { "cache-control": "public, max-age=31536000, immutable" },
    },
    "/favicon.*": {
      headers: { "cache-control": "public, max-age=604800" },
    },
  },
  content: {
    build: {
      markdown: {
        highlight: {
          theme: {
            default: "github-dark",
            dark: "github-dark",
            light: "github-light",
          },
          langs: [
            "ts",
            "tsx",
            "js",
            "python",
            "go",
            "java",
            "bash",
            "json",
            "yaml",
            "sql",
            "md",
            "vue",
            "html",
            "css",
          ],
        },
      },
    },
  },
  colorMode: {
    preference: "dark",
    fallback: "dark",
  },
  i18n: {
    // NOTE: If change locales, also update the ~/types/i18n.ts file
    vueI18n: "../i18n.config.ts",
    locales: [
      { code: "en", file: "en.json" },
      { code: "es", file: "es.json" },
    ],
    defaultLocale: "en",
    detectBrowserLanguage: false,
  },
});
