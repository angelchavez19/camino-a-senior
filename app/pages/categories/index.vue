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
  "case-studies": {
    icon: "i-lucide-cloud",
    subOrder: ["cloud-architecture"],
  },
};

const searchQuery = ref("");
const openTopics = ref<Record<string, boolean>>({});
const openSubcategories = ref<Record<string, boolean>>({});

const normalizeText = (value: string): string =>
  value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();

const normalizedQuery = computed(() => normalizeText(searchQuery.value.trim()));
const isSearching = computed(() => normalizedQuery.value.length > 0);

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

const matchesQuery = (post: PostSummary, query: string): boolean => {
  if (!query) return true;
  const haystack = [
    post.title,
    post.description ?? "",
    post.category ? getTopicTitle(post.category) : "",
    post.subcategory ? getSubcategoryTitle(post.subcategory) : "",
    ...(post.tags ?? []),
  ]
    .map(normalizeText)
    .join(" ");

  return query.split(/\s+/).every((token) => haystack.includes(token));
};

const groupedTopics = computed<TopicGroup[]>(() => {
  const query = normalizedQuery.value;
  const byCategory = new Map<string, PostSummary[]>();

  for (const post of posts.value ?? []) {
    if (!matchesQuery(post, query)) continue;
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

const totalVisibleArticles = computed(() =>
  groupedTopics.value.reduce((sum, topic) => sum + topic.total, 0)
);

const subStateKey = (topicKey: string, subKey: string) => `${topicKey}:${subKey}`;

const isTopicOpen = (topicKey: string): boolean =>
  isSearching.value || Boolean(openTopics.value[topicKey]);

const isSubOpen = (topicKey: string, subKey: string): boolean =>
  isSearching.value || Boolean(openSubcategories.value[subStateKey(topicKey, subKey)]);

const setTopicOpen = (topicKey: string, value: boolean) => {
  if (isSearching.value) return;
  openTopics.value[topicKey] = value;
};

const setSubOpen = (topicKey: string, subKey: string, value: boolean) => {
  if (isSearching.value) return;
  openSubcategories.value[subStateKey(topicKey, subKey)] = value;
};

const allExpanded = computed(() => {
  if (groupedTopics.value.length === 0) return false;
  return groupedTopics.value.every(
    (topic) =>
      isTopicOpen(topic.key) &&
      topic.subcategories.every((sub) => isSubOpen(topic.key, sub.key))
  );
});

const toggleAll = () => {
  const target = !allExpanded.value;
  for (const topic of groupedTopics.value) {
    openTopics.value[topic.key] = target;
    for (const sub of topic.subcategories) {
      openSubcategories.value[subStateKey(topic.key, sub.key)] = target;
    }
  }
};

useSeoMeta({
  title: () => `${t("navigation.categories")} — Camino a Senior`,
  description: () => t("topics.pageDescription"),
});
</script>

<template>
  <UPage class="w-full min-w-0 max-w-5xl py-8 sm:py-10">
    <UPageHeader
      :title="$t('navigation.categories')"
      :description="$t('topics.pageDescription')"
      :ui="{ title: 'font-mono tracking-tight' }"
      class="mb-6"
    />

    <!-- Search + Expand/Collapse toolbar -->
    <div class="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 mb-8">
      <div class="relative flex-1">
        <UInput
          v-model="searchQuery"
          icon="i-lucide-search"
          size="lg"
          :placeholder="$t('topics.searchPlaceholder')"
          class="w-full"
          :ui="{ base: 'font-mono text-sm' }"
        >
          <template v-if="searchQuery" #trailing>
            <UButton
              color="neutral"
              variant="link"
              size="xs"
              icon="i-lucide-x"
              :aria-label="$t('topics.clearSearch')"
              @click="searchQuery = ''"
            />
          </template>
        </UInput>
      </div>

      <div class="flex items-center justify-between sm:justify-end gap-2.5">
        <span
          v-if="isSearching"
          class="font-mono text-xs text-muted px-2.5 py-1.5 rounded-lg bg-(--ui-bg-elevated) border border-(--ui-border)"
        >
          {{ totalVisibleArticles }} {{ $t("topics.matchesCount") }}
        </span>

        <UButton
          v-if="!isSearching && groupedTopics.length > 0"
          color="neutral"
          variant="outline"
          size="md"
          :icon="allExpanded ? 'i-lucide-chevrons-down-up' : 'i-lucide-chevrons-up-down'"
          class="font-mono text-xs cursor-pointer"
          @click="toggleAll"
        >
          {{ allExpanded ? $t("topics.collapseAll") : $t("topics.expandAll") }}
        </UButton>
      </div>
    </div>

    <!-- Empty search state -->
    <div
      v-if="groupedTopics.length === 0"
      class="flex flex-col items-center justify-center gap-3 p-10 rounded-2xl bg-(--ui-bg-elevated) border border-dashed border-(--ui-border) text-center"
    >
      <UIcon name="i-lucide-search-x" class="w-8 h-8 text-muted" />
      <p class="font-mono text-sm text-muted">
        {{ $t("topics.noResults") }}
      </p>
      <UButton
        color="primary"
        variant="subtle"
        size="sm"
        class="font-mono text-xs cursor-pointer"
        @click="searchQuery = ''"
      >
        {{ $t("topics.clearSearch") }}
      </UButton>
    </div>

    <!-- Collapsible Topic Cards -->
    <div v-else class="flex flex-col gap-4 sm:gap-5 min-w-0">
      <UCollapsible
        v-for="topic in groupedTopics"
        :key="topic.key"
        :open="isTopicOpen(topic.key)"
        :unmount-on-hide="false"
        class="w-full min-w-0 rounded-2xl bg-(--ui-bg-elevated) border border-(--ui-border) hover:border-[#DCA006]/45 transition-colors overflow-hidden"
        @update:open="(val) => setTopicOpen(topic.key, val)"
      >
        <template #default="{ open }">
          <button
            type="button"
            class="block w-full text-left p-4 sm:p-7 cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[#DCA006]/60"
          >
            <div class="grid grid-cols-1 sm:grid-cols-[minmax(0,1fr)_auto] items-start gap-3.5 sm:gap-4 w-full">
              <div class="grid grid-cols-[auto_minmax(0,1fr)] items-start gap-3 sm:gap-3.5 min-w-0">
                <div class="flex items-center justify-center w-10 h-10 sm:w-11 sm:h-11 rounded-xl bg-[#DCA006]/12 border border-[#DCA006]/35 text-[#DCA006]">
                  <UIcon :name="topic.icon" class="w-5 h-5" />
                </div>

                <div class="min-w-0">
                  <h2 class="font-mono font-bold text-base sm:text-xl text-highlighted break-words">
                    {{ getTopicTitle(topic.key) }}
                  </h2>
                  <p v-if="getTopicDescription(topic.key)" class="mt-1 text-xs sm:text-sm text-muted max-w-2xl break-words">
                    {{ getTopicDescription(topic.key) }}
                  </p>

                  <!-- Preview chips when collapsed -->
                  <div v-if="!open && topic.subcategories.length > 0" class="mt-3 flex flex-wrap gap-1.5">
                    <span
                      v-for="sub in topic.subcategories"
                      :key="sub.key"
                      class="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-(--ui-bg) border border-(--ui-border-muted) font-mono text-[11px] text-muted max-w-full"
                    >
                      <span class="truncate">{{ getSubcategoryTitle(sub.key) }}</span>
                      <span class="text-[#DCA006] shrink-0">({{ sub.posts.length }})</span>
                    </span>
                  </div>
                </div>
              </div>

              <div class="flex items-center justify-between sm:justify-end gap-2.5 sm:self-center pt-2 sm:pt-0 border-t sm:border-t-0 border-(--ui-border-muted)">
                <UBadge color="primary" variant="subtle" class="font-mono whitespace-nowrap">
                  {{ topic.total }} {{ $t("topics.articlesCount") }}
                </UBadge>
                <span class="flex items-center justify-center w-8 h-8 rounded-lg bg-(--ui-bg) border border-(--ui-border-muted) shrink-0">
                  <UIcon
                    name="i-lucide-chevron-down"
                    class="w-4 h-4 transition-transform duration-200"
                    :class="open ? 'rotate-180 text-[#DCA006]' : 'text-muted'"
                  />
                </span>
              </div>
            </div>
          </button>
        </template>

        <template #content>
          <div class="px-4 sm:px-7 pb-5 sm:pb-6 pt-2 border-t border-(--ui-border) min-w-0">
            <div class="grid grid-cols-1 md:grid-cols-2 gap-3 sm:gap-3.5 mt-3 min-w-0">
              <UCollapsible
                v-for="sub in topic.subcategories"
                :key="sub.key"
                :open="isSubOpen(topic.key, sub.key)"
                :unmount-on-hide="false"
                class="w-full min-w-0 rounded-xl bg-(--ui-bg) border border-(--ui-border-muted) hover:border-[#DCA006]/40 transition-colors overflow-hidden self-start"
                @update:open="(val) => setSubOpen(topic.key, sub.key, val)"
              >
                <template #default="{ open: subOpen }">
                  <button
                    type="button"
                    class="block w-full text-left px-3.5 sm:px-4 py-3 cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[#DCA006]/60"
                  >
                    <div class="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2.5 w-full">
                      <span class="font-mono font-semibold text-xs uppercase tracking-wider text-[#DCA006] truncate">
                        {{ getSubcategoryTitle(sub.key) }}
                      </span>

                      <span class="flex items-center gap-2 shrink-0">
                        <span class="px-2 py-0.5 rounded-md bg-(--ui-bg-elevated) border border-(--ui-border) font-mono text-[11px] text-muted">
                          {{ sub.posts.length }}
                        </span>
                        <UIcon
                          name="i-lucide-chevron-down"
                          class="w-4 h-4 transition-transform duration-200"
                          :class="subOpen ? 'rotate-180 text-[#DCA006]' : 'text-muted'"
                        />
                      </span>
                    </div>
                  </button>
                </template>

                <template #content>
                  <ul class="flex flex-col gap-1.5 px-3.5 sm:px-4 pb-3.5 pt-2 border-t border-(--ui-border-muted) min-w-0">
                    <li v-for="article in sub.posts" :key="article.id" class="min-w-0">
                      <NuxtLink
                        :to="localePath(`/articles${stripLocaleFromPath(article.path)}`)"
                        class="group flex items-start justify-between gap-2.5 py-1.5 text-xs sm:text-sm text-toned hover:text-[#DCA006] transition-colors min-w-0"
                      >
                        <span class="flex items-baseline gap-2 min-w-0 flex-1">
                          <span
                            v-if="article.order !== undefined"
                            class="font-mono text-xs text-[#A0673E] shrink-0"
                          >
                            {{ String(article.order).padStart(2, "0") }}.
                          </span>
                          <span class="font-medium line-clamp-2 sm:truncate group-hover:underline break-words">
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
                </template>
              </UCollapsible>
            </div>
          </div>
        </template>
      </UCollapsible>
    </div>
  </UPage>
</template>
