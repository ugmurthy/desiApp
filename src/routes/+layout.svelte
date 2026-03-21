<script lang="ts">
  import "../app.css";
  //import favicon from '$lib/assets/favicon.svg';
  import favicon from "$lib/assets/favicon.ico";
  import { Footer, Navbar, ToastContainer } from "$lib/components";
  import { page } from "$app/state";

  let { children } = $props();
</script>

<svelte:head>
  <link rel="icon" href={favicon} />
</svelte:head>

<Navbar />
<main class="pt-16">
  {#key page.url.pathname}
    <div class="page-transition">
      {@render children()}
    </div>
  {/key}
</main>
<Footer />
<ToastContainer />

<style>
  .page-transition {
    animation: pageEnter 300ms ease-out;
  }

  @keyframes pageEnter {
    from {
      opacity: 0;
      transform: translateY(8px);
    }
    to {
      opacity: 1;
      transform: translateY(0);
    }
  }
</style>
