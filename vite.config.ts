import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import fs from 'fs';
import path from 'path';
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
          const distDir = path.resolve(__dirname, 'dist');
          const srcAssets = path.resolve(__dirname, 'src/assets');
          const distAssets = path.resolve(distDir, 'src/assets');
          if (fs.existsSync(distDir) && fs.existsSync(srcAssets)) {
            fs.cpSync(srcAssets, distAssets, {
              recursive: true,
              force: true,
              filter: (srcPath) =>
                !srcPath.endsWith('.ts') && !srcPath.endsWith('.tsx'),
            });
          }
          // Copy optional Three.js Draco and Basis/KTX2 decoders for production builds
          const dracoSrc = path.resolve(
            __dirname,
            'node_modules/three/examples/jsm/libs/draco/gltf'
          );
          const basisSrc = path.resolve(
            __dirname,
            'node_modules/three/examples/jsm/libs/basis'
          );
          if (fs.existsSync(distDir) && fs.existsSync(dracoSrc)) {
            fs.cpSync(dracoSrc, path.resolve(distDir, 'decoders/draco'), {
              recursive: true,
              force: true,
            });
          }
          if (fs.existsSync(distDir) && fs.existsSync(basisSrc)) {
            fs.cpSync(basisSrc, path.resolve(distDir, 'decoders/basis'), {
              recursive: true,
              force: true,
            });
          }
        },
      },
      // Serves optional Three.js Draco & Basis decoders in dev mode without duplicating files into public/
      {
        name: 'serve-three-decoders-dev',
        apply: 'serve',
        configureServer(server) {
          const dracoDir = path.resolve(
            __dirname,
            'node_modules/three/examples/jsm/libs/draco/gltf'
          );
          const basisDir = path.resolve(
            __dirname,
            'node_modules/three/examples/jsm/libs/basis'
          );
          server.middlewares.use((req, res, next) => {
            const urlPath = (req.url || '').split('?')[0];
            let targetDir: string | null = null;
            let rel = '';
            if (urlPath.startsWith('/decoders/draco/')) {
              targetDir = dracoDir;
              rel = urlPath.slice('/decoders/draco/'.length);
            } else if (urlPath.startsWith('/decoders/basis/')) {
              targetDir = basisDir;
              rel = urlPath.slice('/decoders/basis/'.length);
            }
            if (!targetDir || !rel || rel.includes('..') || rel.includes('/')) {
              next();
              return;
            }
            const filePath = path.join(targetDir, rel);
            if (!fs.existsSync(filePath)) {
              next();
              return;
            }
            const ext = path.extname(filePath).toLowerCase();
            res.setHeader(
              'Content-Type',
              ext === '.wasm'
                ? 'application/wasm'
                : ext === '.js'
                  ? 'application/javascript'
                  : 'application/octet-stream'
            );
            fs.createReadStream(filePath).pipe(res);
          });
        },
      },
    ],
    resolve: {
      alias: {
        '@': path.resolve(__dirname, '.'),
      },
    },
    server: {
      allowedHosts: true as const,
      // HMR is disabled in AI Studio via DISABLE_HMR env var.
      // Do not modify—file watching is disabled to prevent flickering during agent edits.
      hmr: process.env.DISABLE_HMR !== 'true',
      // Disable file watching when DISABLE_HMR is true to save CPU during agent edits.
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
    },
  };
});
