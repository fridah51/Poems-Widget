
export {};

declare global {
    interface Poem {
        title: string;
        author: string;
        text: string;
        url: string;
    }

    interface Window {
        desktop: {
            platform: string;

            getPoems: () => Promise<{
                poems: Poem[];
                refreshedAt: number;
                fromCache: boolean;
            }>;
        };
    }
}