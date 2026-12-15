<script lang="ts">
	import { resolve } from '$app/paths';
	import { page } from '$app/state';
</script>

<h1>Something went wrong</h1>
<p class="message bad" role="alert">{page.error?.message}</p>
<p><a href={resolve('/')}>Back to the overview</a></p>
