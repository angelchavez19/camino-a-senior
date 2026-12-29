<script setup lang="ts">
import type { ButtonProps } from "#ui/types";

const { locale, t } = useI18n();
const localePath = useLocalePath();

const stripLocale = (path: string): string => {
  return path.replace(/^\/[a-z]{2}(?:-[A-Z]{2})?\//, "/");
};

const { data: latestPosts } = await useAsyncData(
  () => `home-posts-${locale.value}`,
  () => getAllInfoPosts(locale.value),
  { watch: [locale] }
);

const links = computed<ButtonProps[]>(() => {
  void locale.value;

  return [
    {
      label: t("navigation.articles"),
      to: localePath("/articles"),
      icon: "i-lucide-file-text",
      color: "primary",
    },
    {
      label: t("navigation.categories"),
      to: localePath("/categories"),
      icon: "i-lucide-folder",
      color: "neutral",
      variant: "subtle",
    },
    {
      label: t("navigation.reading-lists"),
      to: localePath("/reading-lists"),
      icon: "i-lucide-bookmark",
      color: "neutral",
      variant: "subtle",
    },
  ];
});
</script>

<template>
  <div class="w-full max-w-5xl">
    <UPageHero
      :headline="$t('pages.index.hero.headline')"
      title="Camino a Senior"
      :description="$t('pages.index.hero.description')"
      :links="links"
      :ui="{
        title: 'font-mono tracking-tight',
        headline: 'font-mono text-[#DCA006]',
      }"
    />

    <section v-if="latestPosts?.length" class="pb-12">
      <div class="flex items-center justify-between mb-6 pb-3 border-b border-(--ui-border)">
        <h2 class="font-mono font-bold text-lg text-highlighted">
          {{ $t("pages.index.latest.title") }}
        </h2>
        <NuxtLink
          :to="localePath('/articles')"
          class="inline-flex items-center gap-1 font-mono text-xs text-[#DCA006] hover:underline"
        >
          <span>{{ $t("pages.index.latest.viewAll") }}</span>
          <UIcon name="i-lucide-arrow-right" class="w-3.5 h-3.5" />
        </NuxtLink>
      </div>

      <UBlogPosts>
        <UBlogPost
          v-for="post in latestPosts.slice(0, 3)"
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
    </section>
  </div>
</template>
