import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// Two separate websites are built from this one project:
//   SITE=shop  -> customer website (index.html)  -> dist/shop
//   SITE=staff -> staff website   (staff.html)   -> dist/staff
// The customer build contains no staff code at all.
const site = process.env.SITE === 'staff' ? 'staff' : 'shop';

export default defineConfig({
  plugins: [react()],
  build: {
    outDir: `dist/${site}`,
    emptyOutDir: true,
    rollupOptions: { input: site === 'staff' ? 'staff.html' : 'index.html' },
  },
  // npm run dev: shop at http://localhost:5173/  and staff at http://localhost:5173/staff.html
  server: { port: 5173, proxy: { '/api': 'http://localhost:4000' } },
});
