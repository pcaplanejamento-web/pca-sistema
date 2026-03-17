#!/usr/bin/env node
/**
 * build.js — PCA Sistema
 *
 * Bundler simples que concatena os módulos fonte em um único index.html
 * para deployment (Google Drive, Apps Script hosting, etc.)
 *
 * USO:
 *   node build.js              → gera dist/index.html
 *   node build.js --watch      → observa mudanças e reconstrói
 *   node build.js --validate   → apenas valida sintaxe sem gerar
 *
 * FLUXO:
 *   src/css/tokens.css
 *   src/css/layout.css          ┐
 *   src/css/components.css      ┤ → <style> inline no HTML
 *   src/js/config.js            ┐
 *   src/js/storage.js           │
 *   src/js/ui.js                │ → <script> inline (bloco 1)
 *   src/js/faq.js               │
 *   src/js/tutorial.js          │
 *   src/js/search.js            ┘
 *   src/js/chat.js              ┐
 *   src/js/app.js               ┘ → <script> inline (bloco 2)
 */

const fs   = require('fs')
const path = require('path')

const ROOT = __dirname
const SRC  = path.join(ROOT, 'src')
const DIST = path.join(ROOT, 'dist')

// ── Ordem de carregamento dos módulos ──────────────────────────────────────

const CSS_FILES = [
  'src/css/tokens.css',
  'src/css/layout.css',
  'src/css/components.css',
]

const JS_BLOCK1 = [
  'src/js/config.js',
  'src/js/storage.js',
  'src/js/ui.js',
  'src/js/faq.js',
  'src/js/tutorial.js',
  'src/js/search.js',
]

const JS_BLOCK2 = [
  'src/js/chat.js',
  'src/js/app.js',
]

// ── Leitura e concatenação ─────────────────────────────────────────────────

function readFile(relPath) {
  const absPath = path.join(ROOT, relPath)
  if (!fs.existsSync(absPath)) {
    console.warn(`  AVISO: Arquivo não encontrado: ${relPath}`)
    return `/* ARQUIVO NAO ENCONTRADO: ${relPath} */\n`
  }
  let content = fs.readFileSync(absPath, 'utf-8')
  // Substituir caracteres Unicode de desenho de caixa (U+2500-U+257F) por ASCII
  // Esses caracteres em comentários JSDoc são invalidos como tokens JS no Node --check
  // Remove linhas que são apenas decoradores de bloco de comentário
  // (ex: "════════ */", "────────── */") — ficam inválidas após replace de Unicode
  content = content
    .split('\n')
    .map(line => {
      // Remover caracteres Unicode de desenho de caixa
      let l = line.replace(/[\u2500-\u257F]/g, '-').replace(/[\u2550-\u256C]/g, '=')
      // Remover linhas que são apenas "--- */" ou "=== */" (fechamento sem abertura)
      if (/^\s*[-=]+ \*\/\s*$/.test(l)) return ''
      return l
    })
    .join('\n')
  console.log(`  OK ${relPath} (${content.split('\n').length} linhas)`)
  return content
}

function concat(files, separator = '\n\n') {
  return files.map(f => {
    const sep = `\n/* --- ${f} --- */\n`
    return sep + readFile(f)
  }).join(separator)
}

// ── Build principal ────────────────────────────────────────────────────────

function build() {
  console.log('\n🔨 PCA Sistema — Build iniciado\n')
  
  if (!fs.existsSync(DIST)) fs.mkdirSync(DIST, { recursive: true })

  // Ler o index.html base (template)
  const templatePath = path.join(ROOT, 'src', 'index.template.html')
  if (!fs.existsSync(templatePath)) {
    console.error('ERRO: src/index.template.html não encontrado')
    console.log('Execute: node build.js --init  para criar o template')
    process.exit(1)
  }
  
  let html = fs.readFileSync(templatePath, 'utf-8')
  
  // Injetar CSS
  console.log('\nConcatenando CSS:')
  const css = concat(CSS_FILES, '\n')
  html = html.replace('<!-- {{CSS}} -->', () => `<style>\n${css}\n</style>`)
  
  // Injetar JS bloco 1
  console.log('\nConcatenando JS Bloco 1:')
  const js1 = concat(JS_BLOCK1)
  html = html.replace('<!-- {{JS_BLOCK1}} -->', () => `<script>\n${js1}\n</script>`)
  
  // Injetar JS bloco 2
  console.log('\nConcatenando JS Bloco 2:')
  const js2 = concat(JS_BLOCK2)
  html = html.replace('<!-- {{JS_BLOCK2}} -->', () => `<script>\n${js2}\n</script>`)
  
  // Gravar dist/index.html
  const outPath = path.join(DIST, 'index.html')
  fs.writeFileSync(outPath, html, 'utf-8')
  
  const lines = html.split('\n').length
  const size  = (Buffer.byteLength(html, 'utf-8') / 1024).toFixed(1)
  
  console.log(`\n✅ Build concluído: dist/index.html`)
  console.log(`   Linhas: ${lines.toLocaleString()}`)
  console.log(`   Tamanho: ${size} KB\n`)
}

// ── Watch mode ─────────────────────────────────────────────────────────────

function watch() {
  console.log('👀 Watch mode ativo — monitorando src/**\n')
  build()
  
  fs.watch(path.join(ROOT, 'src'), { recursive: true }, (event, filename) => {
    if (filename && (filename.endsWith('.css') || filename.endsWith('.js') || filename.endsWith('.html'))) {
      console.log(`\n📝 Alteração detectada: ${filename}`)
      setTimeout(build, 100) // debounce
    }
  })
}

// ── CLI ────────────────────────────────────────────────────────────────────

const args = process.argv.slice(2)
if (args.includes('--watch')) {
  watch()
} else {
  build()
}
