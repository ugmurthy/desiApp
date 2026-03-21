import { sveltekit } from '@sveltejs/kit/vite';
import { defineConfig } from 'vite';
import tailwindcss from '@tailwindcss/vite';

export default defineConfig({
	plugins: [tailwindcss(), sveltekit()],
	server: {
		allowedHosts: ['ugms-macpro-m4.tail378747.ts.net','3e33-2401-4900-8838-14fe-d571-c984-4b57-becb.ngrok-free.app']
	}
});
