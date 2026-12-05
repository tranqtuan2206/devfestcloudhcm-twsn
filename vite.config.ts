import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

// Cấu hình Vite tích hợp React và Tailwind CSS v4
// Dùng base tương đối để tài nguyên tải đúng trên mọi subpath /<repo>/ của GitHub Pages
export default defineConfig({
  base: './',
  plugins: [react(), tailwindcss()],
});
