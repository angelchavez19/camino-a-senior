<script setup lang="ts">
import type { PostSummary } from "~/utils/query-collection";

const { locale, t } = useI18n();
const localePath = useLocalePath();

const { data: posts } = await useAsyncData(
  () => `categories-posts-${locale.value}`,
  () => getAllInfoPosts(locale.value),
  { watch: [locale] }
);

interface SubcategoryGroup {
  key: string;
  posts: PostSummary[];
}

interface TopicGroup {
  key: string;
  icon: string;
  total: number;
  subcategories: SubcategoryGroup[];
}

const TOPIC_META: Record<string, { icon: string; subOrder: string[] }> = {
  "design-patterns": {
    icon: "i-lucide-blocks",
    subOrder: ["foundations", "creational", "structural", "behavioral", "synthesis"],
  },
  "software-architectures": {
    icon: "i-lucide-layers",
    subOrder: ["hexagonal-architecture"],
  },
};

const groupedTopics = computed<TopicGroup[]>(() => {
  const byCategory = new Map<string, PostSummary[]>();
  for (const post of posts.value ?? []) {
    const cat = post.category ?? "general";
    const list = byCategory.get(cat) ?? [];
    list.push(post);
    byCategory.set(cat, list);
  }

  const orderedKeys = [
    ...Object.keys(TOPIC_META).filter((k) => byCategory.has(k)),
    ...Array.from(byCategory.keys()).filter((k) => !(k in TOPIC_META)),
  ];

  return orderedKeys.map((catKey) => {
    const catPosts = [...(byCategory.get(catKey) ?? [])].sort(
      (a, b) => (a.order ?? 999) - (b.order ?? 999)
    );
    const bySub = new Map<string, PostSummary[]>();
    for (const post of catPosts) {
      const sub = post.subcategory ?? "general";
      const list = bySub.get(sub) ?? [];
      list.push(post);
      bySub.set(sub, list);
    }

    const meta = TOPIC_META[catKey];
    const subKeys = [
      ...(meta?.subOrder.filter((s) => bySub.has(s)) ?? []),
      ...Array.from(bySub.keys()).filter((s) => !meta?.subOrder.includes(s)),
    ];

    return {
      key: catKey,
      icon: meta?.icon ?? "i-lucide-folder",
      total: catPosts.length,
      subcategories: subKeys.map((subKey) => ({
        key: subKey,
        posts: bySub.get(subKey) ?? [],
      })),
    };
  });
});

const getTopicTitle = (key: string): string => {
  const path = `topics.categories.${key}.title`;
  return t(path) === path ? key : t(path);
};

const getTopicDescription = (key: string): string => {
  const path = `topics.categories.${key}.description`;
  return t(path) === path ? "" : t(path);
};

const getSubcategoryTitle = (key: string): string => {
  const path = `topics.subcategories.${key}`;
  return t(path) === path ? key : t(path);
};

useSeoMeta({
  title: () => `${t("navigation.categories")} — Camino a Senior`,
  description: () => t("topics.pageDescription"),
});
</script>

<template>
  <UPage class="w-full max-w-5xl py-10">
    <UPageHeader
      :title="$t('navigation.categories')"
      :description="$t('topics.pageDescription')"
      :ui="{ title: 'font-mono tracking-tight' }"
      class="mb-10"
    />

    <div class="flex flex-col gap-8">
      <section
        v-for="topic in groupedTopics"
        :key="topic.key"
        class="p-6 sm:p-8 rounded-2xl bg-(--ui-bg-elevated) border border-(--ui-border)"
      >
        <div class="flex flex-wrap items-start justify-between gap-4 pb-5 mb-6 border-b border-(--ui-border)">
          <div class="flex items-start gap-3.5">
            <div class="flex shrink-0 items-center justify-center w-11 h-11 rounded-xl bg-[#DCA006]/12 border border-[#DCA006]/35 text-[#DCA006]">
              <UIcon :name="topic.icon" class="w-5 h-5" />
            </div>
            <div>
              <h2 class="font-mono font-bold text-xl text-highlighted">
                {{ getTopicTitle(topic.key) }}
              </h2>
              <p v-if="getTopicDescription(topic.key)" class="mt-1 text-sm text-muted max-w-2xl">
                {{ getTopicDescription(topic.key) }}
              </p>
            </div>
          </div>

          <UBadge color="primary" variant="subtle" class="font-mono">
            {{ topic.total }} {{ $t("topics.articlesCount") }}
          </UBadge>
        </div>

        <div class="grid grid-cols-1 md:grid-cols-2 gap-6">
          <div
            v-for="sub in topic.subcategories"
            :key="sub.key"
            class="flex flex-col gap-3 p-4 rounded-xl bg-(--ui-bg) border border-(--ui-border-muted)"
          >
            <h3 class="font-mono font-semibold text-xs uppercase tracking-wider text-[#DCA006]">
              {{ getSubcategoryTitle(sub.key) }}
            </h3>

            <ul class="flex flex-col gap-2">
              <li v-for="article in sub.posts" :key="article.id">
                <NuxtLink
                  :to="localePath(`/articles${stripLocaleFromPath(article.path)}`)"
                  class="group flex items-start justify-between gap-3 py-1.5 text-sm text-toned hover:text-[#DCA006] transition-colors"
                >
                  <span class="flex items-baseline gap-2 min-w-0">
                    <span
                      v-if="article.order !== undefined"
                      class="font-mono text-xs text-[#A0673E] shrink-0"
                    >
                      {{ String(article.order).padStart(2, "0") }}.
                    </span>
                    <span class="font-medium truncate group-hover:underline">
                      {{ article.title }}
                    </span>
                  </span>
                  <UIcon
                    name="i-lucide-arrow-right"
                    class="w-4 h-4 shrink-0 mt-0.5 text-muted group-hover:text-[#DCA006] transition-transform group-hover:translate-x-0.5"
                  />
                </NuxtLink>
              </li>
            </ul>
          </div>
        </div>
      </section>
    </div>
  </UPage>
</template>
