<script setup lang="ts">
const SITE_URL = "https://caminoasenior.angelchavez.dev";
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
  ogSiteName: "Camino a Senior",
  ogTitle: () => t("seo.title"),
  ogDescription: () => t("seo.description"),
  ogUrl: () => canonicalUrl.value,
  ogLocale: () => (locale.value === "es" ? "es_PE" : "en_US"),
  twitterCard: "summary_large_image",
  twitterSite: "@infoangelchavez",
  twitterCreator: "@infoangelchavez",
});

useHead(() => ({
  htmlAttrs: { lang: locale.value },
  link: [
    { rel: "icon", type: "image/svg+xml", href: "/favicon.svg" },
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
}));
</script>

<template>
  <UApp>
    <NuxtLayout>
      <NuxtPage />
    </NuxtLayout>
  </UApp>
</template>
