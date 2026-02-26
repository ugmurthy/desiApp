<script lang="ts">
	import { SpeechToText, SpeechMicButton, DeepgramSpeechToText, DeepgramMicButton, ScrollAnimate } from '$lib/components';

	let lastTranscript = $state('');
	let demoInput = $state('');
	let dgLastTranscript = $state('');
	let dgDemoInput = $state('');
</script>

<section class="px-4 py-16 sm:px-6 sm:py-20">
	<div class="mx-auto max-w-2xl text-center">
		<ScrollAnimate variant="fade-in">
			<h1 class="text-3xl font-bold sm:text-4xl md:text-5xl" style="color: var(--color-text);">
				Speech to Text
			</h1>
			<p class="mt-4 text-base sm:text-lg" style="color: var(--color-text-secondary);">
				Transcribe your voice using the Web Speech API or Deepgram Nova-3. Select a language and start speaking.
			</p>
		</ScrollAnimate>
	</div>
</section>

<!-- Deepgram Section -->
<section class="px-4 pb-12 sm:px-6">
	<ScrollAnimate variant="slide-up">
		<DeepgramSpeechToText onTranscript={(text) => (dgLastTranscript = text)} />
	</ScrollAnimate>
</section>

<section class="px-4 pb-16 sm:px-6 sm:pb-20">
	<div class="mx-auto max-w-2xl">
		<ScrollAnimate variant="slide-up" delay={200}>
			<div
				class="rounded-lg p-6 sm:p-8"
				style="background-color: var(--color-bg-secondary); border: 1px solid var(--color-border);"
			>
				<h3 class="mb-2 text-lg font-semibold" style="color: var(--color-text);">
					🎙️ Deepgram Mic Button Integration Demo
				</h3>
				<p class="mb-4 text-sm" style="color: var(--color-text-secondary);">
					The <code class="rounded px-1 py-0.5 text-xs" style="background-color: var(--color-bg); color: var(--color-primary);">DeepgramMicButton</code> can be placed next to any text input. Click the mic icon to dictate via Deepgram.
				</p>
				<div class="flex items-start gap-2">
					<textarea
						bind:value={dgDemoInput}
						placeholder="Type here or use the mic button to dictate via Deepgram..."
						rows="3"
						class="w-full resize-none rounded-lg border px-3 py-2 text-sm"
						style="background-color: var(--color-bg); border-color: var(--color-border); color: var(--color-text);"
					></textarea>
					<DeepgramMicButton onTranscript={(text) => (dgDemoInput += text + ' ')} />
				</div>
			</div>
		</ScrollAnimate>
	</div>
</section>

<!-- Divider -->
<section class="px-4 sm:px-6">
	<div class="mx-auto max-w-2xl">
		<div class="flex items-center gap-4">
			<div class="h-px flex-1" style="background-color: var(--color-border);"></div>
			<span class="text-sm font-medium" style="color: var(--color-text-secondary);">Web Speech API (Browser)</span>
			<div class="h-px flex-1" style="background-color: var(--color-border);"></div>
		</div>
	</div>
</section>

<!-- Web Speech API Section -->
<section class="px-4 py-12 sm:px-6">
	<ScrollAnimate variant="slide-up">
		<SpeechToText onTranscript={(text) => (lastTranscript = text)} />
	</ScrollAnimate>
</section>

<section class="px-4 pb-16 sm:px-6 sm:pb-20">
	<div class="mx-auto max-w-2xl">
		<ScrollAnimate variant="slide-up" delay={200}>
			<div
				class="rounded-lg p-6 sm:p-8"
				style="background-color: var(--color-bg-secondary); border: 1px solid var(--color-border);"
			>
				<h3 class="mb-2 text-lg font-semibold" style="color: var(--color-text);">
					🎙️ Mic Button Integration Demo (Web Speech API)
				</h3>
				<p class="mb-4 text-sm" style="color: var(--color-text-secondary);">
					The <code class="rounded px-1 py-0.5 text-xs" style="background-color: var(--color-bg); color: var(--color-primary);">SpeechMicButton</code> can be placed next to any text input. Click the mic icon to dictate.
				</p>
				<div class="flex items-start gap-2">
					<textarea
						bind:value={demoInput}
						placeholder="Type here or use the mic button to dictate..."
						rows="3"
						class="w-full resize-none rounded-lg border px-3 py-2 text-sm"
						style="background-color: var(--color-bg); border-color: var(--color-border); color: var(--color-text);"
					></textarea>
					<SpeechMicButton onTranscript={(text) => (demoInput += text + ' ')} />
				</div>
			</div>
		</ScrollAnimate>
	</div>
</section>
