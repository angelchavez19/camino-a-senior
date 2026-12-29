<script setup lang="ts">
const { locale, t } = useI18n();

const stripLocale = (path: string): string => {
  return path.replace(/^\/[a-z]{2}(?:-[A-Z]{2})?\//, "/");
};

const { data } = await useAsyncData(
  () => `posts-${locale.value}`,
  () => getAllInfoPosts(locale.value),
  { watch: [locale] }
);

useSeoMeta({
  title: () => `${t("navigation.articles")} — Camino a Senior`,
  description: () => t("pages.articles.description"),
});
</script>

<template>
  <UPage class="w-full max-w-5xl py-10">
    <UPageHeader
      :title="$t('navigation.articles')"
      :description="$t('pages.articles.description')"
      :ui="{ title: 'font-mono tracking-tight' }"
      class="mb-8"
    />

    <UBlogPosts>
      <UBlogPost
        v-for="post in data"
        :key="post.id"
        :title="post.title"
        :description="post.description"
        :date="formatDate(post.date, locale)"
        :to="$localePath(`/articles${stripLocale(post.path)}`)"
        :image="post.image"
        orientation="vertical"
        class="flex-1 w-full"
      />
    </UBlogPosts>
  </UPage>
</template>
