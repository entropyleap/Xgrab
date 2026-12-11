<script lang="ts">
  import { i18n, setLocale, t } from '../lib/i18n.svelte';

  let label = $derived(i18n.locale === 'zh' ? 'EN' : '中');
  let accessibleName = $derived(i18n.locale === 'zh' ? t('locale.switchToEnglish') : t('locale.switchToChinese'));
</script>

<button
  type="button"
  onclick={() => setLocale(i18n.locale === 'zh' ? 'en' : 'zh')}
  aria-label={accessibleName}
  title={accessibleName}
  class="icon-btn max-sm:size-8 text-[13px] font-semibold"
>
  <span aria-hidden="true">{label}</span>
</button>
