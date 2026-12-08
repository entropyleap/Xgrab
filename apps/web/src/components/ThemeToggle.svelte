<script lang="ts">
  import { Moon, Sun } from '@lucide/svelte';

  let theme = $state<'light' | 'dark'>(document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light');

  function toggleTheme() {
    theme = theme === 'dark' ? 'light' : 'dark';
    document.documentElement.dataset.theme = theme;
    localStorage.setItem('xgrab-theme', theme);
  }
</script>

<button
  type="button"
  onclick={toggleTheme}
  aria-label={theme === 'dark' ? '切换到浅色模式' : '切换到深色模式'}
  title={theme === 'dark' ? '切换到浅色模式' : '切换到深色模式'}
  class="inline-flex h-11 w-11 items-center justify-center border border-line bg-card text-text transition-colors hover:bg-code sm:h-9 sm:w-9"
>
  {#if theme === 'dark'}
    <Sun size={16} strokeWidth={1.8} />
  {:else}
    <Moon size={16} strokeWidth={1.8} />
  {/if}
</button>
