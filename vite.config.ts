import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import fs from 'fs';
import path from 'path';
import zlib from 'zlib';
import {defineConfig} from 'vite';

export default defineConfig(() => {
  return {
    plugins: [
      react(),
      tailwindcss(),
      // Copies src/assets into dist/ so root-relative URLs like
      // "/src/assets/images/..." (e.g. generate_image output) still resolve
      // in production builds. Do not remove.
      {
        name: 'copy-unbundled-src-assets',
        apply: 'build',
        closeBundle(error?: Error): void {
          if (error) {
            return;
          }
          const distDir = path.resolve(import.meta.dirname, 'dist');
          const srcAssets = path.resolve(import.meta.dirname, 'src/assets');
          const distAssets = path.resolve(distDir, 'src/assets');
          if (fs.existsSync(distDir) && fs.existsSync(srcAssets)) {
            fs.cpSync(srcAssets, distAssets, {recursive: true, force: true});
          }
          // Skip unreferenced development attachments from production dist output
          const distDevAttachments = path.resolve(distDir, 'assets/aistudio');
          if (fs.existsSync(distDevAttachments)) {
            fs.rmSync(distDevAttachments, {recursive: true, force: true});
          }
          // Skip bloated local ort-wasm binaries (~29 MB); onnxEngine loads WASM on-demand from jsDelivr CDN
          const distAssetsDir = path.resolve(distDir, 'assets');
          if (fs.existsSync(distAssetsDir)) {
            for (const entry of fs.readdirSync(distAssetsDir)) {
              if (/^ort-wasm.*\.wasm$/i.test(entry)) {
                fs.rmSync(path.join(distAssetsDir, entry), {force: true});
              }
            }
          }
          // Pre-compress static assets (.js, .css, .html, .svg, .json) to .br and .gz
          // so production hosting serves compressed assets at zero runtime CPU cost.
          const precompressDir = (dir: string) => {
            if (!fs.existsSync(dir)) return;
            for (const entry of fs.readdirSync(dir, {withFileTypes: true})) {
              const full = path.join(dir, entry.name);
              if (entry.isDirectory()) {
                precompressDir(full);
                continue;
              }
              if (!/\.(js|mjs|css|html|svg|json|txt|xml)$/i.test(entry.name)) continue;
              const stat = fs.statSync(full);
              if (stat.size < 1024) continue;
              const raw = fs.readFileSync(full);
              const brBuf = zlib.brotliCompressSync(raw, {
                params: {[zlib.constants.BROTLI_PARAM_QUALITY]: 9},
              });
              if (brBuf.length < raw.length) {
                fs.writeFileSync(`${full}.br`, brBuf);
              }
              const gzBuf = zlib.gzipSync(raw, {level: 9});
              if (gzBuf.length < raw.length) {
                fs.writeFileSync(`${full}.gz`, gzBuf);
              }
            }
          };
          precompressDir(distDir);
        },
      },
    ],
    // Pre-bundle pre-installed React hook libraries at boot so lazy discovery
    // with HMR disabled cannot split React across mismatched .vite/deps hashes.
    optimizeDeps: {
      include: [
        'react',
        'react-dom',
        'react-dom/client',
        'react/jsx-runtime',
        'react/jsx-dev-runtime',
        'react-router-dom',
        'lucide-react',
        'motion/react',
        'leaflet',
        'qrcode',
        'jspdf',
        'jspdf-autotable',
      ],
    },
    build: {
      target: 'es2020',
      cssCodeSplit: true,
      chunkSizeWarningLimit: 700,
      modulePreload: {
        resolveDependencies(_filename, deps) {
          return deps.filter(
            (dep) => !dep.includes('vendor-export') && !dep.includes('vendor-maps')
          );
        },
      },
      rollupOptions: {
        output: {
          manualChunks(id) {
            if (!id.includes('node_modules')) return undefined;
            if (
              id.includes('preact') ||
              id.includes('react-dom') ||
              id.includes('react-router') ||
              id.includes('/react/')
            ) {
              return 'vendor-react';
            }
            if (id.includes('/leaflet/')) {
              return 'vendor-maps';
            }
            if (id.includes('motion') || id.includes('framer-motion')) {
              return 'vendor-motion';
            }
            if (
              id.includes('jspdf') ||
              id.includes('html2canvas') ||
              id.includes('dompurify') ||
              id.includes('qrcode')
            ) {
              return 'vendor-export';
            }
            if (id.includes('lucide-react')) {
              return 'vendor-icons';
            }
            return undefined;
          },
        },
      },
    },
    resolve: {
      dedupe: ['preact', 'react', 'react-dom'],
      alias: {
        '@': path.resolve(import.meta.dirname, '.'),
        react: 'preact/compat',
        'react-dom/test-utils': 'preact/test-utils',
        'react-dom/client': 'preact/compat/client',
        'react-dom': 'preact/compat',
        'react/jsx-runtime': 'preact/jsx-runtime',
        'react/jsx-dev-runtime': 'preact/jsx-dev-runtime',
      },
    },
    server: {
      // HMR is disabled in AI Studio via DISABLE_HMR env var.
      // Do not modify—file watching is disabled to prevent flickering during agent edits.
      hmr: process.env.DISABLE_HMR !== 'true',
      // Disable file watching when DISABLE_HMR is true to save CPU during agent edits.
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
    },
  };
});
