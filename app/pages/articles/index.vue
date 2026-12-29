<script setup lang="ts">
const { locale, t } = useI18n();
const selectedCategory = ref<string>("all");

const { data } = await useAsyncData(
  () => `posts-${locale.value}`,
  () => getAllInfoPosts(locale.value),
  { watch: [locale] }
);

const categories = computed<string[]>(() => {
  const unique = new Set<string>();
  for (const post of data.value ?? []) {
    if (post.category) unique.add(post.category);
  }
  return Array.from(unique);
});

const filteredPosts = computed(() => {
  const posts = data.value ?? [];
  if (selectedCategory.value === "all") return posts;
  return posts.filter((post) => post.category === selectedCategory.value);
});

const getCategoryLabel = (key: string): string => {
  const translated = t(`topics.categories.${key}.title`);
  return translated === `topics.categories.${key}.title` ? key : translated;
};

const getSubcategoryLabel = (key: string): string => {
  const translated = t(`topics.subcategories.${key}`);
  return translated === `topics.subcategories.${key}` ? key : translated;
};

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
      class="mb-6"
    />

    <!-- Category filter pills -->
    <div v-if="categories.length > 0" class="flex flex-wrap gap-2 mb-8">
      <button
        type="button"
        class="px-3.5 py-1.5 rounded-xl border font-mono text-xs transition-colors cursor-pointer"
        :class="
          selectedCategory === 'all'
            ? 'bg-[#DCA006]/15 border-[#DCA006] text-highlighted font-semibold'
            : 'bg-(--ui-bg-elevated) border-(--ui-border) text-muted hover:border-[#A0673E]'
        "
        @click="selectedCategory = 'all'"
      >
        {{ $t("pages.articles.all") }} ({{ data?.length ?? 0 }})
      </button>

      <button
        v-for="cat in categories"
        :key="cat"
        type="button"
        class="px-3.5 py-1.5 rounded-xl border font-mono text-xs transition-colors cursor-pointer"
        :class="
          selectedCategory === cat
            ? 'bg-[#DCA006]/15 border-[#DCA006] text-highlighted font-semibold'
            : 'bg-(--ui-bg-elevated) border-(--ui-border) text-muted hover:border-[#A0673E]'
        "
        @click="selectedCategory = cat"
      >
        {{ getCategoryLabel(cat) }}
      </button>
    </div>

    <UBlogPosts>
      <UBlogPost
        v-for="post in filteredPosts"
        :key="post.id"
        :title="post.title"
        :description="post.description"
        :date="formatDate(post.date, locale)"
        :badge="post.subcategory ? getSubcategoryLabel(post.subcategory) : undefined"
        :to="$localePath(`/articles${stripLocaleFromPath(post.path)}`)"
        :image="post.image"
        orientation="vertical"
        class="flex-1 w-full"
      />
    </UBlogPosts>
  </UPage>
</template>
