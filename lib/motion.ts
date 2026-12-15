// Shared timings: entrances ease out; exits are 20% shorter and ease in.
import { cubicIn, cubicOut } from 'svelte/easing';

export const enterMs = 220;
export const exitMs = Math.round(enterMs * 0.8);

// Grows out of the element that triggered it (transform-origin set in CSS), revealed through a mask.
export const revealIn = (_node: Element) => ({
	duration: enterMs,
	easing: cubicOut,
	css: (t: number) => `opacity: ${t}; transform: scale(${0.97 + 0.03 * t}); clip-path: inset(0 ${(1 - t) * 100}% 0 0);`
});

// Shrinks back towards its trigger the same way it came.
export const revealOut = (_node: Element) => ({
	duration: exitMs,
	easing: cubicIn,
	css: (t: number) => `opacity: ${t}; transform: scale(${0.97 + 0.03 * t}); clip-path: inset(0 ${(1 - t) * 100}% 0 0);`
});

// Plays a short CSS animation class once, then removes it so it can play again.
export const playOnce = (element: HTMLElement | undefined, className: string) => {
	if (!element) {
		return;
	}
	element.classList.remove(className);
	void element.offsetWidth;
	element.classList.add(className);
	element.addEventListener('animationend', () => element.classList.remove(className), { once: true });
};
