// A handful of tiny cards thrown up out of an element, each falling back along its own arc.
const colours = ['#F7C8D3', '#B46A72', '#A8B58A', '#A9B7C6'];

export const cardBurst = (from: HTMLElement | undefined) => {
	if (!from || matchMedia('(prefers-reduced-motion: reduce)').matches) {
		return;
	}
	const box = from.getBoundingClientRect();
	const originX = box.left + box.width / 2;
	const originY = box.top + box.height / 2;
	const count = 12;

	for (let index = 0; index < count; index += 1) {
		const card = document.createElement('span');
		card.setAttribute('aria-hidden', 'true');
		Object.assign(card.style, {
			position: 'fixed',
			left: `${originX - 5}px`,
			top: `${originY - 7}px`,
			width: '10px',
			height: '14px',
			borderRadius: '2px',
			background: colours[index % colours.length],
			boxShadow: '0 2px 4px rgb(45 58 71 / 0.25)',
			pointerEvents: 'none',
			zIndex: '50'
		});
		document.body.appendChild(card);

		// Spread evenly across an upward fan, with a little variety in strength.
		const angle = -Math.PI / 2 + ((index / (count - 1)) - 0.5) * 2.2;
		const speed = 110 + (index % 3) * 28;
		const across = Math.cos(angle) * speed;
		const up = Math.sin(angle) * speed;
		const spin = (index % 2 ? 1 : -1) * (180 + index * 24);
		const steps = 8;
		const frames: Keyframe[] = [];
		for (let step = 0; step <= steps; step += 1) {
			const t = step / steps;
			// Straight sideways drift plus gravity: a parabola, so each card travels an arc.
			const x = across * t;
			const y = up * t + 240 * t * t;
			frames.push({
				transform: `translate(${x}px, ${y}px) rotate(${spin * t}deg) scale(${t < 0.15 ? 0.97 + t * 0.2 : 1})`,
				opacity: t < 0.7 ? 1 : 1 - (t - 0.7) / 0.3
			});
		}
		card.animate(frames, { duration: 760 + (index % 4) * 50, easing: 'cubic-bezier(0.22, 1, 0.36, 1)' }).finished.then(() =>
			card.remove()
		);
	}
};
