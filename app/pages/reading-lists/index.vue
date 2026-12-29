<script setup lang="ts">
import type { PostSummary } from "~/utils/query-collection";

const { locale, t } = useI18n();
const localePath = useLocalePath();

const { data: posts } = await useAsyncData(
  () => `reading-lists-posts-${locale.value}`,
  () => getAllInfoPosts(locale.value),
  { watch: [locale] }
);

const DESIGN_PATTERN_SUBORDER = [
  "foundations",
  "creational",
  "structural",
  "behavioral",
  "synthesis",
];

interface TrackSection {
  key: string;
  rangeLabel: string;
  posts: PostSummary[];
}

const searchQuery = ref("");
const openTracks = ref<Record<string, boolean>>({});
const openSections = ref<Record<string, boolean>>({});

const normalizeText = (value: string): string =>
  value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();

const normalizedQuery = computed(() => normalizeText(searchQuery.value.trim()));
const isSearching = computed(() => normalizedQuery.value.length > 0);

const getSubcategoryTitle = (key: string): string => {
  const path = `topics.subcategories.${key}`;
  return t(path) === path ? key : t(path);
};

const matchesQuery = (post: PostSummary, query: string): boolean => {
  if (!query) return true;
  const haystack = [
    post.title,
    post.description ?? "",
    post.subcategory ? getSubcategoryTitle(post.subcategory) : "",
    ...(post.tags ?? []),
  ]
    .map(normalizeText)
    .join(" ");

  return query.split(/\s+/).every((token) => haystack.includes(token));
};

const allDesignPatternPosts = computed(() =>
  [...(posts.value ?? [])]
    .filter((p) => p.category === "design-patterns")
    .sort((a, b) => (a.order ?? 999) - (b.order ?? 999))
);

const filteredDesignPatternPosts = computed(() =>
  allDesignPatternPosts.value.filter((p) => matchesQuery(p, normalizedQuery.value))
);

const designPatternSections = computed<TrackSection[]>(() => {
  const bySub = new Map<string, PostSummary[]>();
  for (const post of filteredDesignPatternPosts.value) {
    const sub = post.subcategory ?? "general";
    const list = bySub.get(sub) ?? [];
    list.push(post);
    bySub.set(sub, list);
  }

  const subKeys = [
    ...DESIGN_PATTERN_SUBORDER.filter((k) => bySub.has(k)),
    ...Array.from(bySub.keys()).filter((k) => !DESIGN_PATTERN_SUBORDER.includes(k)),
  ];

  return subKeys.map((key) => {
    const sectionPosts = bySub.get(key) ?? [];
    const first = String(sectionPosts[0]?.order ?? 0).padStart(2, "0");
    const last = String(sectionPosts[sectionPosts.length - 1]?.order ?? 0).padStart(2, "0");
    return {
      key,
      rangeLabel: first === last ? first : `${first}–${last}`,
      posts: sectionPosts,
    };
  });
});

const architecturePosts = computed(() =>
  [...(posts.value ?? [])]
    .filter(
      (p) =>
        p.category === "software-architectures" &&
        matchesQuery(p, normalizedQuery.value)
    )
    .sort((a, b) => (a.order ?? 999) - (b.order ?? 999))
);

const totalVisibleArticles = computed(
  () => filteredDesignPatternPosts.value.length + architecturePosts.value.length
);

const isTrackOpen = (trackKey: string): boolean =>
  isSearching.value || Boolean(openTracks.value[trackKey]);

const setTrackOpen = (trackKey: string, value: boolean) => {
  if (isSearching.value) return;
  openTracks.value[trackKey] = value;
};

const isSectionOpen = (sectionKey: string): boolean =>
  isSearching.value || Boolean(openSections.value[sectionKey]);

const setSectionOpen = (sectionKey: string, value: boolean) => {
  if (isSearching.value) return;
  openSections.value[sectionKey] = value;
};

const allExpanded = computed(() => {
  const hasTrack1 = filteredDesignPatternPosts.value.length > 0;
  const hasTrack2 = architecturePosts.value.length > 0;
  if (!hasTrack1 && !hasTrack2) return false;

  const track1Expanded =
    !hasTrack1 ||
    (isTrackOpen("track1") &&
      designPatternSections.value.every((s) => isSectionOpen(s.key)));
  const track2Expanded = !hasTrack2 || isTrackOpen("track2");

  return track1Expanded && track2Expanded;
});

const toggleAll = () => {
  const target = !allExpanded.value;
  openTracks.value.track1 = target;
  openTracks.value.track2 = target;
  for (const section of designPatternSections.value) {
    openSections.value[section.key] = target;
  }
};

useSeoMeta({
  title: () => `${t("navigation.reading-lists")} — Camino a Senior`,
  description: () => t("readingLists.pageDescription"),
});
</script>

<template>
  <UPage class="w-full min-w-0 max-w-5xl py-8 sm:py-10">
    <UPageHeader
      :title="$t('navigation.reading-lists')"
      :description="$t('readingLists.pageDescription')"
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
          v-if="!isSearching && totalVisibleArticles > 0"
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
      v-if="totalVisibleArticles === 0"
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

    <div v-else class="flex flex-col gap-4 sm:gap-5 min-w-0">
      <!-- Track 1: Design Patterns from Zero -->
      <UCollapsible
        v-if="filteredDesignPatternPosts.length > 0"
        :open="isTrackOpen('track1')"
        :unmount-on-hide="false"
        class="w-full min-w-0 rounded-2xl bg-(--ui-bg-elevated) border border-(--ui-border) hover:border-[#DCA006]/45 transition-colors overflow-hidden"
        @update:open="(val) => setTrackOpen('track1', val)"
      >
        <template #default="{ open }">
          <button
            type="button"
            class="block w-full text-left p-4 sm:p-7 cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[#DCA006]/60"
          >
            <div class="grid grid-cols-1 sm:grid-cols-[minmax(0,1fr)_auto] items-start gap-3.5 sm:gap-4 w-full">
              <div class="min-w-0">
                <span class="font-mono text-xs uppercase tracking-wider text-[#DCA006]">
                  {{ $t("readingLists.track1.badge") }}
                </span>
                <h2 class="mt-1 font-mono font-bold text-base sm:text-xl text-highlighted break-words">
                  {{ $t("readingLists.track1.title") }}
                </h2>
                <p class="mt-1 text-xs sm:text-sm text-muted max-w-2xl break-words">
                  {{ $t("readingLists.track1.description") }}
                </p>

                <!-- Section preview chips when collapsed -->
                <div v-if="!open" class="mt-3 flex flex-wrap gap-1.5">
                  <span
                    v-for="section in designPatternSections"
                    :key="section.key"
                    class="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-(--ui-bg) border border-(--ui-border-muted) font-mono text-[11px] text-muted max-w-full"
                  >
                    <span class="text-[#A0673E] shrink-0">{{ section.rangeLabel }}</span>
                    <span class="truncate">{{ getSubcategoryTitle(section.key) }}</span>
                  </span>
                </div>
              </div>

              <div class="flex items-center justify-between sm:justify-end gap-2.5 sm:self-center pt-2 sm:pt-0 border-t sm:border-t-0 border-(--ui-border-muted)">
                <UBadge
                  :color="allDesignPatternPosts.length >= 25 ? 'success' : 'primary'"
                  variant="subtle"
                  class="font-mono whitespace-nowrap"
                >
                  <template v-if="isSearching">
                    {{ filteredDesignPatternPosts.length }} / {{ allDesignPatternPosts.length }}
                  </template>
                  <template v-else>
                    {{ allDesignPatternPosts.length }} / 25
                  </template>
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
          <div class="px-4 sm:px-7 pb-5 sm:pb-6 pt-3 border-t border-(--ui-border) flex flex-col gap-3 min-w-0">
            <!-- Collapsible sub-blocks preserving 00-24 order -->
            <UCollapsible
              v-for="section in designPatternSections"
              :key="section.key"
              :open="isSectionOpen(section.key)"
              :unmount-on-hide="false"
              class="w-full min-w-0 rounded-xl bg-(--ui-bg) border border-(--ui-border-muted) hover:border-[#DCA006]/40 transition-colors overflow-hidden"
              @update:open="(val) => setSectionOpen(section.key, val)"
            >
              <template #default="{ open: sectionOpen }">
                <button
                  type="button"
                  class="block w-full text-left px-3.5 sm:px-4 py-3 cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[#DCA006]/60"
                >
                  <div class="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2.5 w-full">
                    <div class="flex items-center gap-2 sm:gap-2.5 min-w-0">
                      <span class="px-2 py-0.5 rounded-md bg-[#DCA006]/12 border border-[#DCA006]/30 font-mono text-[11px] font-bold text-[#DCA006] shrink-0">
                        {{ section.rangeLabel }}
                      </span>
                      <span class="font-mono font-semibold text-xs sm:text-sm text-highlighted truncate">
                        {{ getSubcategoryTitle(section.key) }}
                      </span>
                    </div>

                    <div class="flex items-center gap-2 shrink-0">
                      <span class="font-mono text-xs text-muted">
                        {{ section.posts.length }}
                      </span>
                      <UIcon
                        name="i-lucide-chevron-down"
                        class="w-4 h-4 transition-transform duration-200"
                        :class="sectionOpen ? 'rotate-180 text-[#DCA006]' : 'text-muted'"
                      />
                    </div>
                  </div>
                </button>
              </template>

              <template #content>
                <ol class="flex flex-col gap-2 px-3 sm:px-3.5 pb-3.5 pt-2 border-t border-(--ui-border-muted) min-w-0">
                  <li v-for="article in section.posts" :key="article.id" class="min-w-0">
                    <NuxtLink
                      :to="localePath(`/articles${stripLocaleFromPath(article.path)}`)"
                      class="group flex items-center justify-between gap-3 px-3 sm:px-3.5 py-2.5 rounded-xl bg-(--ui-bg-elevated) border border-(--ui-border-muted) hover:border-[#DCA006]/60 transition-colors min-w-0"
                    >
                      <div class="flex items-start sm:items-center gap-2.5 sm:gap-3 min-w-0 flex-1">
                        <span class="flex shrink-0 items-center justify-center w-7 h-7 rounded-lg bg-[#DCA006]/12 border border-[#DCA006]/30 font-mono text-xs font-bold text-[#DCA006]">
                          {{ String(article.order ?? 0).padStart(2, "0") }}
                        </span>
                        <p class="font-mono font-semibold text-xs sm:text-sm text-highlighted group-hover:text-[#DCA006] line-clamp-2 sm:truncate break-words transition-colors">
                          {{ article.title }}
                        </p>
                      </div>

                      <UIcon
                        name="i-lucide-arrow-right"
                        class="w-4 h-4 shrink-0 text-muted group-hover:text-[#DCA006] transition-transform group-hover:translate-x-0.5"
                      />
                    </NuxtLink>
                  </li>
                </ol>
              </template>
            </UCollapsible>

            <div class="mt-2 px-4 py-3 rounded-xl border border-dashed border-(--ui-border) font-mono text-xs text-muted break-words">
              {{ $t("readingLists.track1.upcoming") }}
            </div>
          </div>
        </template>
      </UCollapsible>

      <!-- Track 2: Software Architecture -->
      <UCollapsible
        v-if="architecturePosts.length > 0"
        :open="isTrackOpen('track2')"
        :unmount-on-hide="false"
        class="w-full min-w-0 rounded-2xl bg-(--ui-bg-elevated) border border-(--ui-border) hover:border-[#A0673E]/55 transition-colors overflow-hidden"
        @update:open="(val) => setTrackOpen('track2', val)"
      >
        <template #default="{ open }">
          <button
            type="button"
            class="block w-full text-left p-4 sm:p-7 cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[#DCA006]/60"
          >
            <div class="grid grid-cols-1 sm:grid-cols-[minmax(0,1fr)_auto] items-start gap-3.5 sm:gap-4 w-full">
              <div class="min-w-0">
                <span class="font-mono text-xs uppercase tracking-wider text-[#A0673E]">
                  {{ $t("readingLists.track2.badge") }}
                </span>
                <h2 class="mt-1 font-mono font-bold text-base sm:text-xl text-highlighted break-words">
                  {{ $t("readingLists.track2.title") }}
                </h2>
                <p class="mt-1 text-xs sm:text-sm text-muted max-w-2xl break-words">
                  {{ $t("readingLists.track2.description") }}
                </p>
              </div>

              <div class="flex items-center justify-between sm:justify-end gap-2.5 sm:self-center pt-2 sm:pt-0 border-t sm:border-t-0 border-(--ui-border-muted)">
                <UBadge color="neutral" variant="subtle" class="font-mono whitespace-nowrap">
                  {{ architecturePosts.length }} {{ $t("topics.articlesCount") }}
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
          <div class="px-4 sm:px-7 pb-5 sm:pb-6 pt-3 border-t border-(--ui-border) min-w-0">
            <ol class="flex flex-col gap-2.5 min-w-0">
              <li v-for="article in architecturePosts" :key="article.id" class="min-w-0">
                <NuxtLink
                  :to="localePath(`/articles${stripLocaleFromPath(article.path)}`)"
                  class="group flex items-center justify-between gap-3 px-3.5 sm:px-4 py-3 rounded-xl bg-(--ui-bg) border border-(--ui-border-muted) hover:border-[#DCA006]/60 transition-colors min-w-0"
                >
                  <span class="font-mono font-semibold text-xs sm:text-sm text-highlighted group-hover:text-[#DCA006] line-clamp-2 sm:truncate break-words transition-colors">
                    {{ article.title }}
                  </span>
                  <UIcon
                    name="i-lucide-arrow-right"
                    class="w-4 h-4 shrink-0 text-muted group-hover:text-[#DCA006] transition-transform group-hover:translate-x-0.5"
                  />
                </NuxtLink>
              </li>
            </ol>
          </div>
        </template>
      </UCollapsible>
    </div>
  </UPage>
</template>
