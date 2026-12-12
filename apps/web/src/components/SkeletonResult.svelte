<script lang="ts">
  import { t } from '../lib/i18n.svelte';
</script>

<div class="mx-auto mt-6 w-full max-w-5xl px-4 sm:mt-8 sm:px-5" aria-label={t('result.loading')}>
  <div class="overflow-hidden rounded-2xl border border-line bg-card shadow-[var(--shadow-raised)]">
    <div class="border-b border-line p-4">
      <div class="mb-3 flex items-center gap-3">
        <div class="skeleton h-10 w-10 rounded-full"></div>
        <div class="flex-1">
          <div class="skeleton mb-2 h-3 w-36 rounded-sm"></div>
          <div class="skeleton h-3 w-24 rounded-sm"></div>
        </div>
      </div>
      <div class="skeleton mb-2 h-3 w-full rounded-sm"></div>
      <div class="skeleton h-3 w-2/3 rounded-sm"></div>
    </div>
    <div class="grid gap-3 p-3 sm:grid-cols-2">
      <div class="skeleton aspect-[4/3] rounded-xl"></div>
      <div class="skeleton aspect-[4/3] rounded-xl"></div>
    </div>
  </div>
</div>
