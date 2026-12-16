import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import path from 'path';
export default defineConfig({
    plugins: [react()],
    base: './',
    resolve: {
        alias: {
            '@': path.resolve(__dirname, 'src'),
        },
    },
    server: {
        port: 5173,
    },
    build: {
        outDir: 'dist',
        // React and markdown change rarely: keep them in their own files so the
        // app code can be cached separately.
        rollupOptions: {
            output: {
                manualChunks: {
                    react: ['react', 'react-dom'],
                    markdown: ['react-markdown'],
                },
            },
        },
    },
});
