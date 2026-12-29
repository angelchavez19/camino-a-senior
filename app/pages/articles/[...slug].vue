<script setup lang="ts">
const route = useRoute();
const { locale, t } = useI18n();

const { data: post } = await useAsyncData(
  () => `post-${locale.value}-${String(route.params.slug)}`,
  () => getOnePostBySlug(route.params.slug, locale.value),
  { watch: [locale, () => route.params.slug] }
);

useSeoMeta({
  title: () =>
    post.value
      ? `${post.value.title} — Camino a Senior`
      : `${t("pages.page-not-found.title")} — Camino a Senior`,
  description: () => post.value?.description || t("seo.description"),
  ogType: "article",
  ogTitle: () => post.value?.title || "Camino a Senior",
  ogDescription: () => post.value?.description || t("seo.description"),
  ogImage: () => post.value?.image || undefined,
});

const breadcrumb = computed(() => {
  return getBreadcrumbItems(route.params.slug, locale.value);
});

const date = computed(() => {
  if (!post.value) return undefined;
  return formatDate(post.value.date, locale.value);
});
</script>

<template>
  <UPage v-if="post" class="w-full max-w-6xl py-10">
    <UBreadcrumb :items="breadcrumb" class="mb-4" />

    <UPageHeader
      :title="post.title"
      :description="post.description"
      :headline="date"
      :ui="{
        title: 'font-mono tracking-tight',
        headline: 'font-mono text-[#DCA006]',
      }"
    />

    <template v-if="post?.body?.toc?.links?.length" #right>
      <UContentToc :links="post.body.toc.links" />
    </template>

    <UPageBody>
      <ContentRenderer
        :value="post.body"
        class="prose dark:prose-invert max-w-none"
      />
    </UPageBody>
  </UPage>

  <PageNotFound v-else />
</template>
