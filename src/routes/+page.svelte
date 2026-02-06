<script lang="ts">
	import Button from '$lib/components/Button.svelte';
	import Card from '$lib/components/Card.svelte';
	import ScrollAnimate from '$lib/components/ScrollAnimate.svelte';
</script>

<!-- Hero Section -->
<section class="flex min-h-[calc(100vh-4rem)] flex-col items-center justify-center px-6 text-center">
	<ScrollAnimate variant="fade-in">
		<h1 class="mx-auto max-w-4xl text-5xl font-extrabold leading-tight tracking-tight md:text-7xl" style="color: var(--color-text);">
			Your Tasks, Fully Autonomous.
		</h1>
		<p class="mx-auto mt-6 max-w-2xl text-lg md:text-xl" style="color: var(--color-text-secondary);">
			From complex research to recurring reports, our AI Agents plan, execute, and deliver while you focus on the big picture.
		</p>
		<div class="mt-10 flex flex-col items-center justify-center gap-4 sm:flex-row">
			<Button href="#get-started" size="lg">Get Started for Free</Button>
			<Button href="#demo" size="lg" variant="secondary">Book a Demo</Button>
		</div>
	</ScrollAnimate>
</section>

<!-- Features Section -->
<section class="px-6 py-24">
	<div class="mx-auto max-w-7xl">
		<ScrollAnimate variant="slide-up">
			<h2 class="text-center text-3xl font-bold md:text-5xl" style="color: var(--color-text);">
				One Prompt. Infinite Actions.
			</h2>
			<p class="mx-auto mt-4 max-w-2xl text-center text-lg" style="color: var(--color-text-secondary);">
				Stop managing micro-tasks. Describe what is needed in plain language. The agent handles the rest automatically.
			</p>
		</ScrollAnimate>

		<div class="mt-16 grid grid-cols-1 gap-8 md:grid-cols-2 lg:grid-cols-4">
			<ScrollAnimate variant="slide-up" delay={0}>
				<Card>
					{#snippet header()}
						<div class="flex items-center gap-3">
							<div class="flex h-10 w-10 items-center justify-center rounded-lg" style="background-color: var(--color-primary); color: #fff;">
								<svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M13 2L3 14h9l-1 8 10-12h-9l1-8z"/></svg>
							</div>
							<h3 class="text-lg font-semibold" style="color: var(--color-text);">Complex Multi-Step Logic</h3>
						</div>
					{/snippet}
					<p style="color: var(--color-text-secondary);">
						The agent automatically breaks down requests into a high-level plan. It handles search, extraction, and analysis across multiple stages.
					</p>
				</Card>
			</ScrollAnimate>

			<ScrollAnimate variant="slide-up" delay={100}>
				<Card>
					{#snippet header()}
						<div class="flex items-center gap-3">
							<div class="flex h-10 w-10 items-center justify-center rounded-lg" style="background-color: var(--color-primary); color: #fff;">
								<svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><line x1="2" y1="12" x2="22" y2="12"/><path d="M12 2a15.3 15.3 0 014 10 15.3 15.3 0 01-4 10 15.3 15.3 0 01-4-10A15.3 15.3 0 0112 2z"/></svg>
							</div>
							<h3 class="text-lg font-semibold" style="color: var(--color-text);">Live Web Intelligence</h3>
						</div>
					{/snippet}
					<p style="color: var(--color-text-secondary);">
						Provide a URL. The agent will extract, summarize, and synthesize information into actionable insights.
					</p>
				</Card>
			</ScrollAnimate>

			<ScrollAnimate variant="slide-up" delay={200}>
				<Card>
					{#snippet header()}
						<div class="flex items-center gap-3">
							<div class="flex h-10 w-10 items-center justify-center rounded-lg" style="background-color: var(--color-primary); color: #fff;">
								<svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M14 2H6a2 2 0 00-2 2v16a2 2 0 002 2h12a2 2 0 002-2V8z"/><polyline points="14 2 14 8 20 8"/><line x1="16" y1="13" x2="8" y2="13"/><line x1="16" y1="17" x2="8" y2="17"/><polyline points="10 9 9 9 8 9"/></svg>
							</div>
							<h3 class="text-lg font-semibold" style="color: var(--color-text);">File & Email Integration</h3>
						</div>
					{/snippet}
					<p style="color: var(--color-text-secondary);">
						The agent reads and writes data. Work products are delivered as Markdown files via email.
					</p>
				</Card>
			</ScrollAnimate>

			<ScrollAnimate variant="slide-up" delay={300}>
				<Card>
					{#snippet header()}
						<div class="flex items-center gap-3">
							<div class="flex h-10 w-10 items-center justify-center rounded-lg" style="background-color: var(--color-primary); color: #fff;">
								<svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M9.5 2a3.5 3.5 0 100 7h5a3.5 3.5 0 100-7h-5z"/><path d="M6 9.5a3.5 3.5 0 107 0v5a3.5 3.5 0 11-7 0v-5z"/><path d="M14.5 22a3.5 3.5 0 100-7h-5a3.5 3.5 0 100 7h5z"/><path d="M18 14.5a3.5 3.5 0 10-7 0v5a3.5 3.5 0 107 0v-5z"/></svg>
							</div>
							<h3 class="text-lg font-semibold" style="color: var(--color-text);">Flexible &ldquo;Brain&rdquo; Choice</h3>
						</div>
					{/snippet}
					<p style="color: var(--color-text-secondary);">
						Use modern LLMs, including GPT-4, Claude, or Gemini, to power the agent&apos;s reasoning.
					</p>
				</Card>
			</ScrollAnimate>
		</div>
	</div>
</section>

<!-- How It Works Section -->
<section class="px-6 py-24" style="background-color: var(--color-bg-secondary);">
	<div class="mx-auto max-w-5xl">
		<ScrollAnimate variant="fade-in">
			<h2 class="text-center text-3xl font-bold md:text-5xl" style="color: var(--color-text);">
				How It Works
			</h2>
			<p class="mx-auto mt-4 max-w-xl text-center text-lg" style="color: var(--color-text-secondary);">
				Three steps to autonomous task execution.
			</p>
		</ScrollAnimate>

		<div class="mt-16 grid grid-cols-1 gap-12 md:grid-cols-3">
			<ScrollAnimate variant="slide-up" delay={0}>
				<div class="flex flex-col items-center text-center">
					<div class="flex h-16 w-16 items-center justify-center rounded-full text-2xl font-bold" style="background-color: var(--color-primary); color: #fff;">
						1
					</div>
					<h3 class="mt-6 text-xl font-semibold" style="color: var(--color-text);">Describe Your Task</h3>
					<p class="mt-3" style="color: var(--color-text-secondary);">
						Write what you need in plain language. No code, no complex configuration — just describe the outcome.
					</p>
				</div>
			</ScrollAnimate>

			<ScrollAnimate variant="slide-up" delay={150}>
				<div class="flex flex-col items-center text-center">
					<div class="flex h-16 w-16 items-center justify-center rounded-full text-2xl font-bold" style="background-color: var(--color-primary); color: #fff;">
						2
					</div>
					<h3 class="mt-6 text-xl font-semibold" style="color: var(--color-text);">Agent Plans & Executes</h3>
					<p class="mt-3" style="color: var(--color-text-secondary);">
						The agent breaks your request into steps, searches the web, extracts data, and performs multi-stage analysis.
					</p>
				</div>
			</ScrollAnimate>

			<ScrollAnimate variant="slide-up" delay={300}>
				<div class="flex flex-col items-center text-center">
					<div class="flex h-16 w-16 items-center justify-center rounded-full text-2xl font-bold" style="background-color: var(--color-primary); color: #fff;">
						3
					</div>
					<h3 class="mt-6 text-xl font-semibold" style="color: var(--color-text);">Get Results Delivered</h3>
					<p class="mt-3" style="color: var(--color-text-secondary);">
						Receive polished deliverables via email or as downloadable files. Schedule recurring runs with cron patterns.
					</p>
				</div>
			</ScrollAnimate>
		</div>
	</div>
</section>

<!-- Use Cases Section -->
<section class="px-6 py-24">
	<div class="mx-auto max-w-7xl">
		<ScrollAnimate variant="fade-in">
			<h2 class="text-center text-3xl font-bold md:text-5xl" style="color: var(--color-text);">
				Set It and Forget It
			</h2>
			<p class="mx-auto mt-4 max-w-xl text-center text-lg" style="color: var(--color-text-secondary);">
				From market research to content ops, agents run on your schedule.
			</p>
		</ScrollAnimate>

		<div class="mt-16 grid grid-cols-1 gap-8 md:grid-cols-3">
			<ScrollAnimate variant="scale-in" delay={0}>
				<Card>
					{#snippet header()}
						<h3 class="text-lg font-semibold" style="color: var(--color-text);">Market Intelligence</h3>
					{/snippet}
					<p style="color: var(--color-text-secondary);">
						Monitor competitors, track industry trends, and receive automated briefings — all on a schedule you define.
					</p>
					{#snippet footer()}
						<div class="flex gap-3">
							<span class="rounded-full px-3 py-1 text-xs font-medium" style="background-color: var(--color-bg-secondary); color: var(--color-text-secondary); border: 1px solid var(--color-border);">Schedule with Cron</span>
							<span class="rounded-full px-3 py-1 text-xs font-medium" style="background-color: var(--color-bg-secondary); color: var(--color-text-secondary); border: 1px solid var(--color-border);">Real-Time</span>
						</div>
					{/snippet}
				</Card>
			</ScrollAnimate>

			<ScrollAnimate variant="scale-in" delay={100}>
				<Card>
					{#snippet header()}
						<h3 class="text-lg font-semibold" style="color: var(--color-text);">Data Extraction</h3>
					{/snippet}
					<p style="color: var(--color-text-secondary);">
						Pull structured data from any website or document. Get clean, analysis-ready outputs delivered to your inbox.
					</p>
					{#snippet footer()}
						<div class="flex gap-3">
							<span class="rounded-full px-3 py-1 text-xs font-medium" style="background-color: var(--color-bg-secondary); color: var(--color-text-secondary); border: 1px solid var(--color-border);">Monitoring</span>
							<span class="rounded-full px-3 py-1 text-xs font-medium" style="background-color: var(--color-bg-secondary); color: var(--color-text-secondary); border: 1px solid var(--color-border);">Audit-Ready</span>
						</div>
					{/snippet}
				</Card>
			</ScrollAnimate>

			<ScrollAnimate variant="scale-in" delay={200}>
				<Card>
					{#snippet header()}
						<h3 class="text-lg font-semibold" style="color: var(--color-text);">Content Operations</h3>
					{/snippet}
					<p style="color: var(--color-text-secondary);">
						Generate reports, summaries, and newsletters from multiple sources. The agent writes, formats, and delivers.
					</p>
					{#snippet footer()}
						<div class="flex gap-3">
							<span class="rounded-full px-3 py-1 text-xs font-medium" style="background-color: var(--color-bg-secondary); color: var(--color-text-secondary); border: 1px solid var(--color-border);">Automated</span>
							<span class="rounded-full px-3 py-1 text-xs font-medium" style="background-color: var(--color-bg-secondary); color: var(--color-text-secondary); border: 1px solid var(--color-border);">Recurring</span>
						</div>
					{/snippet}
				</Card>
			</ScrollAnimate>
		</div>
	</div>
</section>

<!-- Testimonials Section -->
<section class="px-6 py-24" style="background-color: var(--color-bg-secondary);">
	<div class="mx-auto max-w-7xl">
		<ScrollAnimate variant="fade-in">
			<h2 class="text-center text-3xl font-bold md:text-5xl" style="color: var(--color-text);">
				Trusted by Teams Worldwide
			</h2>
		</ScrollAnimate>

		<div class="mt-16 grid grid-cols-1 gap-8 md:grid-cols-3">
			<ScrollAnimate variant="slide-up" delay={0}>
				<Card>
					<div class="space-y-4">
						<p class="text-lg italic" style="color: var(--color-text-secondary);">
							&ldquo;We replaced three manual research workflows with a single agent. What took our team a full day now runs overnight automatically.&rdquo;
						</p>
						<div class="flex items-center gap-3">
							<div class="flex h-10 w-10 items-center justify-center rounded-full text-sm font-bold" style="background-color: var(--color-primary); color: #fff;">
								SK
							</div>
							<div>
								<p class="text-sm font-semibold" style="color: var(--color-text);">Sarah Kim</p>
								<p class="text-xs" style="color: var(--color-text-secondary);">Head of Strategy, Nexus Analytics</p>
							</div>
						</div>
					</div>
				</Card>
			</ScrollAnimate>

			<ScrollAnimate variant="slide-up" delay={100}>
				<Card>
					<div class="space-y-4">
						<p class="text-lg italic" style="color: var(--color-text-secondary);">
							&ldquo;The cron scheduling changed everything. Our competitive intel reports land in our inbox every Monday at 8 AM — zero intervention.&rdquo;
						</p>
						<div class="flex items-center gap-3">
							<div class="flex h-10 w-10 items-center justify-center rounded-full text-sm font-bold" style="background-color: var(--color-primary); color: #fff;">
								MR
							</div>
							<div>
								<p class="text-sm font-semibold" style="color: var(--color-text);">Marcus Rivera</p>
								<p class="text-xs" style="color: var(--color-text-secondary);">VP Operations, Orbit Commerce</p>
							</div>
						</div>
					</div>
				</Card>
			</ScrollAnimate>

			<ScrollAnimate variant="slide-up" delay={200}>
				<Card>
					<div class="space-y-4">
						<p class="text-lg italic" style="color: var(--color-text-secondary);">
							&ldquo;Being able to choose between GPT-4 and Claude for different tasks gives us the flexibility no other platform offers.&rdquo;
						</p>
						<div class="flex items-center gap-3">
							<div class="flex h-10 w-10 items-center justify-center rounded-full text-sm font-bold" style="background-color: var(--color-primary); color: #fff;">
								AP
							</div>
							<div>
								<p class="text-sm font-semibold" style="color: var(--color-text);">Anika Patel</p>
								<p class="text-xs" style="color: var(--color-text-secondary);">CTO, DataBridge Solutions</p>
							</div>
						</div>
					</div>
				</Card>
			</ScrollAnimate>
		</div>
	</div>
</section>

<!-- Final CTA Section -->
<section class="px-6 py-24" style="background-color: var(--color-bg-secondary);">
	<div class="mx-auto max-w-3xl text-center">
		<ScrollAnimate variant="scale-in">
			<h2 class="text-3xl font-bold md:text-5xl" style="color: var(--color-text);">
				Ready to put your work on autopilot?
			</h2>
			<p class="mt-4 text-lg" style="color: var(--color-text-secondary);">
				Deploy your first autonomous agent in minutes. No credit card required.
			</p>
			<div class="mt-10">
				<Button href="#deploy" size="lg">Deploy Your First Agent</Button>
			</div>
		</ScrollAnimate>
	</div>
</section>
