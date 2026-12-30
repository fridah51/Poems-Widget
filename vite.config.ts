import { defineConfig } from 'vite';

export default defineConfig({
    base: './',

    server: {
        host: '127.0.0.1',
        port: 5173,
        strictPort: true,

        hmr: {
            host: '127.0.0.1',
            protocol: 'ws',
            clientPort: 5173
        }
    },

    build: {
        outDir: 'dist'
    }
});
