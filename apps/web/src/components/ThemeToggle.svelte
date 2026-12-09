<script lang="ts">
  import { Moon, Sun } from '@lucide/svelte';
  import { t } from '../lib/i18n.svelte';

  let theme = $state<'light' | 'dark'>(document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light');

  let label = $derived(theme === 'dark' ? t('theme.toLight') : t('theme.toDark'));

  function toggleTheme() {
    theme = theme === 'dark' ? 'light' : 'dark';
    document.documentElement.dataset.theme = theme;
    localStorage.setItem('xgrab-theme', theme);
  }
</script>

<button
  type="button"
  onclick={toggleTheme}
  aria-label={label}
  title={label}
  class="inline-flex h-11 w-11 items-center justify-center border border-line bg-card text-text transition-colors hover:bg-code sm:h-9 sm:w-9"
>
  {#if theme === 'dark'}
    <Sun size={16} strokeWidth={1.8} />
  {:else}
    <Moon size={16} strokeWidth={1.8} />
  {/if}
</button>
