<script lang="ts">
  import { i18n, setLocale, t } from '../lib/i18n.svelte';

  let label = $derived(i18n.locale === 'zh' ? 'EN' : '中文');
  let accessibleName = $derived(i18n.locale === 'zh' ? t('locale.switchToEnglish') : t('locale.switchToChinese'));
</script>

<button
  type="button"
  onclick={() => setLocale(i18n.locale === 'zh' ? 'en' : 'zh')}
  aria-label={accessibleName}
  title={accessibleName}
  class="inline-flex h-11 min-w-11 shrink-0 items-center justify-center border border-line bg-card px-2 font-mono text-xs font-medium text-text transition-colors hover:bg-code sm:h-9 sm:min-w-9"
>
  {label}
</button>
