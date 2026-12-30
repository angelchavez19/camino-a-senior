<script setup lang="ts">
const { locale, t } = useI18n();
const route = useRoute();

const normalizedPath = computed(() => {
  const path = route.path.replace(/\/+$/, "");
  return path === "" ? "/" : path;
});

const baseRoutePath = computed(() => {
  const stripped = normalizedPath.value.replace(/^\/es(?=\/|$)/, "");
  return stripped === "" ? "/" : stripped;
});

const enUrl = computed(() =>
  baseRoutePath.value === "/"
    ? `${SITE_URL}/`
    : `${SITE_URL}${baseRoutePath.value}`
);
const esUrl = computed(() =>
  baseRoutePath.value === "/"
    ? `${SITE_URL}/es`
    : `${SITE_URL}/es${baseRoutePath.value}`
);
const canonicalUrl = computed(() =>
  locale.value === "es" ? esUrl.value : enUrl.value
);

useSeoMeta({
  title: () => t("seo.title"),
  description: () => t("seo.description"),
  author: "Angel Chávez",
  robots: "index, follow",
  themeColor: "#0F1014",
  ogType: "website",
  ogSiteName: SITE_NAME,
  ogTitle: () => t("seo.title"),
  ogDescription: () => t("seo.description"),
  ogUrl: () => canonicalUrl.value,
  ogLocale: () => (locale.value === "es" ? "es_PE" : "en_US"),
  ogLocaleAlternate: () => (locale.value === "es" ? ["en_US"] : ["es_PE"]),
  ogImage: DEFAULT_OG_IMAGE,
  ogImageWidth: 1200,
  ogImageHeight: 630,
  ogImageType: "image/png",
  ogImageAlt: () => t("seo.title"),
  twitterCard: "summary_large_image",
  twitterSite: "@infoangelchavez",
  twitterCreator: "@infoangelchavez",
  twitterTitle: () => t("seo.title"),
  twitterDescription: () => t("seo.description"),
  twitterImage: DEFAULT_OG_IMAGE,
  twitterImageAlt: () => t("seo.title"),
});

const websiteJsonLd = computed(() =>
  JSON.stringify({
    "@context": "https://schema.org",
    "@type": "Blog",
    name: SITE_NAME,
    url: canonicalUrl.value,
    inLanguage: locale.value,
    description: t("seo.description"),
    image: DEFAULT_OG_IMAGE,
    author: {
      "@type": "Person",
      name: "Angel Chávez",
      url: "https://angelchavez.dev",
      sameAs: [
        "https://github.com/angelchavez19",
        "https://www.linkedin.com/in/angel-ch%C3%A1vez/",
        "https://x.com/infoangelchavez",
      ],
    },
  })
);

useHead(() => ({
  htmlAttrs: { lang: locale.value },
  link: [
    { rel: "icon", type: "image/svg+xml", href: "/favicon.svg" },
    { rel: "alternate icon", type: "image/x-icon", href: "/favicon.ico" },
    { rel: "apple-touch-icon", sizes: "180x180", href: "/apple-touch-icon.png" },
    { rel: "manifest", href: "/site.webmanifest" },
    { rel: "canonical", href: canonicalUrl.value },
    { rel: "alternate", hreflang: "en", href: enUrl.value },
    { rel: "alternate", hreflang: "es", href: esUrl.value },
    { rel: "alternate", hreflang: "x-default", href: enUrl.value },
    { rel: "preconnect", href: "https://fonts.googleapis.com" },
    {
      rel: "preconnect",
      href: "https://fonts.gstatic.com",
      crossorigin: "",
    },
    {
      rel: "stylesheet",
      href: "https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&family=JetBrains+Mono:wght@400;600;700&display=swap",
    },
  ],
  script: [
    {
      key: "ld-blog",
      type: "application/ld+json",
      innerHTML: websiteJsonLd.value,
    },
  ],
}));
</script>

<template>
  <UApp>
    <NuxtLayout>
      <NuxtPage />
    </NuxtLayout>
  </UApp>
</template>
