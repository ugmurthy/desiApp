<script lang="ts">
	import Card from '$lib/components/Card.svelte';
	import Skeleton from '$lib/components/Skeleton.svelte';
	import ScrollAnimate from '$lib/components/ScrollAnimate.svelte';

	let { data } = $props();

	function formatDate(iso: string): string {
		return new Date(iso).toLocaleDateString('en-US', {
			year: 'numeric',
			month: 'long',
			day: 'numeric'
		});
	}

	let loaded = $state(false);

	$effect(() => {
		loaded = true;
	});
</script>

<section class="px-4 py-16 sm:px-6 sm:py-24">
        <div class="mx-auto max-w-7xl">
                <ScrollAnimate variant="fade-in">
                        <h1 class="text-center text-3xl font-extrabold tracking-tight sm:text-4xl md:text-6xl" style="color: var(--color-text);">
                                Blog
                        </h1>
                        <p class="mx-auto mt-4 max-w-2xl text-center text-base sm:text-lg" style="color: var(--color-text-secondary);">
                                Insights, tutorials, and updates from the team.
                        </p>
                </ScrollAnimate>

		{#if !loaded}
			<div class="mt-16 grid grid-cols-1 gap-8 md:grid-cols-2 lg:grid-cols-3">
				{#each Array(3) as _}
					<div class="overflow-hidden rounded-lg border" style="border-color: var(--color-border); background-color: var(--color-bg);">
						<Skeleton variant="image" height="12rem" />
						<div class="space-y-3 px-6 py-4">
							<Skeleton variant="text" width="40%" />
							<Skeleton variant="text" width="80%" height="1.5rem" />
							<Skeleton variant="text" lines={2} />
						</div>
						<div class="px-6 py-4">
							<Skeleton variant="text" width="30%" />
						</div>
					</div>
				{/each}
			</div>
		{:else}
			<div class="mt-16 grid grid-cols-1 gap-8 md:grid-cols-2 lg:grid-cols-3">
				{#each data.posts as post, i}
					<ScrollAnimate variant="slide-up" delay={i * 100}>
						<a href="/blog/{post.slug}" class="block no-underline">
							<Card>
								{#snippet image()}
									<div
										class="flex h-full w-full items-center justify-center"
										style="background: linear-gradient(135deg, var(--color-primary), var(--color-bg-secondary));"
									>
										<svg xmlns="http://www.w3.org/2000/svg" width="48" height="48" viewBox="0 0 24 24" fill="none" stroke="white" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" style="opacity: 0.6;">
											<path d="M14 2H6a2 2 0 00-2 2v16a2 2 0 002 2h12a2 2 0 002-2V8z" />
											<polyline points="14 2 14 8 20 8" />
											<line x1="16" y1="13" x2="8" y2="13" />
											<line x1="16" y1="17" x2="8" y2="17" />
											<polyline points="10 9 9 9 8 9" />
										</svg>
									</div>
								{/snippet}
								{#snippet header()}
									<div class="flex items-center justify-between">
										<span class="text-sm" style="color: var(--color-text-secondary);">{formatDate(post.date)}</span>
										<span class="text-sm" style="color: var(--color-text-secondary);">{post.readTime} min read</span>
									</div>
								{/snippet}
								<h2 class="text-xl font-semibold" style="color: var(--color-text);">{post.title}</h2>
								<p class="mt-2 text-sm leading-relaxed" style="color: var(--color-text-secondary);">{post.excerpt}</p>
								{#snippet footer()}
									<div class="flex items-center gap-2">
										<div class="flex h-7 w-7 items-center justify-center rounded-full text-xs font-bold" style="background-color: var(--color-primary); color: #fff;">
											{post.author.split(' ').map((n) => n[0]).join('')}
										</div>
										<span class="text-sm" style="color: var(--color-text-secondary);">{post.author}</span>
									</div>
								{/snippet}
							</Card>
						</a>
					</ScrollAnimate>
				{/each}
			</div>
		{/if}
	</div>
</section>
