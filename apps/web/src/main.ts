import { mount } from 'svelte';
import App from './App.svelte';
import { applyLocaleDocument } from './lib/i18n.svelte';
import './index.css';

const target = document.getElementById('app');
if (!target) throw new Error('missing #app element');

applyLocaleDocument();

mount(App, { target });
