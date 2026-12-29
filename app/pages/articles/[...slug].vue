<script setup lang="ts">
const route = useRoute();
const { locale, t } = useI18n();
const localePath = useLocalePath();

const slugKey = computed<string>(() => {
  const s = route.params.slug;
  return Array.isArray(s) ? s.join("/") : String(s ?? "");
});

const { data: pageData } = await useAsyncData(
  () => `article-or-section-${locale.value}-${slugKey.value}`,
  async () => {
    const post = await getOnePostBySlug(route.params.slug, locale.value);
    if (post) {
      const adjacent = await getAdjacentPosts(
        locale.value,
        post.category as string | undefined,
        post.path
      );
      return { kind: "post" as const, post, adjacent, sectionPosts: [] };
    }

    const sectionPosts = await getPostsByPathPrefix(
      route.params.slug,
      locale.value
    );
    if (sectionPosts.length > 0) {
      return {
        kind: "section" as const,
        post: null,
        adjacent: { prev: null, next: null },
        sectionPosts,
      };
    }

    return {
      kind: "not-found" as const,
      post: null,
      adjacent: { prev: null, next: null },
      sectionPosts: [],
    };
  },
  { watch: [locale, slugKey] }
);

const post = computed(() => pageData.value?.post ?? null);
const adjacent = computed(
  () => pageData.value?.adjacent ?? { prev: null, next: null }
);
const sectionPosts = computed(() => pageData.value?.sectionPosts ?? []);

const sectionTitle = computed<string>(() => {
  const parts = slugKey.value.split("/").filter(Boolean);
  const last = parts[parts.length - 1] ?? "";
  const catKey = `topics.categories.${last}.title`;
  if (t(catKey) !== catKey) return t(catKey);
  const subKey = `topics.subcategories.${last}`;
  if (t(subKey) !== subKey) return t(subKey);
  return last.replace(/-/g, " ").replace(/\b\w/g, (l) => l.toUpperCase());
});

const getDifficultyLabel = (level: string): string => {
  const key = `topics.difficulty.${level}`;
  return t(key) === key ? level : t(key);
};

const getSubcategoryLabel = (key: string): string => {
  const full = `topics.subcategories.${key}`;
  return t(full) === full ? key : t(full);
};

useSeoMeta({
  title: () => {
    if (post.value) return `${post.value.title} — Camino a Senior`;
    if (sectionPosts.value.length > 0)
      return `${sectionTitle.value} — Camino a Senior`;
    return `${t("pages.page-not-found.title")} — Camino a Senior`;
  },
  description: () => post.value?.description || t("seo.description"),
  ogType: () => (post.value ? "article" : "website"),
  ogTitle: () => post.value?.title || sectionTitle.value || "Camino a Senior",
  ogDescription: () => post.value?.description || t("seo.description"),
  ogImage: () => post.value?.image || undefined,
});

const breadcrumb = computed(() => {
  return getBreadcrumbItems(route.params.slug, locale.value);
});

const date = computed<string | undefined>(() => {
  if (!post.value) return undefined;
  return formatDate(post.value.date, locale.value);
});
</script>

<template>
  <!-- Single Article View -->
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
    >
      <template #links>
        <div class="flex flex-wrap items-center gap-2">
          <UBadge
            v-if="post.subcategory"
            color="primary"
            variant="subtle"
            class="font-mono"
          >
            {{ getSubcategoryLabel(String(post.subcategory)) }}
          </UBadge>
          <UBadge
            v-if="post.difficulty"
            color="neutral"
            variant="outline"
            class="font-mono"
          >
            {{ getDifficultyLabel(String(post.difficulty)) }}
          </UBadge>
        </div>
      </template>
    </UPageHeader>

    <template v-if="post?.body?.toc?.links?.length" #right>
      <UContentToc :links="post.body.toc.links" />
    </template>

    <UPageBody>
      <ContentRenderer
        :value="post.body"
        class="prose dark:prose-invert max-w-none leading-relaxed"
      />

      <!-- Sequential Prev / Next Navigation -->
      <nav
        v-if="adjacent.prev || adjacent.next"
        aria-label="Article navigation"
        class="grid grid-cols-1 sm:grid-cols-2 gap-4 mt-14 pt-8 border-t border-(--ui-border)"
      >
        <NuxtLink
          v-if="adjacent.prev"
          :to="localePath(`/articles${stripLocaleFromPath(adjacent.prev.path)}`)"
          class="group flex flex-col gap-1.5 p-5 rounded-2xl bg-(--ui-bg-elevated) border border-(--ui-border) hover:border-[#DCA006]/60 transition-colors"
        >
          <span class="inline-flex items-center gap-1.5 font-mono text-xs text-muted">
            <UIcon name="i-lucide-arrow-left" class="w-3.5 h-3.5 text-[#DCA006]" />
            {{ $t("pages.articles.previous") }}
          </span>
          <span class="font-mono font-semibold text-sm text-highlighted group-hover:text-[#DCA006] transition-colors">
            {{ adjacent.prev.title }}
          </span>
        </NuxtLink>
        <div v-else class="hidden sm:block" />

        <NuxtLink
          v-if="adjacent.next"
          :to="localePath(`/articles${stripLocaleFromPath(adjacent.next.path)}`)"
          class="group flex flex-col items-end text-right gap-1.5 p-5 rounded-2xl bg-(--ui-bg-elevated) border border-(--ui-border) hover:border-[#DCA006]/60 transition-colors"
        >
          <span class="inline-flex items-center gap-1.5 font-mono text-xs text-muted">
            {{ $t("pages.articles.next") }}
            <UIcon name="i-lucide-arrow-right" class="w-3.5 h-3.5 text-[#DCA006]" />
          </span>
          <span class="font-mono font-semibold text-sm text-highlighted group-hover:text-[#DCA006] transition-colors">
            {{ adjacent.next.title }}
          </span>
        </NuxtLink>
      </nav>
    </UPageBody>
  </UPage>

  <!-- Section / Folder Listing View (when clicking breadcrumb folder links) -->
  <UPage v-else-if="sectionPosts.length > 0" class="w-full max-w-5xl py-10">
    <UBreadcrumb :items="breadcrumb" class="mb-4" />

    <UPageHeader
      :title="sectionTitle"
      :description="`${sectionPosts.length} ${$t('topics.articlesCount')}`"
      :ui="{ title: 'font-mono tracking-tight' }"
      class="mb-8"
    />

    <UBlogPosts>
      <UBlogPost
        v-for="item in sectionPosts"
        :key="item.id"
        :title="item.title"
        :description="item.description"
        :date="formatDate(item.date, locale)"
        :badge="item.subcategory ? getSubcategoryLabel(item.subcategory) : undefined"
        :to="localePath(`/articles${stripLocaleFromPath(item.path)}`)"
        :image="item.image"
        orientation="vertical"
        class="flex-1 w-full"
      />
    </UBlogPosts>
  </UPage>

  <PageNotFound v-else />
</template>
