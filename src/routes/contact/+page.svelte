<script lang="ts">
	import Button from '$lib/components/Button.svelte';
	import ScrollAnimate from '$lib/components/ScrollAnimate.svelte';
</script>

<section class="px-4 py-16 sm:px-6 sm:py-20">
        <div class="mx-auto max-w-2xl text-center">
                <ScrollAnimate variant="fade-in">
                        <h1 class="text-3xl font-bold sm:text-4xl md:text-5xl" style="color: var(--color-text);">Get in Touch</h1>
                        <p class="mt-4 text-base sm:text-lg" style="color: var(--color-text-secondary);">
                                Have a question or want to learn more? We'd love to hear from you.
                        </p>
                </ScrollAnimate>
        </div>
</section>

<section class="px-4 pb-16 sm:px-6 sm:pb-20">
        <div class="mx-auto max-w-2xl">
                <ScrollAnimate variant="slide-up">
                        <div
                                class="rounded-lg p-6 sm:p-8 text-center"
                                style="background-color: var(--color-bg-secondary); border: 1px solid var(--color-border);"
                        >
				<svg
					class="mx-auto mb-4"
					xmlns="http://www.w3.org/2000/svg"
					width="48"
					height="48"
					viewBox="0 0 24 24"
					fill="none"
					stroke="currentColor"
					stroke-width="1.5"
					stroke-linecap="round"
					stroke-linejoin="round"
					style="color: var(--color-primary);"
				>
					<rect width="20" height="16" x="2" y="4" rx="2" />
					<path d="m22 7-8.97 5.7a1.94 1.94 0 0 1-2.06 0L2 7" />
				</svg>
				<h2 class="mb-2 text-xl font-semibold" style="color: var(--color-text);">Email Us</h2>
				<p class="mb-6" style="color: var(--color-text-secondary);">
					Drop us a line and we'll get back to you within 24 hours.
				</p>
				<Button href="mailto:hello@desi.ai" size="lg">hello@desi.ai</Button>
			</div>
		</ScrollAnimate>

                <ScrollAnimate variant="slide-up" delay={200}>
                        <div class="mt-8 grid grid-cols-1 gap-6 md:grid-cols-2">
                                <div
                                        class="rounded-lg p-6"
                                        style="background-color: var(--color-bg-secondary); border: 1px solid var(--color-border);"
                                >
					<svg
						class="mb-3"
						xmlns="http://www.w3.org/2000/svg"
						width="24"
						height="24"
						viewBox="0 0 24 24"
						fill="none"
						stroke="currentColor"
						stroke-width="1.5"
						stroke-linecap="round"
						stroke-linejoin="round"
						style="color: var(--color-primary);"
					>
						<path d="M20 10c0 6-8 12-8 12s-8-6-8-12a8 8 0 0 1 16 0Z" />
						<circle cx="12" cy="10" r="3" />
					</svg>
					<h3 class="mb-2 font-semibold" style="color: var(--color-text);">Office</h3>
					<p class="text-sm" style="color: var(--color-text-secondary);">
						San Francisco, CA<br />United States
					</p>
				</div>

				<div
					class="rounded-lg p-6"
					style="background-color: var(--color-bg-secondary); border: 1px solid var(--color-border);"
				>
					<h3 class="mb-2 font-semibold" style="color: var(--color-text);">Follow Us</h3>
					<div class="flex gap-4">
						<a
							href="#"
							aria-label="Twitter"
							class="transition-colors duration-200"
							style="color: var(--color-text-secondary);"
							onmouseenter={(e) => {
								(e.currentTarget as HTMLElement).style.color = 'var(--color-text)';
							}}
							onmouseleave={(e) => {
								(e.currentTarget as HTMLElement).style.color = 'var(--color-text-secondary)';
							}}
						>
							<svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="currentColor">
								<path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z" />
							</svg>
						</a>
						<a
							href="#"
							aria-label="GitHub"
							class="transition-colors duration-200"
							style="color: var(--color-text-secondary);"
							onmouseenter={(e) => {
								(e.currentTarget as HTMLElement).style.color = 'var(--color-text)';
							}}
							onmouseleave={(e) => {
								(e.currentTarget as HTMLElement).style.color = 'var(--color-text-secondary)';
							}}
						>
							<svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="currentColor">
								<path d="M12 0C5.374 0 0 5.373 0 12c0 5.302 3.438 9.8 8.207 11.387.599.111.793-.261.793-.577v-2.234c-3.338.726-4.033-1.416-4.033-1.416-.546-1.387-1.333-1.756-1.333-1.756-1.089-.745.083-.729.083-.729 1.205.084 1.839 1.237 1.839 1.237 1.07 1.834 2.807 1.304 3.492.997.107-.775.418-1.305.762-1.604-2.665-.305-5.467-1.334-5.467-5.931 0-1.311.469-2.381 1.236-3.221-.124-.303-.535-1.524.117-3.176 0 0 1.008-.322 3.301 1.23A11.509 11.509 0 0112 5.803c1.02.005 2.047.138 3.006.404 2.291-1.552 3.297-1.23 3.297-1.23.653 1.653.242 2.874.118 3.176.77.84 1.235 1.911 1.235 3.221 0 4.609-2.807 5.624-5.479 5.921.43.372.823 1.102.823 2.222v3.293c0 .319.192.694.801.576C20.566 21.797 24 17.3 24 12c0-6.627-5.373-12-12-12z" />
							</svg>
						</a>
						<a
							href="#"
							aria-label="LinkedIn"
							class="transition-colors duration-200"
							style="color: var(--color-text-secondary);"
							onmouseenter={(e) => {
								(e.currentTarget as HTMLElement).style.color = 'var(--color-text)';
							}}
							onmouseleave={(e) => {
								(e.currentTarget as HTMLElement).style.color = 'var(--color-text-secondary)';
							}}
						>
							<svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="currentColor">
								<path d="M20.447 20.452h-3.554v-5.569c0-1.328-.027-3.037-1.852-3.037-1.853 0-2.136 1.445-2.136 2.939v5.667H9.351V9h3.414v1.561h.046c.477-.9 1.637-1.85 3.37-1.85 3.601 0 4.267 2.37 4.267 5.455v6.286zM5.337 7.433a2.062 2.062 0 01-2.063-2.065 2.064 2.064 0 112.063 2.065zm1.782 13.019H3.555V9h3.564v11.452zM22.225 0H1.771C.792 0 0 .774 0 1.729v20.542C0 23.227.792 24 1.771 24h20.451C23.2 24 24 23.227 24 22.271V1.729C24 .774 23.2 0 22.222 0h.003z" />
							</svg>
						</a>
						<a
							href="#"
							aria-label="Discord"
							class="transition-colors duration-200"
							style="color: var(--color-text-secondary);"
							onmouseenter={(e) => {
								(e.currentTarget as HTMLElement).style.color = 'var(--color-text)';
							}}
							onmouseleave={(e) => {
								(e.currentTarget as HTMLElement).style.color = 'var(--color-text-secondary)';
							}}
						>
							<svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="currentColor">
								<path d="M20.317 4.3698a19.7913 19.7913 0 00-4.8851-1.5152.0741.0741 0 00-.0785.0371c-.211.3753-.4447.8648-.6083 1.2495-1.8447-.2762-3.68-.2762-5.4868 0-.1636-.3933-.4058-.8742-.6177-1.2495a.077.077 0 00-.0785-.037 19.7363 19.7363 0 00-4.8852 1.515.0699.0699 0 00-.0321.0277C.5334 9.0458-.319 13.5799.0992 18.0578a.0824.0824 0 00.0312.0561c2.0528 1.5076 4.0413 2.4228 5.9929 3.0294a.0777.0777 0 00.0842-.0276c.4616-.6304.8731-1.2952 1.226-1.9942a.076.076 0 00-.0416-.1057c-.6528-.2476-1.2743-.5495-1.8722-.8923a.077.077 0 01-.0076-.1277c.1258-.0943.2517-.1923.3718-.2914a.0743.0743 0 01.0776-.0105c3.9278 1.7933 8.18 1.7933 12.0614 0a.0739.0739 0 01.0785.0095c.1202.099.246.1981.3728.2924a.077.077 0 01-.0066.1276 12.2986 12.2986 0 01-1.873.8914.0766.0766 0 00-.0407.1067c.3604.698.7719 1.3628 1.225 1.9932a.076.076 0 00.0842.0286c1.961-.6067 3.9495-1.5219 6.0023-3.0294a.077.077 0 00.0313-.0552c.5004-5.177-.8382-9.6739-3.5485-13.6604a.061.061 0 00-.0312-.0286zM8.02 15.3312c-1.1825 0-2.1569-1.0857-2.1569-2.419 0-1.3332.9555-2.4189 2.157-2.4189 1.2108 0 2.1757 1.0952 2.1568 2.419 0 1.3332-.9555 2.4189-2.1569 2.4189zm7.9748 0c-1.1825 0-2.1569-1.0857-2.1569-2.419 0-1.3332.9554-2.4189 2.1569-2.4189 1.2108 0 2.1757 1.0952 2.1568 2.419 0 1.3332-.946 2.4189-2.1568 2.4189z" />
							</svg>
						</a>
					</div>
				</div>
			</div>
		</ScrollAnimate>
	</div>
</section>
