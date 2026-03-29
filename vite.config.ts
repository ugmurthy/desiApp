import { sveltekit } from '@sveltejs/kit/vite';
import { defineConfig } from 'vite';
import tailwindcss from '@tailwindcss/vite';

export default defineConfig({
	plugins: [tailwindcss(), sveltekit()],
	server: {
		allowedHosts: ['ugms-macpro-m4.tail378747.ts.net','6390-106-217-109-41.ngrok-free.app']
	}
});
