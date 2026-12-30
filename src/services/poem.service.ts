
export interface PoemLibrary {
    poems: Poem[];
    refreshedAt: number;
    fromCache: boolean;
}

export async function loadPoems(): Promise<PoemLibrary> {
    return await window.desktop.getPoems();
}

export function getDailyIndex(total: number): number {
    if (total === 0) return 0;

    const now = new Date();

    // Local calendar date, not UTC.
    const dateKey =
        now.getFullYear() * 10000 +
        (now.getMonth() + 1) * 100 +
        now.getDate();

    return dateKey % total;
}

export function getRandomIndex(
    total: number,
    current: number
): number {
    if (total <= 1) return current;

    let next = current;

    while (next === current) {
        next = Math.floor(Math.random() * total);
    }

    return next;
}