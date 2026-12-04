import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { Script } from 'node:vm';
import test from 'node:test';
import ts from 'typescript';
import sharp from 'sharp';

const covers = JSON.parse(readFileSync(new URL('../utils/data/dog-studio-covers.json', import.meta.url), 'utf8'));
function load(relative, imports = {}) {
  const module = { exports: {} };
  const { outputText } = ts.transpileModule(readFileSync(new URL(relative, import.meta.url), 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020, jsx: ts.JsxEmit.ReactJSX, esModuleInterop: true },
  });
  new Script(outputText).runInNewContext({ module, exports: module.exports, require: key => {
    if (!(key in imports)) throw new Error(key);
    return imports[key];
  }, window: imports.window });
  return module.exports;
}
const { applyDogStudioCover } = load('../utils/dog-studio-covers.ts', { '@/utils/data/dog-studio-covers.json': covers });
const [dogId, reviewed] = Object.entries(covers)[0];
const cover = { id: reviewed.mediaId, publicUrl: reviewed.sourceUrl, isCover: true, type: 'photo', sortOrder: 0, posterUrl: null, storagePath: 'original.jpg' };

test('only the reviewed first photo changes; originals and gallery order remain intact', () => {
  const second = { ...cover, id: 'second', isCover: false, publicUrl: 'second.jpg', sortOrder: 1 };
  const third = { ...second, id: 'video', type: 'video', publicUrl: 'video.mp4' };
  const input = [cover, second, third];
  const result = applyDogStudioCover(dogId, 'available', input);
  assert.equal(result.length, 3);
  assert.equal(result[0].publicUrl, reviewed.studioUrl);
  assert.equal(result[0].originalPublicUrl, reviewed.sourceUrl);
  assert.equal(result[0].storagePath, null);
  assert.equal(result[0].id, cover.id);
  assert.equal(result[1], second);
  assert.equal(result[2], third);
  assert.equal(input[0], cover);
  assert.equal(cover.publicUrl, reviewed.sourceUrl);
});

test('outdoors, existing studio, video covers, adopted dogs and newer covers stay untouched', () => {
  const cases = [
    ['unselected-dog', 'available', [cover]],
    [dogId, 'adopted', [cover]],
    [dogId, 'pending', [cover]],
    [dogId, 'available', [{ ...cover, type: 'video' }]],
    [dogId, 'available', [{ ...cover, id: 'replacement-cover' }]],
    [dogId, 'available', [{ ...cover, publicUrl: 'replacement.jpg' }]],
    [dogId, 'available', [{ ...cover, id: 'another-first-photo' }, cover]],
    [dogId, 'available', []],
  ];
  for (const [id, status, media] of cases) assert.equal(applyDogStudioCover(id, status, media), media);
});

test('every selected cover has a compact, decodable local WebP and a retained source', async () => {
  for (const [id, entry] of Object.entries(covers)) {
    assert.match(entry.studioUrl, new RegExp('^/dog-covers/studio-v1/' + id + '\\.webp$'));
    assert.match(entry.sourceUrl, /^https:\/\/media\.pawjaipet\.com\/file\/pawjai\//);
    assert.ok(entry.mediaId);
    const bytes = readFileSync(new URL('../public' + entry.studioUrl, import.meta.url));
    const metadata = await sharp(bytes).metadata();
    assert.equal(metadata.format, 'webp');
    assert.ok(metadata.width >= 800 && metadata.width <= 1200);
    assert.ok(bytes.length < 250000);
  }
});

function photoScreen(language = 'en', originalSrc = 'original.jpg', showOriginalLink = true) {
  const state = [];
  const imageRef = { current: null };
  let cursor = 0, effect;
  const jsx = (type, props) => ({ type, props });
  const { default: Photo } = load('../components/dogs/DogCardPhoto.tsx', {
    'react/jsx-runtime': { jsx, jsxs: jsx },
    react: {
      useRef: () => imageRef,
      useState(initial) { const index = cursor++; if (!(index in state)) state[index] = initial; return [state[index], value => { state[index] = typeof value === 'function' ? value(state[index]) : value; }]; },
      useEffect(callback) { effect = callback; },
    },
    'lucide-react': { PawPrint: 'paw' },
    '@/components/i18n/LanguageProvider': { useLanguage: () => ({ language, t: text => text }) },
    window: { setTimeout(callback) { effect = callback; return 1; }, clearTimeout() {} },
  });
  function nodes() {
    cursor = 0;
    const result = [];
    function walk(node) {
      if (!node || typeof node !== 'object') return;
      if (Array.isArray(node)) return node.forEach(walk);
      result.push(node); walk(node.props?.children);
    }
    walk(Photo({ src: 'studio.webp', originalSrc, showOriginalLink, first: true, active: true, alt: 'Dog' }));
    return result;
  }
  return { nodes, image: () => nodes().find(n => n.type === 'img'), timeout() { effect(); effect(); }, hydrateCachedImage() { imageRef.current = { complete: true, naturalWidth: 1000 }; effect(); } };
}

test('an edited image loaded before hydration displays immediately without falling back', () => {
  const screen = photoScreen();
  screen.nodes();
  screen.hydrateCachedImage();
  assert.equal(screen.image().props.src, 'studio.webp');
  assert.ok(screen.image().props.className.includes('opacity-100'));
  assert.equal(screen.nodes().some(n => n.props?.role === 'status'), false);
});

test('failed edited cover falls back once to original, then offers retry if original also fails', () => {
  const screen = photoScreen();
  assert.equal(screen.image().props.src, 'studio.webp');
  screen.image().props.onError();
  assert.equal(screen.image().props.src, 'original.jpg');
  screen.image().props.onError();
  const retry = screen.nodes().find(n => n.type === 'button');
  assert.ok(retry);
  retry.props.onClick({ preventDefault() {}, stopPropagation() {} });
  assert.equal(screen.image().props.src, 'original.jpg');
  screen.image().props.onLoad();
  assert.equal(screen.nodes().some(n => n.type === 'a'), false);
});

test('slow edited cover times out to original instead of leaving a blank cover', () => {
  const screen = photoScreen();
  screen.nodes();
  screen.timeout();
  assert.equal(screen.image().props.src, 'original.jpg');
});

test('English and Thai detail labels link to original; feed does not nest a link', () => {
  for (const [language, label] of [['en', 'AI-edited background'], ['th', 'ปรับฉากหลังด้วย AI']]) {
    const screen = photoScreen(language);
    screen.image().props.onLoad();
    assert.ok(screen.nodes().some(n => n.type === 'span' && n.props.children === label));
    assert.equal(screen.nodes().find(n => n.type === 'a').props.href, 'original.jpg');
    const feed = photoScreen(language, 'original.jpg', false);
    feed.image().props.onLoad();
    assert.equal(feed.nodes().some(n => n.type === 'a'), false);
    const original = photoScreen(language, null);
    original.image().props.onLoad();
    assert.equal(original.nodes().some(n => n.type === 'a' || n.props?.['data-i18n-ignore']), false);
  }
});
