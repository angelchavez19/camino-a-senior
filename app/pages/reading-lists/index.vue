<script setup lang="ts">
const { t } = useI18n();
const localePath = useLocalePath();

useSeoMeta({
  title: () => `${t("navigation.reading-lists")} — Camino a Senior`,
});
</script>

<template>
  <UPageHero
    :headline="$t('pages.coming-soon.badge')"
    :title="$t('navigation.reading-lists')"
    :description="$t('pages.coming-soon.description')"
    :links="[
      {
        label: $t('navigation.articles'),
        to: localePath('/articles'),
        icon: 'i-lucide-file-text',
      },
    ]"
    :ui="{
      title: 'font-mono tracking-tight',
      headline: 'font-mono text-[#DCA006]',
    }"
  />
</template>
