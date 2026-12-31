<script setup lang="ts">
const props = defineProps<{
  alt: string;
  src: string;
}>();

const { t } = useI18n();
const isOpen = ref(false);
const isZoomed = ref(false);

const openLightbox = () => {
  isOpen.value = true;
  isZoomed.value = false;
};

const closeLightbox = () => {
  isOpen.value = false;
  isZoomed.value = false;
};

const toggleZoom = () => {
  isZoomed.value = !isZoomed.value;
};

const onKeydown = (event: KeyboardEvent) => {
  if (!isOpen.value) return;
  if (event.key === "Escape") {
    closeLightbox();
  } else if (event.key === "+" || event.key === "=") {
    isZoomed.value = true;
  } else if (event.key === "-" || event.key === "0") {
    isZoomed.value = false;
  }
};

watch(isOpen, (open) => {
  if (!import.meta.client) return;
  if (open) {
    document.documentElement.style.overflow = "hidden";
    window.addEventListener("keydown", onKeydown);
  } else {
    document.documentElement.style.overflow = "";
    window.removeEventListener("keydown", onKeydown);
  }
});

onBeforeUnmount(() => {
  if (!import.meta.client) return;
  document.documentElement.style.overflow = "";
  window.removeEventListener("keydown", onKeydown);
});
</script>

<template>
  <figure class="my-6 w-full max-w-3xl mx-auto">
    <button
      type="button"
      :aria-label="`${t('imageLightbox.open')}: ${props.alt}`"
      class="group relative block w-full overflow-hidden rounded-xl border border-(--ui-border) hover:border-[#DCA006]/60 bg-(--ui-bg-elevated) transition-colors cursor-zoom-in focus:outline-none focus-visible:ring-2 focus-visible:ring-[#DCA006]/70"
      @click="openLightbox"
    >
      <img
        :src="props.src"
        :alt="props.alt"
        class="block w-full h-auto max-w-full my-0! transition-transform duration-200 group-hover:scale-[1.01]"
        loading="lazy"
        decoding="async"
      />
      <span
        aria-hidden="true"
        class="pointer-events-none absolute top-3 right-3 inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#0F1014]/85 border border-[#262933] text-[#F4F3F4] font-mono text-[11px] opacity-0 group-hover:opacity-100 group-focus-visible:opacity-100 transition-opacity backdrop-blur-xs"
      >
        <UIcon name="i-lucide-maximize-2" class="w-3.5 h-3.5 text-[#DCA006]" />
        <span>{{ t("imageLightbox.expand") }}</span>
      </span>
    </button>

    <figcaption class="mt-2.5 text-center text-xs font-mono text-muted px-2">
      {{ props.alt }}
    </figcaption>

    <Teleport to="body">
      <Transition
        enter-active-class="transition duration-150 ease-out"
        enter-from-class="opacity-0"
        enter-to-class="opacity-100"
        leave-active-class="transition duration-150 ease-in"
        leave-from-class="opacity-100"
        leave-to-class="opacity-0"
      >
        <div
          v-if="isOpen"
          role="dialog"
          aria-modal="true"
          :aria-label="props.alt"
          class="fixed inset-0 z-[100] flex flex-col bg-black/90 backdrop-blur-sm"
          @click.self="closeLightbox"
        >
          <!-- Top toolbar -->
          <div class="flex items-center justify-between gap-3 px-4 sm:px-6 py-3 border-b border-white/10 bg-[#0F1014]/80 shrink-0">
            <p class="font-mono text-xs text-[#C4C2C3] truncate">
              {{ props.alt }}
            </p>
            <div class="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                :aria-label="isZoomed ? t('imageLightbox.zoomOut') : t('imageLightbox.zoomIn')"
                class="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-[#15171D] hover:bg-[#1B1E26] border border-[#262933] hover:border-[#DCA006]/60 text-xs font-mono text-[#F4F3F4] transition-colors cursor-pointer"
                @click="toggleZoom"
              >
                <UIcon
                  :name="isZoomed ? 'i-lucide-zoom-out' : 'i-lucide-zoom-in'"
                  class="w-4 h-4 text-[#DCA006]"
                />
                <span class="hidden sm:inline">{{ isZoomed ? "100%" : "150%" }}</span>
              </button>

              <a
                :href="props.src"
                target="_blank"
                rel="noopener noreferrer"
                :aria-label="t('imageLightbox.openOriginal')"
                class="inline-flex items-center justify-center p-1.5 rounded-lg bg-[#15171D] hover:bg-[#1B1E26] border border-[#262933] hover:border-[#DCA006]/60 text-[#F4F3F4] transition-colors"
              >
                <UIcon name="i-lucide-external-link" class="w-4 h-4 text-[#98979A]" />
              </a>

              <button
                type="button"
                :aria-label="t('imageLightbox.close')"
                class="inline-flex items-center justify-center p-1.5 rounded-lg bg-[#15171D] hover:bg-[#1B1E26] border border-[#262933] hover:border-[#DCA006]/60 text-[#F4F3F4] transition-colors cursor-pointer"
                @click="closeLightbox"
              >
                <UIcon name="i-lucide-x" class="w-4 h-4" />
              </button>
            </div>
          </div>

          <!-- Scrollable image viewport -->
          <div
            class="flex-1 overflow-auto p-4 sm:p-8 flex"
            @click.self="closeLightbox"
          >
            <img
              :src="props.src"
              :alt="props.alt"
              :class="
                isZoomed
                  ? 'm-auto w-[1400px] max-w-none h-auto cursor-zoom-out rounded-xl border border-[#262933] bg-[#0F1014] shadow-2xl shrink-0'
                  : 'm-auto max-w-[94vw] max-h-[82vh] w-auto h-auto object-contain cursor-zoom-in rounded-xl border border-[#262933] bg-[#0F1014] shadow-2xl'
              "
              @click="toggleZoom"
            />
          </div>
        </div>
      </Transition>
    </Teleport>
  </figure>
</template>
