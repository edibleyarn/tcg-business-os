// Dates are kept as 'YYYY-MM-DD' strings and treated as calendar days, so time zones never move them.

export const addDays = (day: string, days: number): string => {
	const date = new Date(`${day}T00:00:00Z`);
	date.setUTCDate(date.getUTCDate() + days);
	return date.toISOString().slice(0, 10);
};

// Today in the browser's own time zone, which is the partners' calendar day.
export const today = (): string => {
	const now = new Date();
	const local = new Date(now.getTime() - now.getTimezoneOffset() * 60_000);
	return local.toISOString().slice(0, 10);
};

const dayFormat = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });
const weekdayFormat = new Intl.DateTimeFormat('en-GB', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' });

export const showDay = (day: string): string => dayFormat.format(new Date(`${day}T00:00:00Z`));
export const showDayWithWeekday = (day: string): string => weekdayFormat.format(new Date(`${day}T00:00:00Z`));
