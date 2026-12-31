<script setup lang="ts">
import type { DropdownMenuItem } from "@nuxt/ui";
import type { LocaleT } from "~/types";

const githubRepository = "https://github.com/angelchavez19/camino-a-senior";
const portfolioUrl = "https://angelchavez.dev";

const year = new Date().getUTCFullYear();

const { locale, setLocale, t } = useI18n();
const localePath = useLocalePath();

const localeOptions: Array<{ label: string; shortLabel: string; value: LocaleT }> = [
  { label: "English", shortLabel: "EN", value: "en" },
  { label: "Español", shortLabel: "ES", value: "es" },
];

const currentLocaleLabel = computed(
  () => localeOptions.find((l) => l.value === locale.value)?.label ?? "English"
);

const localeMenuItems = computed<DropdownMenuItem[]>(() =>
  localeOptions.map((opt) => ({
    label: opt.label,
    icon: locale.value === opt.value ? "i-lucide-check" : undefined,
    onSelect: () => {
      setLocale(opt.value);
    },
  }))
);

const items = computed(() => {
  void locale.value;

  return [
    {
      label: t("navigation.articles"),
      to: localePath("/articles"),
      icon: "i-lucide-file-text",
    },
    {
      label: t("navigation.categories"),
      to: localePath("/categories"),
      icon: "i-lucide-folder",
    },
    {
      label: t("navigation.reading-lists"),
      to: localePath("/reading-lists"),
      icon: "i-lucide-bookmark",
    },
  ];
});

defineShortcuts({
  ".": () => {
    window.open(githubRepository, "_blank");
  },
});
</script>

<template>
  <UHeader :to="$localePath('/')" mode="drawer">
    <template #title>
      <div class="flex items-center gap-2 min-w-0">
        <img src="/favicon.svg" alt="AC logo" class="w-4.5 h-4.5 sm:w-5 sm:h-5 shrink-0" />
        <span class="font-mono font-bold tracking-tight text-highlighted whitespace-nowrap truncate">
          Camino a <span class="text-[#DCA006]">Senior</span>
        </span>
      </div>
    </template>

    <UNavigationMenu :items="items" />

    <template #right>
      <UDropdownMenu
        :modal="false"
        :items="localeMenuItems"
        :content="{ align: 'end' }"
      >
        <UButton
          color="neutral"
          variant="outline"
          size="sm"
          icon="i-heroicons-language"
          trailing-icon="i-lucide-chevron-down"
          :label="currentLocaleLabel"
          class="hidden sm:inline-flex cursor-pointer"
        />
      </UDropdownMenu>

      <UColorModeButton />

      <UTooltip :text="$t('layouts.default.header.portfolio')">
        <UButton
          color="neutral"
          variant="ghost"
          :to="portfolioUrl"
          target="_blank"
          icon="i-lucide-user-round"
          aria-label="Portfolio"
          class="hidden sm:inline-flex"
        />
      </UTooltip>

      <UTooltip :text="$t('layouts.default.header.github')" :kbds="['.']">
        <UButton
          color="neutral"
          variant="ghost"
          :to="githubRepository"
          target="_blank"
          icon="i-simple-icons-github"
          aria-label="GitHub"
          class="hidden sm:inline-flex"
        />
      </UTooltip>
    </template>

    <template #body>
      <UNavigationMenu :items="items" orientation="vertical" class="-mx-2.5" />

      <div class="mt-4 pt-4 border-t border-(--ui-border) flex flex-col gap-3">
        <div class="grid grid-cols-2 gap-2">
          <UButton
            v-for="opt in localeOptions"
            :key="opt.value"
            :color="locale === opt.value ? 'primary' : 'neutral'"
            :variant="locale === opt.value ? 'subtle' : 'outline'"
            icon="i-heroicons-language"
            class="justify-center font-mono text-xs cursor-pointer"
            @click="setLocale(opt.value)"
          >
            {{ opt.label }}
          </UButton>
        </div>

        <div class="grid grid-cols-2 gap-2">
          <UButton
            color="neutral"
            variant="outline"
            :to="portfolioUrl"
            target="_blank"
            icon="i-lucide-user-round"
            class="justify-center font-mono text-xs"
          >
            Portfolio
          </UButton>

          <UButton
            color="neutral"
            variant="outline"
            :to="githubRepository"
            target="_blank"
            icon="i-simple-icons-github"
            class="justify-center font-mono text-xs"
          >
            GitHub
          </UButton>
        </div>
      </div>
    </template>
  </UHeader>

  <UMain class="w-full min-w-0 flex flex-col items-center px-4 sm:px-6 overflow-x-clip">
    <slot />
  </UMain>

  <footer class="border-t border-(--ui-border) py-8 mt-16">
    <UContainer
      class="flex flex-col sm:flex-row items-center justify-between gap-4 text-xs font-mono text-muted"
    >
      <div class="flex items-center gap-2">
        <img src="/favicon.svg" alt="AC logo" class="w-4 h-4 shrink-0" />
        <span>
          © {{ year }} Camino a Senior ·
          <a
            :href="portfolioUrl"
            target="_blank"
            rel="noopener noreferrer"
            class="text-[#DCA006] hover:underline"
          >
            angelchavez.dev
          </a>
        </span>
      </div>

      <UButton
        color="neutral"
        variant="ghost"
        size="sm"
        icon="i-simple-icons-github"
        :to="githubRepository"
        target="_blank"
      >
        {{ $t("layouts.default.footer.contribute") }}
      </UButton>
    </UContainer>
  </footer>
</template>
