<script lang="ts">
	import Accordion from '$lib/components/Accordion.svelte';
</script>

{#snippet autonomyContent()}
	<p>We build agents that truly operate independently. Set a task and trust the system to deliver.</p>
{/snippet}

{#snippet transparencyContent()}
	<p>Every decision the agent makes is logged and auditable. You always know what happened and why.</p>
{/snippet}

{#snippet simplicityContent()}
	<p>Complex technology should feel simple to use. One prompt is all it takes to deploy powerful automation.</p>
{/snippet}

{#snippet reliabilityContent()}
	<p>Our agents are built for consistency. Scheduled tasks run on time, every time, with built-in error handling.</p>
{/snippet}

<!-- Hero -->
<section class="py-16 px-4 sm:px-6 sm:py-20">
        <div class="max-w-3xl mx-auto text-center">
                <h1 class="text-3xl sm:text-4xl md:text-5xl font-bold" style="color: var(--color-text);">About DESI</h1>
                <p class="mt-4 text-base sm:text-lg" style="color: var(--color-text-secondary);">
                        Building the future of autonomous work.
                </p>
        </div>
</section>

<!-- Mission Statement -->
<section class="py-16 px-4 sm:px-6" style="background-color: var(--color-bg-secondary);">
        <div class="max-w-3xl mx-auto">
                <h2 class="text-2xl font-bold mb-6" style="color: var(--color-text);">Our Mission</h2>
                <p class="text-lg leading-relaxed" style="color: var(--color-text-secondary);">
			We believe that repetitive, time-consuming tasks should not define your workday.
			DESI was built to give teams the power of autonomous AI agents — intelligent systems
			that plan, execute, and deliver results without constant supervision. Our mission is
			to free professionals to focus on creative, high-impact work while AI handles the rest.
		</p>
	</div>
</section>

<!-- Company Story -->
<section class="py-16 px-4 sm:px-6">
        <div class="max-w-3xl mx-auto">
                <h2 class="text-2xl font-bold mb-6" style="color: var(--color-text);">Our Story</h2>
                <p class="mb-4" style="color: var(--color-text-secondary);">
			DESI started with a simple frustration: too many hours wasted on tasks that
			could be automated. Founded by a team of engineers and AI researchers, we set
			out to build an agent platform that truly understands intent and delivers results.
		</p>
		<p style="color: var(--color-text-secondary);">
			Today, DESI powers autonomous workflows for teams across industries — from market
			research and data extraction to content operations and competitive analysis.
			We're just getting started.
		</p>
	</div>
</section>

<!-- Values using Accordion -->
<section class="py-16 px-4 sm:px-6" style="background-color: var(--color-bg-secondary);">
        <div class="max-w-3xl mx-auto">
                <h2 class="text-2xl font-bold mb-8" style="color: var(--color-text);">Our Principles</h2>
		<Accordion
			items={[
				{ id: 'autonomy', title: 'Autonomy First', content: autonomyContent },
				{ id: 'transparency', title: 'Radical Transparency', content: transparencyContent },
				{ id: 'simplicity', title: 'Simplicity by Design', content: simplicityContent },
				{ id: 'reliability', title: 'Reliability at Scale', content: reliabilityContent }
			]}
			exclusive={true}
		/>
	</div>
</section>
