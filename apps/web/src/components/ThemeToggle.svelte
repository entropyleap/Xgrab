<script lang="ts">
  import { Moon, Sun } from '@lucide/svelte';
  import { t } from '../lib/i18n.svelte';

  let theme = $state<'light' | 'dark'>(document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light');

  let label = $derived(theme === 'dark' ? t('theme.toLight') : t('theme.toDark'));

  function toggleTheme() {
    const root = document.documentElement;
    root.classList.add('theme-switching');
    theme = theme === 'dark' ? 'light' : 'dark';
    root.dataset.theme = theme;
    try {
      localStorage.setItem('tools37-theme', theme);
      localStorage.setItem('xgrab-theme', theme);
    } catch {
      // Private mode: theme still applies for this visit.
    }
    void root.offsetHeight;
    requestAnimationFrame(() => root.classList.remove('theme-switching'));
  }
</script>

<button
  type="button"
  onclick={toggleTheme}
  aria-label={label}
  title={label}
  class="icon-btn max-sm:size-8"
>
  {#if theme === 'dark'}
    <Sun size={18} strokeWidth={2} aria-hidden="true" />
  {:else}
    <Moon size={18} strokeWidth={2} aria-hidden="true" />
  {/if}
</button>
