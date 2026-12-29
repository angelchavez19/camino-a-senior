<script setup lang="ts">
defineProps<{
  alt: string;
  src: string;
}>();
</script>

<template>
  <figure class="my-6 w-full max-w-3xl mx-auto">
    <div class="w-full overflow-hidden rounded-xl border border-(--ui-border) bg-(--ui-bg-elevated)">
      <NuxtImg
        :src="src"
        :alt="alt"
        class="block w-full h-auto max-w-full my-0!"
        loading="lazy"
      />
    </div>
    <figcaption class="mt-2.5 text-center text-xs font-mono text-muted px-2">
      {{ alt }}
    </figcaption>
  </figure>
</template>
