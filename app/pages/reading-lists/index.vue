<script setup lang="ts">
const { locale, t } = useI18n();
const localePath = useLocalePath();

const { data: posts } = await useAsyncData(
  () => `reading-lists-posts-${locale.value}`,
  () => getAllInfoPosts(locale.value),
  { watch: [locale] }
);

const designPatternPosts = computed(() =>
  [...(posts.value ?? [])]
    .filter((p) => p.category === "design-patterns")
    .sort((a, b) => (a.order ?? 999) - (b.order ?? 999))
);

const architecturePosts = computed(() =>
  [...(posts.value ?? [])]
    .filter((p) => p.category === "software-architectures")
    .sort((a, b) => (a.order ?? 999) - (b.order ?? 999))
);

const getSubcategoryTitle = (key: string): string => {
  const path = `topics.subcategories.${key}`;
  return t(path) === path ? key : t(path);
};

useSeoMeta({
  title: () => `${t("navigation.reading-lists")} — Camino a Senior`,
  description: () => t("readingLists.pageDescription"),
});
</script>

<template>
  <UPage class="w-full max-w-5xl py-10">
    <UPageHeader
      :title="$t('navigation.reading-lists')"
      :description="$t('readingLists.pageDescription')"
      :ui="{ title: 'font-mono tracking-tight' }"
      class="mb-10"
    />

    <div class="flex flex-col gap-8">
      <!-- Track 1: Design Patterns from Zero -->
      <section class="p-6 sm:p-8 rounded-2xl bg-(--ui-bg-elevated) border border-(--ui-border)">
        <div class="flex flex-wrap items-center justify-between gap-3 pb-4 mb-6 border-b border-(--ui-border)">
          <div>
            <span class="font-mono text-xs uppercase tracking-wider text-[#DCA006]">
              {{ $t("readingLists.track1.badge") }}
            </span>
            <h2 class="mt-1 font-mono font-bold text-xl text-highlighted">
              {{ $t("readingLists.track1.title") }}
            </h2>
            <p class="mt-1 text-sm text-muted">
              {{ $t("readingLists.track1.description") }}
            </p>
          </div>

          <UBadge
            :color="designPatternPosts.length >= 25 ? 'success' : 'primary'"
            variant="subtle"
            class="font-mono"
          >
            {{ designPatternPosts.length }} / 25
          </UBadge>
        </div>

        <ol class="flex flex-col gap-2.5">
          <li
            v-for="article in designPatternPosts"
            :key="article.id"
          >
            <NuxtLink
              :to="localePath(`/articles${stripLocaleFromPath(article.path)}`)"
              class="group flex items-center justify-between gap-4 px-4 py-3 rounded-xl bg-(--ui-bg) border border-(--ui-border-muted) hover:border-[#DCA006]/60 transition-colors"
            >
              <div class="flex items-center gap-3.5 min-w-0">
                <span class="flex shrink-0 items-center justify-center w-7 h-7 rounded-lg bg-[#DCA006]/12 border border-[#DCA006]/30 font-mono text-xs font-bold text-[#DCA006]">
                  {{ String(article.order ?? 0).padStart(2, "0") }}
                </span>
                <div class="min-w-0">
                  <p class="font-mono font-semibold text-sm text-highlighted group-hover:text-[#DCA006] truncate transition-colors">
                    {{ article.title }}
                  </p>
                  <p v-if="article.subcategory" class="font-mono text-xs text-muted">
                    {{ getSubcategoryTitle(article.subcategory) }}
                  </p>
                </div>
              </div>

              <UIcon
                name="i-lucide-arrow-right"
                class="w-4 h-4 shrink-0 text-muted group-hover:text-[#DCA006] transition-transform group-hover:translate-x-0.5"
              />
            </NuxtLink>
          </li>
        </ol>

        <div class="mt-5 px-4 py-3 rounded-xl border border-dashed border-(--ui-border) font-mono text-xs text-muted">
          {{ $t("readingLists.track1.upcoming") }}
        </div>
      </section>

      <!-- Track 2: Software Architecture -->
      <section
        v-if="architecturePosts.length > 0"
        class="p-6 sm:p-8 rounded-2xl bg-(--ui-bg-elevated) border border-(--ui-border)"
      >
        <div class="pb-4 mb-6 border-b border-(--ui-border)">
          <span class="font-mono text-xs uppercase tracking-wider text-[#A0673E]">
            {{ $t("readingLists.track2.badge") }}
          </span>
          <h2 class="mt-1 font-mono font-bold text-xl text-highlighted">
            {{ $t("readingLists.track2.title") }}
          </h2>
          <p class="mt-1 text-sm text-muted">
            {{ $t("readingLists.track2.description") }}
          </p>
        </div>

        <ol class="flex flex-col gap-2.5">
          <li v-for="article in architecturePosts" :key="article.id">
            <NuxtLink
              :to="localePath(`/articles${stripLocaleFromPath(article.path)}`)"
              class="group flex items-center justify-between gap-4 px-4 py-3 rounded-xl bg-(--ui-bg) border border-(--ui-border-muted) hover:border-[#DCA006]/60 transition-colors"
            >
              <span class="font-mono font-semibold text-sm text-highlighted group-hover:text-[#DCA006] transition-colors">
                {{ article.title }}
              </span>
              <UIcon
                name="i-lucide-arrow-right"
                class="w-4 h-4 shrink-0 text-muted group-hover:text-[#DCA006]"
              />
            </NuxtLink>
          </li>
        </ol>
      </section>
    </div>
  </UPage>
</template>
