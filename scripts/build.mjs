import fs from 'node:fs';
import path from 'node:path';
import { build } from 'vite';
import react from '@vitejs/plugin-react';

const ROOT = process.cwd();
const args = process.argv.slice(2);
const targetArg = args.find((a) => a.startsWith('--target='));
const targets = targetArg ? [targetArg.split('=')[1]] : ['chrome', 'firefox'];

function createManifest(target) {
  const base = {
    manifest_version: 3,
    name: 'LumiTranslate AI — 免費 Gemini 極速沉浸式翻譯',
    short_name: 'LumiTranslate',
    version: '3.0.0',
    author: 'LIEN HSI CHEN <catboss.tw@gmail.com>',
    description:
      '超越沉浸式翻譯的跨瀏覽器免費 AI 翻譯套件：12 引擎自動切換、圖片漫畫 OCR 翻譯、AI 整頁摘要、多引擎對比、雙語生字本與三連空白鍵外語改寫。',
    icons: {
      16: 'icons/icon16.png',
      32: 'icons/icon32.png',
      48: 'icons/icon48.png',
      128: 'icons/icon128.png',
    },
    action: {
      default_popup: 'popup.html',
      default_title: 'LumiTranslate AI 翻譯',
      default_icon: {
        16: 'icons/icon16.png',
        32: 'icons/icon32.png',
        48: 'icons/icon48.png',
      },
    },
    options_ui: {
      page: 'options.html',
      open_in_tab: true,
    },
    permissions: ['storage', 'contextMenus', 'activeTab'],
    host_permissions: [
      'https://generativelanguage.googleapis.com/*',
      'https://translate.googleapis.com/*',
      'https://edge.microsoft.com/*',
      'https://api-edge.cognitive.microsofttranslator.com/*',
      'https://api.groq.com/*',
      'https://api.cerebras.ai/*',
      'https://openrouter.ai/*',
      'https://models.inference.ai.azure.com/*',
      'https://api.mistral.ai/*',
      'https://api-free.deepl.com/*',
      'https://api.deepl.com/*',
      'http://localhost/*',
      'http://127.0.0.1/*',
    ],
    content_scripts: [
      {
        matches: ['<all_urls>'],
        js: ['content.js'],
        run_at: 'document_idle',
      },
    ],
    commands: {
      'toggle-page-translate': {
        suggested_key: {
          default: 'Alt+T',
        },
        description: '切換目前網頁的雙語對照翻譯',
      },
      'translate-input': {
        suggested_key: {
          default: 'Alt+Q',
        },
        description: '將目前網頁輸入框的內容翻譯成他國語言',
      },
    },
  };

  if (target === 'firefox') {
    return {
      ...base,
      background: {
        scripts: ['background.js'],
        type: 'module',
      },
      browser_specific_settings: {
        gecko: {
          id: 'lumitranslate@catboss.tw',
          strict_min_version: '109.0',
        },
      },
    };
  }

  return {
    ...base,
    background: {
      service_worker: 'background.js',
      type: 'module',
    },
  };
}

function copyDirRecursive(src, dest) {
  if (!fs.existsSync(src)) return;
  fs.mkdirSync(dest, { recursive: true });
  for (const entry of fs.readdirSync(src, { withFileTypes: true })) {
    const srcPath = path.join(src, entry.name);
    const destPath = path.join(dest, entry.name);
    if (entry.isDirectory()) {
      copyDirRecursive(srcPath, destPath);
    } else {
      fs.copyFileSync(srcPath, destPath);
    }
  }
}

async function runBuild() {
  const stageDir = path.resolve(ROOT, 'dist', '_stage');
  fs.rmSync(stageDir, { recursive: true, force: true });

  // 1. Build Popup & Options React pages
  console.log('\n[1/3] Building Popup & Options UI...');
  await build({
    configFile: false,
    root: ROOT,
    base: './',
    plugins: [react()],
    publicDir: false,
    build: {
      outDir: stageDir,
      emptyOutDir: true,
      target: 'es2022',
      rollupOptions: {
        input: {
          popup: path.resolve(ROOT, 'popup.html'),
          options: path.resolve(ROOT, 'options.html'),
          reader: path.resolve(ROOT, 'reader.html'),
        },
      },
    },
  });

  // 2. Build Background Worker (ESM, bundles @google/genai cleanly)
  console.log('\n[2/3] Building Background Service Worker...');
  await build({
    configFile: false,
    root: ROOT,
    publicDir: false,
    define: {
      'process.env': '{}',
    },
    build: {
      outDir: stageDir,
      emptyOutDir: false,
      target: 'es2022',
      lib: {
        entry: path.resolve(ROOT, 'src/background/index.ts'),
        formats: ['es'],
        fileName: () => 'background.js',
      },
      rollupOptions: {
        output: {
          inlineDynamicImports: true,
        },
      },
    },
  });

  // 3. Build Content Script (self-contained IIFE for all browsers)
  console.log('\n[3/3] Building Content Script...');
  await build({
    configFile: false,
    root: ROOT,
    publicDir: false,
    build: {
      outDir: stageDir,
      emptyOutDir: false,
      target: 'es2022',
      lib: {
        entry: path.resolve(ROOT, 'src/content/index.ts'),
        name: 'LumiTranslateContent',
        formats: ['iife'],
        fileName: () => 'content.js',
      },
      rollupOptions: {
        output: {
          inlineDynamicImports: true,
        },
      },
    },
  });

  // 4. Copy icons & emit browser-specific dist folders
  const iconsDir = path.resolve(ROOT, 'public', 'icons');
  for (const target of targets) {
    const outDir = path.resolve(ROOT, 'dist', target);
    fs.rmSync(outDir, { recursive: true, force: true });
    copyDirRecursive(stageDir, outDir);
    copyDirRecursive(iconsDir, path.join(outDir, 'icons'));

    const manifest = createManifest(target);
    fs.writeFileSync(
      path.join(outDir, 'manifest.json'),
      JSON.stringify(manifest, null, 2) + '\n',
      'utf-8'
    );
    console.log(`\n✓ Built ${target} extension -> ${outDir}`);
  }

  fs.rmSync(stageDir, { recursive: true, force: true });
}

runBuild().catch((err) => {
  console.error(err);
  process.exit(1);
});
