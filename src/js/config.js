/** config.js — Constantes, variáveis globais, funções utilitárias puras
 *  Dependências: nenhuma | Deve ser carregado primeiro
 */



/* =====================================================
CONSTANTES
===================================================== */
const COL = {
  LOCAL:         "LOCAL",
  SEQUENCIAL:    "SEQUENCIAL",
  CODIGO:        "CÓDIGO",
  PRODUTO:       "PRODUTO",
  UNIDADE:       "UNIDADE DE MEDIDA",
  CLASSIFICACAO: "CLASSIFICAÇÃO",
  DOMINIO:       "DOMÍNIO",
  QUANTIDADE:    "QUANTIDADE",
  VALOR_UNIT:    "VALOR UNITÁRIO",
  DATA:          "DATA PARA CONTRATAÇÃO",
  VALOR_TOTAL:   "VALOR TOTAL",
  PRIORIDADE:    "PRIORIDADE",
  ID_PROTO:      "ID PROTOCOLO",
  DFD:           "DFD",
  SALDO_UTIL:    "SALDO UTILIZADO",
  QTDE_UTIL:     "QUANTIDADE UTILIZADA",
  TIPO_CONTROLE:  "TIPO DE CONTROLE",
  DT_ATUALIZACAO:"DATA DA ÚLTIMA ALTERAÇÃO",
}

const COLUNAS_OBRIGATORIAS = [COL.LOCAL, COL.PRODUTO, COL.CLASSIFICACAO, COL.VALOR_TOTAL]

let dados          = []
let dadosFiltrados = []
let charts         = []
let paginaAtual    = 1
let itensPorPag    = 50
let linhaSelecionada = null

/* =====================================================
AUXILIARES
===================================================== */
function getValor(r) {
  const vt = parseFloat(r[COL.VALOR_TOTAL])
  if (!isNaN(vt) && vt > 0) return vt
  return (parseFloat(r[COL.VALOR_UNIT]) || 0) * (parseFloat(r[COL.QUANTIDADE]) || 0)
}

/* Formatadores cacheados — Intl.NumberFormat é criado uma única vez
   e reutilizado, eliminando o custo de instância a cada chamada.       */
const _fmtBRL = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" })
const _fmtNum = new Intl.NumberFormat("pt-BR")

function formatBRL(v) { return _fmtBRL.format(v || 0) }

function norm(v) { return String(v || "").replace(/\u00a0/g, " ").trim() }

function normData(v) {
  const s = norm(v).toUpperCase()
  if (!s) return ""
  if (s === "ANUAL")          return "ANUAL"
  if (s.includes("SEMESTRAL"))     return "SEMESTRAL"
  if (s.includes("QUADRIMESTRAL")) return "QUADRIMESTRAL"
  return norm(v)
}

const DATAS_PERIODICAS = ["ANUAL","SEMESTRAL","QUADRIMESTRAL"]

function normPrioridade(v) {
  const s = norm(v).toUpperCase()
  if (s.includes("ALTA"))                        return "ALTA"
  if (s.includes("MEDIA") || s.includes("MÉDIA")) return "MÉDIA"
  if (s.includes("BAIXA"))                        return "BAIXA"
  return s || "NÃO DEFINIDO"
}

/* ══════════════════════════════════════════════════════════════
   TOAST — aviso moderno com ícone Lucide, acento lateral e
   barra de progresso. Assinaturas:
     mostrarToast("msg")
     mostrarToast("msg", "ok"|"erro"|"warn"|"info")
     mostrarToast({ title, sub }, tipo)
══════════════════════════════════════════════════════════════ */
const _stripEmoji = s => String(s || "")
  .replace(/^[\p{Emoji_Presentation}\p{Extended_Pictographic}]+\s*/gu, "")
  .trimStart()

const _TOAST_ICONS = {
  success:"check-circle", ok:"check-circle",
  error:"x-circle",       erro:"x-circle",
  warn:"alert-triangle",  warning:"alert-triangle",
  info:"info",
}
const _TOAST_DURATION = 3800

function mostrarToast(msg, tipo = "success") {
  const t    = document.getElementById("toast")
  const title = document.getElementById("toast-title")
  const sub   = document.getElementById("toast-sub")
  const bar   = document.getElementById("toast-bar")
  const icEl  = document.getElementById("toast-icon-lucide")
  if (!t || !title) return

  const tipoNorm = String(tipo || "success").toLowerCase()
  t.dataset.tipo = tipoNorm

  if (typeof msg === "object" && msg !== null) {
    title.textContent = _stripEmoji(msg.title || "")
    sub.textContent   = msg.sub || ""
    sub.style.display = msg.sub ? "block" : "none"
  } else {
    title.textContent = _stripEmoji(msg)
    sub.textContent   = ""
    sub.style.display = "none"
  }

  if (icEl) {
    icEl.setAttribute("data-lucide", _TOAST_ICONS[tipoNorm] || "bell")
    if (window.lucide) lucide.createIcons({ nodes: [icEl] })
  }

  t.className = "show " + tipoNorm

  if (bar) {
    bar.style.transition = "none"
    bar.style.transform  = "scaleX(1)"
    requestAnimationFrame(() => requestAnimationFrame(() => {
      bar.style.transition = "transform " + _TOAST_DURATION + "ms linear"
      bar.style.transform  = "scaleX(0)"
    }))
  }

  clearTimeout(t._tmr)
  t._tmr = setTimeout(() => _fecharToastAnimado(tipoNorm), _TOAST_DURATION)
}

function _fecharToastAnimado(tipoNorm) {
  const t = document.getElementById("toast")
  if (!t) return
  t.classList.remove("show")
  setTimeout(() => { if (!t.classList.contains("show")) t.className = tipoNorm || "" }, 260)
}

function fecharToast() {
  const t = document.getElementById("toast")
  if (!t) return
  clearTimeout(t._tmr)
  _fecharToastAnimado(t.dataset.tipo || "")
}

/* =====================================================
   MODAL DE CONFIRMAÇÃO — substitui confirm() do browser
   Uso: _showConfirm({ title, preview, notice, onOk })
===================================================== */
let _confirmCallback = null

function _showConfirm({ title = "Confirmar", preview = "", notice = "", okLabel = "Confirmar exclusão", okClass = "danger", onOk }) {
  document.getElementById("confirmModal-title").textContent     = title
  document.getElementById("confirmModal-preview").textContent   = preview
  document.getElementById("confirmModal-noticeText").textContent = notice
  document.getElementById("confirmModal-btnOk").textContent     = okLabel
  document.getElementById("confirmModal-btnOk").className       = okClass
  _confirmCallback = onOk || null
  const m = document.getElementById("confirmModal")
  m.style.display = "flex"
  requestAnimationFrame(() => m.classList.add("show"))
  // Foca o botão Cancelar por segurança
  setTimeout(() => document.getElementById("confirmModal-btnCancel")?.focus(), 80)
}

function _confirmClose(ok) {
  const m = document.getElementById("confirmModal")
  m.classList.remove("show")
  setTimeout(() => { m.style.display = "none" }, 200)
  if (ok && typeof _confirmCallback === "function") {
    const cb = _confirmCallback
    _confirmCallback = null
    cb()
  } else {
    _confirmCallback = null
  }
}



// Único listener Escape: fecha modal de confirmação ou menu lateral
document.addEventListener("keydown", e => {
  if (e.key !== "Escape") return
  if (document.getElementById("confirmModal")?.classList.contains("show")) { _confirmClose(false); return }
  fecharMenu()
})
/* =====================================================
DARK MODE
===================================================== */
function toggleDarkMode() {
  const html = document.documentElement
  const dark = html.getAttribute("data-theme") === "dark"
  html.setAttribute("data-theme", dark ? "light" : "dark")
  const btnDark = document.getElementById("btnDark")
  if (btnDark) {
    const iconEl = btnDark.querySelector("i[data-lucide]") || btnDark.querySelector("#iconDark")
    if (!iconEl) btnDark.innerHTML = dark
      ? '<i data-lucide="moon" style="width:16px;height:16px;"></i>'
      : '<i data-lucide="sun" style="width:16px;height:16px;"></i>'
    if (typeof lucide !== "undefined") lucide.createIcons({ nodes: [btnDark] })
  }
  localStorage.setItem("pca-theme", dark ? "light" : "dark")
}

/* =====================================================
   APARÊNCIA — Logo, Favicon, Legenda/Título
   ─────────────────────────────────────────────────
   Persistência em 2 camadas:
   1. localStorage["pca-aparencia"] — aplicado imediatamente
      ao carregar (não depende do Drive/WebApp)
   2. Drive via Apps Script (POST) — fonte de verdade,
      sincronizado ao salvar e ao bootstrap
===================================================== */

// ── Guarda src original do logo embutido ──
const _LOGO_ORIGINAL_SRC = (function() {
  const el = document.getElementById("headerLogoImg")
  return el ? el.getAttribute("src") : ""
})()

// Aplica logo da prefeitura como favicon padrão
const _defaultFav = document.getElementById("pageFavicon")
if (_defaultFav && _LOGO_ORIGINAL_SRC) { _defaultFav.type = "image/png"; _defaultFav.href = _LOGO_ORIGINAL_SRC }

// ── Estado local de aparência ──
const _APAR = { logo: null, favicon: null, titulo: null, pastaId: null }

// ── Imagens selecionadas mas ainda não salvas ──
let _aparLogoPendente    = null
let _aparFaviconPendente = null

/* ─── Persistência local (localStorage) ─────────────
   Chave "pca-aparencia" é protegida do cache clear.
   Armazena apenas titulo e pastaId (imagens ficam
   só no Drive para não estourar o localStorage).    */
function _aparSalvarLocal() {
  try {
    const dados = { titulo: _APAR.titulo, pastaId: _APAR.pastaId }
    localStorage.setItem("pca-aparencia", JSON.stringify(dados))
  } catch(e) { /* localStorage cheio — ignora */ }
}

function _aparCarregarLocal() {
  try {
    const raw = localStorage.getItem("pca-aparencia")
    if (!raw) return
    const dados = JSON.parse(raw)
    if (dados.titulo)  { _APAR.titulo = dados.titulo;   const el = document.getElementById("pageTitle"); if (el) el.textContent = dados.titulo }
    if (dados.pastaId) _APAR.pastaId = dados.pastaId
  } catch(e) { /* ignora */ }
}

/* ─── Comprimir imagem via canvas ─────────────────────────
   maxPx   = lado máximo em pixels
   quality = qualidade PNG (0..1)                          */
function _aparComprimir(dataUrl, maxPx, quality) {
  return new Promise((resolve, reject) => {
    const img = new Image()
    img.onload = () => {
      let w = img.naturalWidth, h = img.naturalHeight
      if (!w || !h) { resolve(dataUrl); return }
      if (w > h) { if (w > maxPx) { h = Math.round(h * maxPx / w); w = maxPx } }
      else        { if (h > maxPx) { w = Math.round(w * maxPx / h); h = maxPx } }
      const cv = document.createElement("canvas")
      cv.width = w; cv.height = h
      cv.getContext("2d").drawImage(img, 0, 0, w, h)
      resolve(cv.toDataURL("image/png", quality ?? 0.92))
    }
    img.onerror = () => reject(new Error("Falha ao carregar imagem."))
    img.src = dataUrl
  })
}

/* ─── Lê arquivo como data URL ────────────────────────── */
function _aparLerArquivo(file) {
  return new Promise((res, rej) => {
    const r = new FileReader()
    r.onload  = e => res(e.target.result)
    r.onerror = () => rej(new Error("Erro ao ler arquivo."))
    r.readAsDataURL(file)
  })
}

/* ─── Salva JSON no Drive via no-cors (fire & forget) ─── */
async function _aparSalvarNoDrive(payload) {
  const pastaId = ("pastaId" in payload && payload.pastaId === null)
    ? null
    : (document.getElementById("aparPastaId")?.value.trim()) || _APAR.pastaId || CONFIG_SHEET_ID || ""
  _APAR.pastaId = pastaId || null

  // Monta objeto completo — nulls explícitos garantem que remoções são persistidas
  const dadosCompletos = {
    logo    : ("logo"    in payload) ? payload.logo    : _APAR.logo,
    favicon : ("favicon" in payload) ? payload.favicon : _APAR.favicon,
    titulo  : ("titulo"  in payload) ? payload.titulo  : _APAR.titulo,
    pastaId : pastaId
  }

  // 1. Salva imediatamente no localStorage (sem depender do Drive)
  _APAR.logo    = dadosCompletos.logo
  _APAR.favicon = dadosCompletos.favicon
  _APAR.titulo  = dadosCompletos.titulo
  _aparSalvarLocal()

  // 2. Envia ao Drive via Apps Script — POST para evitar limite de URL (~8KB)
  //    base64 de uma imagem pode ter 500KB+ — nunca cabe em query string
  if (!WEBAPP_URL || !CONFIG_SHEET_ID) {
    console.warn("[Aparência] WebApp/CONFIG não configurados — salvo apenas localmente.")
    return  // salvo localmente acima, não lança erro
  }

  // Usa GET para payload pequeno (sem imagens), POST para payload com imagens
  const temImagem = !!(dadosCompletos.logo || dadosCompletos.favicon)
  const bodyObj = {
    acao    : "salvarAparencia",
    configId: pastaId || CONFIG_SHEET_ID,
    dados   : JSON.stringify(dadosCompletos)
  }

  if (temImagem) {
    // POST com body — suporta payloads grandes
    await fetch(WEBAPP_URL, {
      method : "POST",
      mode   : "no-cors",
      cache  : "no-store",
      headers: { "Content-Type": "text/plain" },
      body   : JSON.stringify(bodyObj)
    })
  } else {
    // GET para dados pequenos (título, pasta) — mais compatível
    const qs = new URLSearchParams(bodyObj)
    await fetch(`${WEBAPP_URL}?${qs.toString()}`, { method:"GET", mode:"no-cors", cache:"no-store" })
  }
  await new Promise(r => setTimeout(r, 1800))
}

/* ─── Carrega aparência: localStorage primeiro, Drive depois ─
   Fluxo:
   1. Aplica localStorage imediatamente (título aparece sem delay)
   2. Tenta carregar do Drive (traz logo+favicon que não ficam no LS)
   3. Se Drive retornar dados, aplica e sincroniza localStorage     */
async function _carregarAparenciaDoDrive() {
  // Passo 1: localStorage — instantâneo, sem rede
  _aparCarregarLocal()

  // Passo 2: Drive — precisa de WebApp + CONFIG
  if (!WEBAPP_URL || !CONFIG_SHEET_ID) {
    console.warn("[Aparência] WebApp não configurado — usando apenas dados locais.")
    return
  }
  try {
    const pastaId = _APAR.pastaId || CONFIG_SHEET_ID
    const qs  = new URLSearchParams({ acao:"lerAparencia", configId: pastaId })
    const res = await fetch(`${WEBAPP_URL}?${qs.toString()}`, { method:"GET", cache:"no-store" })
    if (!res.ok) { console.warn("[Aparência] Drive retornou HTTP", res.status); return }
    const data = await res.json()
    if (data.ok && data.aparencia) {
      _aplicarAparencia(data.aparencia)
      _aparSalvarLocal()  // sincroniza titulo+pastaId no localStorage
      }
  } catch(e) {
    console.warn("[Aparência] Não foi possível carregar do Drive:", e.message)
  }
}

/* ─── Aplica cfg de aparência no DOM ──────────────────── */
function _aplicarAparencia(cfg) {
  if (!cfg) return
  if (cfg.pastaId !== undefined) _APAR.pastaId = cfg.pastaId || null

  if (cfg.titulo) {
    _APAR.titulo = cfg.titulo
    const el = document.getElementById("pageTitle"); if (el) el.textContent = cfg.titulo
    const inp = document.getElementById("aparTitulo"); if (inp) inp.value = cfg.titulo
  }
  // logo: aplica se presente, ou mantém o que já está em _APAR (não apaga ao reload)
  if (cfg.logo !== undefined) {
    _APAR.logo = cfg.logo
    if (cfg.logo) {
      const img = document.getElementById("headerLogoImg"); if (img) { img.src = cfg.logo; const _ml=document.getElementById("menuLogoImg"); if(_ml) _ml.src=img.src }
      _aparMostrarImagem("logo", cfg.logo, false)
    } else {
      const img = document.getElementById("headerLogoImg"); if (img) img.src = _LOGO_ORIGINAL_SRC
      _aparMostrarImagem("logo", null)
    }
  } else if (_APAR.logo) {
    // Já tem logo em memória (carregado antes) — reaplicar ao DOM
    const img = document.getElementById("headerLogoImg"); if (img) { img.src = _APAR.logo; const _ml=document.getElementById("menuLogoImg"); if(_ml) _ml.src=img.src }
    _aparMostrarImagem("logo", _APAR.logo, false)
  }
  if (cfg.favicon !== undefined) {
    _APAR.favicon = cfg.favicon
    if (cfg.favicon) {
      _aparAplicarFavicon(cfg.favicon)
      _aparMostrarImagem("fav", cfg.favicon, false)
    } else {
      const fav = document.getElementById("pageFavicon"); if (fav) fav.href = _LOGO_ORIGINAL_SRC
      _aparMostrarImagem("fav", null)
    }
  } else if (_APAR.favicon) {
    _aparAplicarFavicon(_APAR.favicon)
    _aparMostrarImagem("fav", _APAR.favicon, false)
  }
}

/* ─── Aplica favicon no <link> ────────────────────────── */
function _aparAplicarFavicon(dataUrl) {
  const el = document.getElementById("pageFavicon")
  if (el) { el.type = "image/png"; el.href = dataUrl || "" }
}

/* ─── Atualiza preview box e botões ───────────────────── 
   tipo = "logo" | "fav"
   src  = dataUrl ou null (null = limpar)
   pendente = true → mostra botão Salvar; false → mostra Remover */
function _aparMostrarImagem(tipo, src, pendente) {
  const isLogo    = tipo === "logo"
  const boxId     = isLogo ? "aparLogoBox"        : "aparFavBox"
  const emojiId   = isLogo ? "aparLogoEmoji"      : "aparFavEmoji"
  const btnSalvar = isLogo ? "aparBtnSalvarLogo"  : "aparBtnSalvarFav"
  const btnRemov  = isLogo ? "aparBtnRemoverLogo" : "aparBtnRemoverFav"
  const box   = document.getElementById(boxId)
  const emoji = document.getElementById(emojiId)
  if (!box) return
  // Remove img anterior
  const old = box.querySelector("img"); if (old) old.remove()
  if (src) {
    if (emoji) emoji.style.display = "none"
    const im = document.createElement("img")
    im.src = src; im.style.cssText = "width:100%;height:100%;object-fit:contain;"
    box.appendChild(im)
    box.style.borderStyle = "solid"
  } else {
    if (emoji) emoji.style.display = ""
    box.style.borderStyle = "dashed"
  }
  // Botão Salvar: mostra só quando pendente=true e tem src
  const bs = document.getElementById(btnSalvar)
  if (bs) bs.style.display = (pendente === true && src) ? "" : "none"
  // Botão Remover: mostra só quando salvo (pendente=false) e tem src
  const br = document.getElementById(btnRemov)
  if (br) br.style.display = (pendente !== true && src) ? "" : "none"
}

/* ─── Status helpers ──────────────────────────────────── */
function _aparStatus(elId, msg, tipo) {
  const el = document.getElementById(elId); if (!el) return
  if (!msg) { el.style.display = "none"; return }
  const cores  = { ok:"rgba(16,185,129,.12)", err:"rgba(239,68,68,.1)", info:"rgba(67,97,238,.08)" }
  const textos = { ok:"#059669", err:"#dc2626", info:"#4361ee" }
  el.style.background = cores[tipo] || cores.info
  el.style.color      = textos[tipo] || textos.info
  el.textContent = msg
  el.style.display = ""
}

/* ─── Preenche campos ao abrir seção ─────────────────── */
function aparPreencherCampos() {
  // Garante que a aba Visual fique ativa ao abrir Aparência
  aparMostrarTab("visual")
  // Título
  const inp = document.getElementById("aparTitulo")
  if (inp) {
    inp.value = _APAR.titulo || document.getElementById("pageTitle")?.textContent || "PCA - Rio Verde"
    const hint = document.getElementById("aparTituloHint"); if (hint) hint.style.display = "none"
  }
  // Pasta
  const pasta = document.getElementById("aparPastaId")
  if (pasta) pasta.value = _APAR.pastaId || ""
  // Logo — mostra preview + botão Remover se já tem logo salva
  const logoSrc = _APAR.logo || (_aparLogoPendente ? null : null)
  if (_aparLogoPendente) _aparMostrarImagem("logo", _aparLogoPendente, true)   // pendente → botão Salvar
  else if (_APAR.logo)  _aparMostrarImagem("logo", _APAR.logo, false)          // salva → botão Remover
  else                  _aparMostrarImagem("logo", null)                       // vazia
  // Favicon
  if (_aparFaviconPendente) _aparMostrarImagem("fav", _aparFaviconPendente, true)
  else if (_APAR.favicon)   _aparMostrarImagem("fav", _APAR.favicon, false)
  else                      _aparMostrarImagem("fav", null)
  // Limpa status
  _aparStatus("aparLogoInfo", null); _aparStatus("aparLogoStatus", null)
  _aparStatus("aparFavInfo",  null); _aparStatus("aparFavStatus",  null)
  _aparStatus("aparTituloStatus", null)
}

/* ─── Sub-abas de Aparência ──────────────────────────────── */
function aparMostrarTab(id) {
  document.querySelectorAll(".men-tab").forEach(b => b.classList.toggle("active", b.id === "aparTab-" + id))
  document.querySelectorAll(".men-painel").forEach(p => p.classList.toggle("active", p.id === "aparPainel-" + id))
  if (id === "menus") {
    if (typeof window.menCarregar === "function") window.menCarregar()
    const _aparPainel = document.getElementById("aparPainel-" + id)
    setTimeout(() => { if (window.lucide && _aparPainel) lucide.createIcons({ nodes: [_aparPainel] }) }, 60)
  }
}

/* ══════════════════════════════════════════════════════════════
   MÓDULO MENUS  (v2 — bugs corrigidos)
   ─ Armazena configurações de menus na aba MENUS_CONFIG da
     PCA_CONFIG (cols: A=id, B=nome, C=ativo, D=dados_json).
   ─ Leitura : Sheets API pública (gracioso quando CONFIG não config.)
   ─ Escrita : Apps Script Web App — ação "salvarMenus"
   ─ Editor  : drag-and-drop; nomes de seção preservados ao re-render
══════════════════════════════════════════════════════════════ */
;(function() {
  'use strict'

  /* ── Catálogo completo de abas ─────────────────────────────── */
  const CATALOGO = [
    { id:"sheets",         label:"Google Sheets",   icon:"sheet",         cor:"#4361ee" },
    { id:"api",            label:"Chave de API",    icon:"key",           cor:"#6b7280" },
    { id:"ia-copilot",     label:"IA Copilot",      icon:"sparkles",      cor:"#7c3aed" },
    { id:"primeiro",       label:"Primeiro Acesso", icon:"rocket",        cor:"#059669" },
    { id:"drive-sync",     label:"Sync com Drive",  icon:"refresh-cw",    cor:"#6b7280" },
    { id:"pcas",           label:"Gerenciar PCAs",  icon:"layers",        cor:"#4361ee" },
    { id:"reparticoes",    label:"Repartições",     icon:"building-2",    cor:"#7c3aed" },
    { id:"usuarios",       label:"Usuários",        icon:"users",         cor:"#0ea5e9" },
    { id:"pdf-config",     label:"Gerar PCA",       icon:"file-text",     cor:"#dc2626" },
    { id:"aparencia",      label:"Aparência",       icon:"palette",       cor:"#6b7280" },
    { id:"sobre",          label:"Sobre",           icon:"info",          cor:"#6b7280" },
    { id:"historico",      label:"Histórico",       icon:"activity",      cor:"#6366f1" },
    { id:"aprovacao",      label:"Aprovação",       icon:"check-square",  cor:"#ea580c" },
    { id:"adicionar-itens",   label:"Adicionar Item",  icon:"plus-circle",   cor:"#059669" },
    { id:"editar-itens",      label:"Editar Itens",    icon:"edit-3",        cor:"#d97706" },
    { id:"excluir-itens",     label:"Excluir Itens",   icon:"trash-2",       cor:"#dc2626" },
    { id:"declaracao-pca",    label:"Declaracao PCA",  icon:"file-badge",    cor:"#059669" },
    { id:"faq",               label:"FAQ",             icon:"help-circle",   cor:"#ea580c" },
  ]

  /* ── Estado interno ───────────────────────────────────────── */
  let _menus       = []     // [{ id, nome, ativo, inicio, secoes }]
  let _editIdx     = null   // índice do menu em edição (null = novo)
  let _secoes      = []     // [{id, nome, itens:[abaId,...]}]  — cópia de trabalho
  let _carregado   = false
  let _dragData    = null   // { tipo:"banco"|"item", abId, sIdx?, iIdx? }
  let _dragSecaoIdx = null

  /* ── Gerador de IDs únicos ────────────────────────────────── */
  const _uid = () => "m" + Date.now().toString(36) + Math.random().toString(36).slice(2,6)

  /* ── Status bar ───────────────────────────────────────────── */
  function _status(msg, tipo) {
    const el = document.getElementById("menStatus")
    if (!el) return
    const bg  = { ok:"#dcfce7", erro:"#fee2e2", info:"#eff6ff", aviso:"#fefce8", ""  :"var(--surface2)" }
    const txt = { ok:"#166534", erro:"#991b1b", info:"#1e40af", aviso:"#854d0e", ""  :"var(--text-muted)" }
    const brd = { ok:"rgba(22,163,74,.2)", erro:"rgba(153,27,27,.2)", info:"rgba(30,64,175,.15)", aviso:"rgba(133,77,14,.2)", ""  :"var(--border)" }
    el.style.display      = msg ? "block" : "none"
    el.style.background   = bg[tipo]  || bg[""]
    el.style.color        = txt[tipo] || txt[""]
    el.style.borderColor  = brd[tipo] || brd[""]
    el.textContent        = msg
  }

  /* ── Escape HTML ──────────────────────────────────────────── */
  const _esc = s => String(s||"").replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/"/g,"&quot;")

  /* ══════════════════════════════════════════════════════════
     PERSISTÊNCIA
  ══════════════════════════════════════════════════════════ */

  /* Leitura — gracioso: se CONFIG não configurada, retorna [] sem erro */
  async function _lerMenus() {
    const cfgId = (typeof CONFIG_SHEET_ID !== "undefined" ? CONFIG_SHEET_ID : "") || ""
    const apiKey = (typeof GS_API_KEY !== "undefined" ? GS_API_KEY : "") || ""
    if (!cfgId || !apiKey) return []   // FIX BUG 1 — não lança erro, só retorna vazio
    const url = `https://sheets.googleapis.com/v4/spreadsheets/${cfgId}/values/MENUS_CONFIG!A1:E200`
              + `?valueRenderOption=UNFORMATTED_VALUE&key=${apiKey}`
    let r
    try { r = await fetch(url) } catch(e) { return [] }
    if (!r.ok) {
      // Aba inexistente (400/404) → planilha existe mas aba ainda não → ok, vazio
      if (r.status === 400 || r.status === 404) return []
      // Planilha inacessível / API Key inválida → avisa mas não bloqueia
      const e = await r.json().catch(() => ({}))
      throw new Error(e?.error?.message || `HTTP ${r.status}`)
    }
    const data = await r.json()
    const rows = data.values || []
    const dataRows = rows.length > 0 && String(rows[0][0]).toLowerCase() === "id"
      ? rows.slice(1) : rows
    return dataRows
      .filter(r => r && r[0])
      .map(r => {
        let secoes = []
        try { secoes = JSON.parse(r[3] || "[]") } catch(_) {}
        return {
          id     : String(r[0]),
          nome   : String(r[1] || ""),
          ativo  : String(r[2] || "") === "Sim",
          secoes,
          inicio : String(r[4] || ""),   // col E — aba inicial do menu
        }
      })
  }

  /* ── Escrita ────────────────────────────────────────────────
     Estratégia idêntica à de _aparSalvarNoDrive (que funciona):
       1. Salva em localStorage (instantâneo, sem rede)
       2. Tenta POST cors para obter resposta real (erros detectáveis)
       3. Se cors falhar (Apps Script → redirect 302), fallback GET no-cors
     Retorna { ok, local, remoto, aviso? } — nunca lança por falta de config. */
  async function _gravarMenus(lista) {
    // 1. Persiste localmente sempre
    try { localStorage.setItem("pca-menus", JSON.stringify(lista)) } catch(_) {}

    const cfgId  = (typeof CONFIG_SHEET_ID !== "undefined" ? CONFIG_SHEET_ID : "") || ""
    const webapp = (typeof WEBAPP_URL      !== "undefined" ? WEBAPP_URL      : "") || ""

    if (!webapp || !cfgId) {
      return { ok:true, local:true, remoto:false,
               aviso: !webapp ? "URL do Web App não configurada — salvo localmente."
                               : "ID da PCA_CONFIG não configurado — salvo localmente." }
    }

    // 2. Monta payload — colunas: A=id, B=nome, C=ativo, D=dados_json, E=inicio
    const linhas = [
      ["id","nome","ativo","dados_json","Inicio"],
      ...lista.map(m => [
        m.id,
        m.nome,
        m.ativo ? "Sim" : "Não",
        JSON.stringify(m.secoes),
        m.inicio || "",   // col E — aba inicial
      ])
    ]
    const bodyObj = {
      acao    : "salvarMenus",
      configId: cfgId,
      dados   : JSON.stringify(linhas),
    }

    // 3a. Tenta POST cors (obtém resposta real — detecta erros do servidor)
    try {
      const res  = await fetch(webapp, {
        method : "POST",
        mode   : "cors",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body   : new URLSearchParams(bodyObj).toString(),
      })
      const json = await res.json()
      if (!json.ok) {
        // Servidor respondeu mas com erro — ex: "Ação desconhecida: salvarMenus" (V13)
        const isVersaoErrada = (json.erro || "").toLowerCase().includes("desconhecida")
        if (isVersaoErrada) {
          return { ok:true, local:true, remoto:false,
                   aviso: "Apps Script desatualizado — reimplante o V14. Menus salvos localmente." }
        }
        throw new Error(json.erro || "Erro no Apps Script")
      }
      return { ok:true, local:true, remoto:true }
    } catch(corsErr) {
      // 3b. Fallback: POST no-cors (fire-and-forget) — mesmo padrão de salvarAparencia
      console.warn("[MENUS] fallback no-cors:", corsErr.message)
      try {
        await fetch(webapp, {
          method : "POST",
          mode   : "no-cors",
          cache  : "no-store",
          headers: { "Content-Type": "text/plain" },
          body   : JSON.stringify(bodyObj),
        })
      } catch(_) {
        // Se POST também falhar, tenta GET com querystring (último recurso)
        const qs = new URLSearchParams(bodyObj)
        await fetch(`${webapp}?${qs.toString()}`, { method:"GET", mode:"no-cors", cache:"no-store" })
      }
      // Aguarda Apps Script processar antes de relegar ao caller
      await new Promise(r => setTimeout(r, 2200))
      return { ok:true, local:true, remoto:true }
    }
  }

  /* ══════════════════════════════════════════════════════════
     RENDERIZAÇÃO
  ══════════════════════════════════════════════════════════ */

  /* Banco de abas disponíveis */
  function _renderBanco() {
    const banco = document.getElementById("menBancoAbas")
    if (!banco) return
    const emUso = new Set(_secoes.flatMap(s => s.itens))
    banco.innerHTML = ""
    CATALOGO.forEach(ab => {
      const chip = document.createElement("div")
      chip.className  = "men-banco-chip" + (emUso.has(ab.id) ? " em-uso" : "")
      chip.dataset.abId = ab.id
      chip.draggable    = !emUso.has(ab.id)
      chip.innerHTML    = `<i data-lucide="${ab.icon}" style="width:12px;height:12px;color:${ab.cor};flex-shrink:0;"></i>${ab.label}`
      chip.addEventListener("dragstart", _onDragStartBanco)
      banco.appendChild(chip)
    })
    if (window.lucide) lucide.createIcons({ nodes: [banco] })
  }

  /* Canvas de seções
     FIX BUG 2 — antes de re-renderizar, lê os valores actuais
     dos inputs para preservar nomes em edição */
  function _renderSecoes() {
    const wrap  = document.getElementById("menSecoes")
    const vazio = document.getElementById("menSecoesVazio")
    if (!wrap) return

    // ── Preserva nomes que o usuário pode estar digitando ───
    document.querySelectorAll(".men-secao-nome-input").forEach(inp => {
      const si = parseInt(inp.dataset.sIdx)
      if (!isNaN(si) && _secoes[si]) _secoes[si].nome = inp.value
    })

    wrap.innerHTML = ""

    if (_secoes.length === 0) {
      if (vazio) vazio.style.display = ""
      return
    }
    if (vazio) vazio.style.display = "none"

    _secoes.forEach((sec, sIdx) => {
      const div = document.createElement("div")
      div.className    = "men-secao"
      div.dataset.sIdx = sIdx

      // Header: drag + input de nome + botão remover
      const header = document.createElement("div")
      header.className         = "men-secao-header"
      header.draggable         = true
      header.dataset.sIdx      = sIdx
      header.addEventListener("dragstart", e => { if (!e.target.matches("input")) _onDragStartSecao(e, sIdx) })
      header.addEventListener("dragover",  e => e.preventDefault())
      header.addEventListener("drop",      e => _onDropSecao(e, sIdx))
      header.addEventListener("dragend",   ()=> { _dragSecaoIdx = null })
      header.innerHTML = `<i data-lucide="grip-vertical" style="width:14px;height:14px;color:var(--text-muted);flex-shrink:0;pointer-events:none;"></i>`

      // Input de nome — com data-s-idx para poder recuperar depois
      const inp = document.createElement("input")
      inp.className   = "men-secao-nome-input"
      inp.value       = sec.nome
      inp.dataset.sIdx = sIdx
      inp.placeholder = "Nome da seção..."
      inp.title       = "Clique para renomear"
      inp.addEventListener("input",   () => { _secoes[sIdx].nome = inp.value })
      inp.addEventListener("mousedown", e => e.stopPropagation())  // evita acionar drag
      inp.addEventListener("dragstart", e => e.stopPropagation())
      header.appendChild(inp)

      // Botão remover seção
      const btnRem = document.createElement("button")
      btnRem.title     = "Remover seção"
      btnRem.innerHTML = `<i data-lucide="x" style="width:13px;height:13px;"></i>`
      btnRem.style.cssText = "border:none;background:none;cursor:pointer;color:var(--text-muted);padding:2px;display:flex;align-items:center;border-radius:4px;transition:color .12s;"
      btnRem.addEventListener("mouseover", ()=> btnRem.style.color = "#ef4444")
      btnRem.addEventListener("mouseout",  ()=> btnRem.style.color = "var(--text-muted)")
      btnRem.addEventListener("click", e => { e.stopPropagation(); _menRemoverSecao(sIdx) })
      header.appendChild(btnRem)
      div.appendChild(header)

      // Body: chips + drop zone
      const body = document.createElement("div")
      body.className    = "men-secao-body"
      body.dataset.sIdx = sIdx
      body.addEventListener("dragover",  e => _onDragOverBody(e, sIdx))
      body.addEventListener("dragleave", e => _onDragLeaveBody(e, sIdx))
      body.addEventListener("drop",      e => _onDropBody(e, sIdx))

      const chipWrap = document.createElement("div")
      chipWrap.style.cssText = "display:flex;flex-wrap:wrap;gap:0;align-items:center;min-height:32px;"
      chipWrap.id = `menSecaoItens-${sIdx}`
      body.appendChild(chipWrap)

      const dz = document.createElement("div")
      dz.className = "men-drop-zone"
      dz.id        = `menDropZone-${sIdx}`
      dz.textContent = "Solte uma aba aqui"
      body.appendChild(dz)

      div.appendChild(body)
      wrap.appendChild(div)
      _renderItensSecao(sIdx)
    })
    const _menCanvas = document.getElementById("menCanvas")
    if (window.lucide && _menCanvas) lucide.createIcons({ nodes: [_menCanvas] })
  }

  function _renderItensSecao(sIdx) {
    const sec  = _secoes[sIdx]
    const cont = document.getElementById(`menSecaoItens-${sIdx}`)
    if (!cont || !sec) return
    cont.innerHTML = ""
    sec.itens.forEach((abId, iIdx) => {
      const ab   = CATALOGO.find(a => a.id === abId) || { id:abId, label:abId, icon:"square", cor:"#6b7280" }
      const chip = document.createElement("div")
      chip.className       = "men-aba-chip"
      chip.draggable       = true
      chip.dataset.abId    = abId
      chip.dataset.sIdx    = sIdx
      chip.dataset.iIdx    = iIdx
      chip.innerHTML       = `<i data-lucide="${ab.icon}" style="width:11px;height:11px;color:${ab.cor};flex-shrink:0;"></i>${ab.label}`
      // Botão remover
      const btnX = document.createElement("button")
      btnX.className   = "men-aba-chip-remove"
      btnX.title       = "Remover"
      btnX.innerHTML   = `<i data-lucide="x" style="width:10px;height:10px;"></i>`
      btnX.addEventListener("click", e => { e.stopPropagation(); _menRemoverItem(sIdx, iIdx) })
      chip.appendChild(btnX)
      chip.addEventListener("dragstart", _onDragStartItem)
      cont.appendChild(chip)
    })
    if (window.lucide) lucide.createIcons({ nodes: [cont] })
  }

  /* Lista lateral de menus salvos */
  function _renderListaSalvos() {
    const lista = document.getElementById("menListaSalvos")
    const selAt = document.getElementById("menSeletorAtivo")
    if (!lista) return
    lista.innerHTML = ""
    if (_menus.length === 0) {
      lista.innerHTML = `<div style="text-align:center;padding:20px;font-size:12px;color:var(--text-muted);">Nenhum menu salvo ainda.</div>`
    }
    _menus.forEach((m, idx) => {
      const div = document.createElement("div")
      div.className = "men-lista-item" + (idx === _editIdx ? " ativo" : "")
      div.innerHTML = `
        <i data-lucide="layout-list" style="width:15px;height:15px;color:var(--accent);flex-shrink:0;"></i>
        <span class="men-lista-item-nome">${_esc(m.nome) || "(sem nome)"}</span>
        ${m.ativo ? '<span class="men-lista-item-badge">Em uso</span>' : ""}`
      const btnDel = document.createElement("button")
      btnDel.title     = "Excluir menu"
      btnDel.innerHTML = `<i data-lucide="trash-2" style="width:13px;height:13px;"></i>`
      btnDel.style.cssText = "border:none;background:none;cursor:pointer;color:var(--text-muted);padding:2px;display:flex;align-items:center;border-radius:4px;flex-shrink:0;transition:color .12s;"
      btnDel.addEventListener("mouseover", ()=> btnDel.style.color="#ef4444")
      btnDel.addEventListener("mouseout",  ()=> btnDel.style.color="var(--text-muted)")
      btnDel.addEventListener("click", e => { e.stopPropagation(); _menExcluirInterno(idx) })
      div.appendChild(btnDel)
      div.addEventListener("click", () => _menEditarMenu(idx))
      lista.appendChild(div)
    })
    // Seletor "menu em uso"
    if (selAt) {
      const prev = selAt.value
      selAt.innerHTML = '<option value="">(padrão do sistema)</option>'
      _menus.forEach(m => {
        const op = document.createElement("option")
        op.value       = m.id
        op.textContent = (m.nome || "(sem nome)") + (m.ativo ? " — ativo" : "")
        selAt.appendChild(op)
      })
      const ativo = _menus.find(m => m.ativo)
      selAt.value = prev || (ativo ? ativo.id : "")
    }
    const _menWrap = document.getElementById("menWrap")
    if (window.lucide && _menWrap) lucide.createIcons({ nodes: [_menWrap] })
  }

  /* Carrega menu no editor */
  function _menEditarMenu(idx) {
    _editIdx = idx
    const m   = _menus[idx]
    const inp = document.getElementById("menNomeInput")
    if (inp) inp.value = m.nome || ""
    _secoes = JSON.parse(JSON.stringify(m.secoes || []))
    _renderSecoes()
    _renderBanco()
    _renderListaSalvos()
    // Preenche o select de aba inicial com o valor salvo
    _renderInicioSelect(m.inicio || "")
  }

  /* ══════════════════════════════════════════════════════════
     SELETOR DE ABA INICIAL
     Reconstrói as opções do <select id="menInicioSelect2">
     a partir das abas presentes nas seções atuais (_secoes).
     Pré-seleciona o valor salvo no menu (campo `inicio`).
  ══════════════════════════════════════════════════════════ */
  function _renderInicioSelect(valorAtual) {
    const sel = document.getElementById("menInicioSelect")
    if (!sel) return

    // Coleta todas as abas em uso nas seções, em ordem
    const todasAbas = []
    _secoes.forEach(sec => {
      (sec.itens || []).forEach(abId => {
        if (!todasAbas.includes(abId)) todasAbas.push(abId)
      })
    })

    sel.innerHTML = '<option value="">(primeira aba do menu)</option>'
    todasAbas.forEach(abId => {
      const ab  = CATALOGO.find(a => a.id === abId)
      const opt = document.createElement("option")
      opt.value       = abId
      opt.textContent = ab ? ab.label : abId
      sel.appendChild(opt)
    })

    // Restaura valor salvo (se ainda existir entre as opções)
    sel.value = todasAbas.includes(valorAtual) ? valorAtual : ""
  }

  /* Expõe para ser chamado ao arrastar/remover abas — atualiza opções sem perder seleção */
  function _sincronizarInicioSelect() {
    const sel = document.getElementById("menInicioSelect")
    _renderInicioSelect(sel ? sel.value : "")
  }

  /* ══════════════════════════════════════════════════════════
     DRAG & DROP — usando addEventListener (não inline)
  ══════════════════════════════════════════════════════════ */

  function _onDragStartBanco(e) {
    _dragData = { tipo:"banco", abId: e.currentTarget.dataset.abId }
    e.dataTransfer.effectAllowed = "copy"
    e.dataTransfer.setData("text/plain", _dragData.abId)
  }

  function _onDragStartItem(e) {
    const chip = e.currentTarget
    _dragData  = { tipo:"item", abId:chip.dataset.abId, sIdx:parseInt(chip.dataset.sIdx), iIdx:parseInt(chip.dataset.iIdx) }
    chip.classList.add("dragging")
    e.dataTransfer.effectAllowed = "move"
    e.dataTransfer.setData("text/plain", chip.dataset.abId)
  }

  function _onDragStartSecao(e, sIdx) {
    _dragSecaoIdx = sIdx
    e.dataTransfer.effectAllowed = "move"
    e.dataTransfer.setData("text/plain", String(sIdx))
  }

  function _onDropSecao(e, targetIdx) {
    e.preventDefault()
    if (_dragSecaoIdx === null || _dragSecaoIdx === targetIdx) { _dragSecaoIdx = null; return }
    const moved = _secoes.splice(_dragSecaoIdx, 1)[0]
    _secoes.splice(targetIdx, 0, moved)
    _dragSecaoIdx = null
    _renderSecoes()
    _renderBanco()
  }

  function _onDragOverBody(e, sIdx) {
    e.preventDefault(); e.stopPropagation()
    e.currentTarget.classList.add("drag-over")
    const dz = document.getElementById(`menDropZone-${sIdx}`)
    if (dz) dz.classList.add("over")
  }

  function _onDragLeaveBody(e, sIdx) {
    e.currentTarget.classList.remove("drag-over")
    const dz = document.getElementById(`menDropZone-${sIdx}`)
    if (dz) dz.classList.remove("over")
  }

  function _onDropBody(e, sIdx) {
    e.preventDefault(); e.stopPropagation()
    e.currentTarget.classList.remove("drag-over")
    const dz = document.getElementById(`menDropZone-${sIdx}`)
    if (dz) dz.classList.remove("over")
    if (!_dragData) return
    if (_dragData.tipo === "banco") {
      if (!_secoes[sIdx].itens.includes(_dragData.abId)) {
        _secoes[sIdx].itens.push(_dragData.abId)
        _renderSecoes()
        _renderBanco()
        _sincronizarInicioSelect()
      }
    } else if (_dragData.tipo === "item") {
      const { abId, sIdx:srcS, iIdx:srcI } = _dragData
      if (srcS === sIdx) {
        // Reordenação dentro da mesma seção: remove e adiciona no fim
        _secoes[sIdx].itens.splice(srcI, 1)
        _secoes[sIdx].itens.push(abId)
      } else {
        // Move entre seções diferentes
        _secoes[srcS].itens.splice(srcI, 1)
        if (!_secoes[sIdx].itens.includes(abId)) _secoes[sIdx].itens.push(abId)
      }
      _renderSecoes()
      _renderBanco()
      _sincronizarInicioSelect()
    }
    _dragData = null
  }

  /* ══════════════════════════════════════════════════════════
     AÇÕES PÚBLICAS
  ══════════════════════════════════════════════════════════ */

  window.menAdicionarSecao = function() {
    _secoes.push({ id:_uid(), nome:"Nova Seção", itens:[] })
    _renderSecoes()
    _renderBanco()
    setTimeout(() => {
      const inputs = document.querySelectorAll(".men-secao-nome-input")
      if (inputs.length) { const last = inputs[inputs.length-1]; last.select(); last.focus() }
    }, 40)
  }

  function _menRemoverSecao(sIdx) {
    _secoes.splice(sIdx, 1)
    _renderSecoes()
    _renderBanco()
    _sincronizarInicioSelect()
  }

  function _menRemoverItem(sIdx, iIdx) {
    if (_secoes[sIdx]) _secoes[sIdx].itens.splice(iIdx, 1)
    _renderSecoes()
    _renderBanco()
    _sincronizarInicioSelect()
  }

  function _menExcluirInterno(idx) {
    if (!confirm(`Excluir o menu "${_menus[idx]?.nome || ""}"?`)) return
    _menus.splice(idx, 1)
    if (_editIdx === idx) {
      _editIdx = null; _secoes = []
      const inp = document.getElementById("menNomeInput"); if (inp) inp.value = ""
      _renderSecoes(); _renderBanco()
    } else if (_editIdx !== null && _editIdx > idx) {
      _editIdx--
    }
    _renderListaSalvos()
    _gravarMenusComFeedback()
  }

  window.menNovo = function() {
    _editIdx = null; _secoes = []
    const inp = document.getElementById("menNomeInput")
    if (inp) { inp.value = ""; inp.focus() }
    _renderSecoes(); _renderBanco(); _renderListaSalvos()
    _renderInicioSelect("")
  }

  window.menSalvar = async function() {
    const nome  = (document.getElementById("menNomeInput")?.value || "").trim()
    const inicio = document.getElementById("menInicioSelect")?.value || ""
    if (!nome) {
      _status("Informe um nome para o menu.", "erro")
      document.getElementById("menNomeInput")?.focus()
      return
    }
    // Captura nomes actuais dos inputs antes de fazer clone
    document.querySelectorAll(".men-secao-nome-input").forEach(inp => {
      const si = parseInt(inp.dataset.sIdx)
      if (!isNaN(si) && _secoes[si]) _secoes[si].nome = inp.value
    })
    const secoesCopy = JSON.parse(JSON.stringify(_secoes))
    if (_editIdx !== null && _menus[_editIdx]) {
      _menus[_editIdx].nome   = nome
      _menus[_editIdx].secoes = secoesCopy
      _menus[_editIdx].inicio = inicio
    } else {
      _menus.push({ id:_uid(), nome, ativo:false, inicio, secoes:secoesCopy })
      _editIdx = _menus.length - 1
    }
    _renderListaSalvos()
    await _gravarMenusComFeedback()
  }

  window.menDefinirAtivo = async function() {
    const id = document.getElementById("menSeletorAtivo")?.value || ""
    _menus.forEach(m => { m.ativo = (m.id === id) })
    _renderListaSalvos()
    await _gravarMenusComFeedback()
  }

  async function _gravarMenusComFeedback() {
    const btn = document.getElementById("menBtnSalvar")
    if (btn) btn.disabled = true
    _status("Salvando...", "info")
    try {
      const res = await _gravarMenus(_menus)
      if (res.aviso) {
        // Salvou localmente mas não no servidor — aviso em amarelo
        _status("Aviso: " + res.aviso, "aviso")
        setTimeout(() => _status("", ""), 7000)
      } else if (res.remoto) {
        // Salvou no servidor com sucesso
        _status("Menus salvos na planilha PCA_CONFIG.", "ok")
        setTimeout(() => _status("", ""), 3500)
      } else {
        _status("Salvo localmente.", "info")
        setTimeout(() => _status("", ""), 3000)
      }
    } catch(e) {
      _status("Erro ao salvar: " + e.message, "erro")
    } finally {
      if (btn) btn.disabled = false
    }
  }

  /* Carregamento:
     1. Tenta localStorage imediatamente (sem rede, instantâneo)
     2. Se CONFIG disponível, carrega do servidor e substitui
     3. Se CONFIG não disponível, usa localStorage silenciosamente */
  window.menCarregar = async function() {
    const temConfig = !!(  (typeof CONFIG_SHEET_ID !== "undefined" ? CONFIG_SHEET_ID : "")
             && (typeof GS_API_KEY      !== "undefined" ? GS_API_KEY      : ""))
    if (_carregado && temConfig) {
      _renderListaSalvos()
      if (_secoes.length === 0 && _menus.length === 0) _renderSecoes()
      return
    }
    // Passo 1: localStorage — instantâneo, sem rede
    if (!_carregado) {
      try {
        const raw = localStorage.getItem("pca-menus")
        if (raw) {
          const parsed = JSON.parse(raw)
          if (Array.isArray(parsed)) _menus = parsed
        }
      } catch(_) {}
    }
    _status("", "")
    _renderBanco()
    if (!temConfig) {
      // Sem config: mostra o que há no localStorage, sem erro
      _renderListaSalvos()
      if (_menus.length > 0) {
        _menEditarMenu(0)
        // Aplica menu ativo mesmo sem config (dados do localStorage)
        const _mAtivoLS = _menus.find(m => m.ativo)
        if (_mAtivoLS && typeof window.menAplicarNaSidebar === "function") {
          window.menAplicarNaSidebar(_mAtivoLS.secoes || [], _mAtivoLS.inicio || "")
        }
      } else {
        _renderSecoes()
      }
      return
    }
    _status("Carregando menus...", "info")
    try {
      _menus     = await _lerMenus()
      _carregado = true
      // Persiste em localStorage para uso offline / próximo boot
      try { localStorage.setItem("pca-menus", JSON.stringify(_menus)) } catch(_) {}
      _status("", "")
      _renderListaSalvos()
      _renderBanco()
      if (_menus.length > 0) _menEditarMenu(0)
      else _renderSecoes()
      // Aplica o menu ativo na sidebar (se houver)
      const _mAtivo = _menus.find(m => m.ativo)
      if (_mAtivo && typeof window.menAplicarNaSidebar === "function") {
        window.menAplicarNaSidebar(_mAtivo.secoes || [], _mAtivo.inicio || "")
      }
    } catch(e) {
      _status("Erro ao carregar: " + e.message, "erro")
      _renderBanco()
      _renderSecoes()
    }
  }

  /* Expõe globais usados via onclick inline (legado) */
  window._menDragOverBody   = (e,s) => _onDragOverBody(e,s)
  window._menDragLeaveBody  = (e,s) => _onDragLeaveBody(e,s)
  window._menDropBody       = (e,s) => _onDropBody(e,s)
  window._menDragStartSecao = (e,s) => _onDragStartSecao(e,s)
  window._menDragOverSecao  = e     => e.preventDefault()
  window._menDropSecao      = (e,s) => _onDropSecao(e,s)
  window._menDragEndSecao   = ()    => { _dragSecaoIdx = null }
  window._menRemoverSecao   = s     => _menRemoverSecao(s)
  window._menRemoverItem    = (s,i) => _menRemoverItem(s,i)
  window._menExcluir        = i     => _menExcluirInterno(i)

  /* Expõe a lista interna para que menAplicarNaSidebar possa
     consultar o menu ativo sem precisar de parâmetro */
  Object.defineProperty(window, "_menListaAtual", {
    get: () => _menus,
    configurable: true,
  })

  /* Aplica menu ativo na sidebar logo após salvar/definir ativo */
  function _sincronizarSidebar() {
    const ativo = _menus.find(m => m.ativo)
    if (typeof window.menAplicarNaSidebar === "function" && ativo) {
      window.menAplicarNaSidebar(ativo.secoes || [], ativo.inicio || "")
    }
  }

  /* Intercepta menDefinirAtivo e menSalvar para re-aplicar a sidebar
     quando o usuário muda o menu ativo */
  const _menDefinirAtivoOriginal = window.menDefinirAtivo
  window.menDefinirAtivo = async function() {
    await _menDefinirAtivoOriginal()
    _sincronizarSidebar()
  }

})() // fim MÓDULO MENUS
/* ══════════════════════════════════════════════════════════════
   APLICADOR DE MENU NA SIDEBAR
   Reconstrói a sidebar de configurações a partir de um menu
   salvo (array de seções). Se não houver menu ativo ou ocorrer
   qualquer erro, a sidebar padrão permanece intacta.
══════════════════════════════════════════════════════════════ */
;(function() {
  'use strict'

  /* Dicionário completo de todos os itens de menu possíveis.
     Cada entrada define exatamente como o botão deve ser renderizado,
     preservando ícone, cor e label originais. */
  const _ITENS = {
    "sheets":         { label:"Google Sheets",   icon:"sheet",        cor:null,      extra:"" },
    "api":            { label:"Chave de API",    icon:"key",          cor:null,      extra:"" },
    "ia-copilot":     { label:"IA Copilot",      icon:"sparkles",     cor:"#7c3aed", gradiente:"rgba(67,97,238,.12),rgba(124,58,237,.06)" },
    "primeiro":       { label:"Primeiro Acesso", icon:"rocket",       cor:"#059669", gradiente:"rgba(16,185,129,.12),rgba(16,185,129,.05)" },
    "drive-sync":     { label:"Sync com Drive",  icon:"refresh-cw",   cor:null,      extra:"" },
    "pcas":           { label:"Gerenciar PCAs",  icon:"layers",       cor:"#4361ee", gradiente:"rgba(67,97,238,.12),rgba(67,97,238,.05)" },
    "reparticoes":    { label:"Repartições",     icon:"building-2",   cor:"#7c3aed", gradiente:"rgba(139,92,246,.12),rgba(139,92,246,.05)" },
    "usuarios":       { label:"Usuários",        icon:"users",        cor:"#0ea5e9", gradiente:"rgba(14,165,233,.12),rgba(14,165,233,.05)" },
    "pdf-config":     { label:"Gerar PCA",       icon:"file-text",    cor:"#dc2626", gradiente:"rgba(239,68,68,.10),rgba(239,68,68,.04)" },
    "aparencia":      { label:"Aparência",       icon:"palette",      cor:null,      extra:"" },
    "sobre":          { label:"Sobre",           icon:"info",         cor:null,      extra:"" },
    "historico":      { label:"Histórico",       icon:"activity",     cor:"#6366f1", gradiente:"rgba(99,102,241,.10),rgba(99,102,241,.04)" },
    "aprovacao":      { label:"Aprovação",       icon:"check-square", cor:"#ea580c", gradiente:"rgba(234,88,12,.10),rgba(234,88,12,.04)" },
    "adicionar-itens":{ label:"Adicionar Item",  icon:"plus-circle",  cor:"#059669", gradiente:"rgba(16,185,129,.10),rgba(16,185,129,.04)" },
    "editar-itens":   { label:"Editar Itens",    icon:"edit-3",       cor:"#d97706", gradiente:"rgba(245,158,11,.10),rgba(245,158,11,.04)" },
    "excluir-itens":  { label:"Excluir Itens",   icon:"trash-2",      cor:"#dc2626", gradiente:"rgba(239,68,68,.10),rgba(239,68,68,.04)" },
    "declaracao-pca": { label:"Declaracao PCA",  icon:"file-badge",   cor:"#059669", gradiente:"rgba(16,185,129,.10),rgba(16,185,129,.04)" },
    "faq":            { label:"FAQ",             icon:"help-circle",  cor:"#ea580c", gradiente:"rgba(234,88,12,.10),rgba(234,88,12,.04)" },
  }

  /* Gera o HTML de um botão de nav idêntico ao original */
  function _btnHTML(id) {
    const cfg = _ITENS[id]
    if (!cfg) return ""
    const styleExtra = cfg.gradiente && cfg.cor
      ? `background:linear-gradient(135deg,${cfg.gradiente});color:${cfg.cor};font-weight:700;`
      : ""
    // Caso especial: aprovação tem badge interno
    const inner = id === "aprovacao"
      ? `<i data-lucide="${cfg.icon}" style="width:15px;height:15px;flex-shrink:0;"></i><span>${cfg.label} <span id="aprovBadgeNavMobile" style="display:none;background:#ea580c;color:#fff;border-radius:99px;font-size:10px;padding:1px 6px;margin-left:4px;font-weight:800;"></span></span>`
      : `<i data-lucide="${cfg.icon}" style="width:15px;height:15px;flex-shrink:0;"></i><span>${cfg.label}</span>`
    return `<button class="cfg-nav-item" id="cfgNav-${id}" onclick="cfgMostrarSecao('${id}')" style="${styleExtra}">${inner}</button>`
  }

  /* Label de seção (separador) */
  function _secLabel(nome, first) {
    const pt = first ? "4px 12px 8px" : "16px 12px 8px"
    return `<div style="font-size:10px;font-weight:700;letter-spacing:1.2px;text-transform:uppercase;color:var(--text-muted);padding:${pt};">${nome}</div>`
  }

  /**
   * window.menAplicarNaSidebar(secoes, inicioId)
   * secoes  : [{ id, nome, itens:[abaId,...] }, ...]
   * inicioId: id da aba que deve ser aberta automaticamente (campo `inicio` do menu).
   *           Se vazio/inválido, abre a primeira aba encontrada.
   * Reconstrói a sidebar e navega para a aba inicial definida.
   */
  window.menAplicarNaSidebar = function(secoes, inicioId) {
    const sidebar = document.getElementById("cfgSidebar")
    if (!sidebar || !Array.isArray(secoes) || secoes.length === 0) return

    let html         = ""
    let firstItemId  = null
    const todosIds   = []

    secoes.forEach((sec, i) => {
      // Filtra itens inválidos (ids que não existem no catálogo)
      const itensValidos = (sec.itens || []).filter(id => !!_ITENS[id])
      if (itensValidos.length === 0) return   // seção vazia → omite

      html += _secLabel(sec.nome || "Seção", i === 0)
      itensValidos.forEach(id => {
        if (!firstItemId) firstItemId = id
        todosIds.push(id)
        html += _btnHTML(id)
      })
    })

    if (!html) return  // nenhum item válido → não altera sidebar

    sidebar.innerHTML = html
    if (window.lucide) lucide.createIcons({ nodes: [sidebar] })

    // Determina qual aba abrir: campo `inicio` (se válido) ou a primeira
    const abaAlvo = (inicioId && todosIds.includes(inicioId)) ? inicioId : firstItemId
    if (abaAlvo) {
      // Abre a seção (conteúdo) e marca o botão como ativo
      if (typeof cfgMostrarSecao === "function") {
        cfgMostrarSecao(abaAlvo)
      } else {
        // Fallback: só marca visualmente se cfgMostrarSecao ainda não estiver disponível
        const btn = document.getElementById("cfgNav-" + abaAlvo)
        if (btn) btn.classList.add("active")
      }
    }
  }

  /**
   * window.menGetMenuAtivo()
   * Retorna o menu marcado como ativo, ou null.
   * Exposto para que o bootstrap possa chamar após menCarregar.
   */
  window.menGetMenuAtivo = function() {
    // Acessa o estado interno via menCarregar que já populou _menus
    // A lista de menus é exposta pelo módulo principal via window._menListaAtual
    const lista = window._menListaAtual
    if (!Array.isArray(lista)) return null
    return lista.find(m => m.ativo) || null
  }

})()



/* ─── Preview em tempo real do título ─────────────────── */
function aparTituloPreview(val) {
  const hint  = document.getElementById("aparTituloHint")
  const texto = document.getElementById("aparTituloHintTexto")
  const atual = document.getElementById("pageTitle")?.textContent || ""
  if (!hint || !texto) return
  if (val && val.trim() !== atual) {
    texto.textContent = val.trim(); hint.style.display = ""
  } else {
    hint.style.display = "none"
  }
}

/* ─── Salvar apenas a pasta ───────────────────────────── */
async function aparSalvarPasta() {
  try {
    // _aparSalvarNoDrive lê o campo aparPastaId diretamente e atualiza _APAR.pastaId
    await _aparSalvarNoDrive({})
    mostrarToast("Pasta de armazenamento salva!", "ok")
  } catch(e) {
    mostrarToast("Erro ao salvar pasta: " + e.message, "erro")
  }
}

/* ─── Salvar legenda/título ───────────────────────────── */
async function aparSalvarTitulo() {
  const titulo = (document.getElementById("aparTitulo")?.value || "").trim()
  if (!titulo) { mostrarToast("Digite uma legenda válida.", "warn"); return }
  const btn = document.getElementById("aparBtnSalvarTitulo")
  if (btn) { btn.disabled = true; btn.textContent = "Salvando..." }
  _aparStatus("aparTituloStatus", "Salvando...", "info")
  try {
    // _aparSalvarNoDrive já atualiza _APAR e chama _aparSalvarLocal()
    await _aparSalvarNoDrive({ titulo })
    const el = document.getElementById("pageTitle"); if (el) el.textContent = titulo
    const hint = document.getElementById("aparTituloHint"); if (hint) hint.style.display = "none"
    _aparStatus("aparTituloStatus", "Legenda salva!", "ok")
    mostrarToast("Legenda salva com sucesso!", "ok")
  } catch(e) {
    _aparStatus("aparTituloStatus", "Erro: " + e.message, "err")
    mostrarToast("Erro ao salvar legenda: " + e.message, "erro")
  } finally {
    if (btn) { btn.disabled = false; btn.textContent = "Salvar Legenda" }
  }
}

/* ─── Selecionar + comprimir logo ─────────────────────── */
async function aparSelecionarLogo(event) {
  const file = event.target.files[0]; if (!file) return
  event.target.value = ""  // permite re-selecionar o mesmo arquivo
  _aparStatus("aparLogoInfo", "Comprimindo imagem...", "info")
  _aparStatus("aparLogoStatus", null)
  try {
    const raw        = await _aparLerArquivo(file)
    const compressed = await _aparComprimir(raw, 96, 0.92)
    _aparLogoPendente = compressed
    const kb = Math.round(compressed.length * 0.75 / 1024)
    _aparStatus("aparLogoInfo", `<i data-lucide="check-circle" style="width:14px;height:14px;flex-shrink:0;"></i> Imagem pronta — ${kb} KB (máx. 96×96 px)`, "ok")
    _aparMostrarImagem("logo", compressed, true)  // pendente=true → mostra botão Salvar
  } catch(e) {
    _aparStatus("aparLogoInfo", "" + e.message, "err")
    _aparLogoPendente = null
  }
}

/* ─── Salvar logo ─────────────────────────────────────── */
async function aparSalvarLogo() {
  if (!_aparLogoPendente) { mostrarToast("Selecione uma imagem primeiro.", "warn"); return }
  _aparStatus("aparLogoStatus", "Salvando no Drive...", "info")
  const btn = document.getElementById("aparBtnSalvarLogo")
  if (btn) { btn.disabled = true; btn.textContent = "Salvando..." }
  try {
    await _aparSalvarNoDrive({ ..._APAR, logo: _aparLogoPendente })
    _APAR.logo = _aparLogoPendente
    _aparLogoPendente = null
    const img = document.getElementById("headerLogoImg"); if (img) { img.src = _APAR.logo; const _ml=document.getElementById("menuLogoImg"); if(_ml) _ml.src=img.src }
    _aparMostrarImagem("logo", _APAR.logo, false)  // pendente=false → mostra botão Remover
    _aparStatus("aparLogoStatus", "Logo salva no Drive!", "ok")
    mostrarToast("Logo salva com sucesso!", "ok")
  } catch(e) {
    _aparStatus("aparLogoStatus", "Erro: " + e.message, "err")
    mostrarToast("Erro ao salvar logo.", "erro")
    if (btn) { btn.disabled = false; btn.textContent = "Salvar Logo" }
  }
}

/* ─── Remover logo ────────────────────────────────────── */
async function aparRemoverLogo() {
  if (!confirm("Remover a logo personalizada?")) return
  try {
    await _aparSalvarNoDrive({ ..._APAR, logo: null })
    _APAR.logo = null; _aparLogoPendente = null
    const img = document.getElementById("headerLogoImg"); if (img) img.src = _LOGO_ORIGINAL_SRC
    _aparMostrarImagem("logo", null)
    _aparStatus("aparLogoInfo",   null)
    _aparStatus("aparLogoStatus", null)
    mostrarToast("Logo removida.", "ok")
  } catch(e) { mostrarToast("Erro: " + e.message, "erro") }
}

/* ─── Selecionar + comprimir favicon ─────────────────── */
async function aparSelecionarFavicon(event) {
  const file = event.target.files[0]; if (!file) return
  event.target.value = ""
  _aparStatus("aparFavInfo", "Comprimindo ícone...", "info")
  _aparStatus("aparFavStatus", null)
  try {
    const raw        = await _aparLerArquivo(file)
    const compressed = await _aparComprimir(raw, 32, 0.95)
    _aparFaviconPendente = compressed
    const kb = Math.round(compressed.length * 0.75 / 1024)
    _aparStatus("aparFavInfo", `<i data-lucide="check-circle" style="width:14px;height:14px;flex-shrink:0;"></i> Ícone pronto — ${kb} KB (32×32 px)`, "ok")
    _aparMostrarImagem("fav", compressed, true)
  } catch(e) {
    _aparStatus("aparFavInfo", "" + e.message, "err")
    _aparFaviconPendente = null
  }
}

/* ─── Salvar favicon ──────────────────────────────────── */
async function aparSalvarFavicon() {
  if (!_aparFaviconPendente) { mostrarToast("Selecione um ícone primeiro.", "warn"); return }
  _aparStatus("aparFavStatus", "Salvando no Drive...", "info")
  const btn = document.getElementById("aparBtnSalvarFav")
  if (btn) { btn.disabled = true; btn.textContent = "Salvando..." }
  try {
    await _aparSalvarNoDrive({ ..._APAR, favicon: _aparFaviconPendente })
    _APAR.favicon = _aparFaviconPendente
    _aparFaviconPendente = null
    _aparAplicarFavicon(_APAR.favicon)
    _aparMostrarImagem("fav", _APAR.favicon, false)
    _aparStatus("aparFavStatus", "Favicon salvo no Drive!", "ok")
    mostrarToast("Favicon salvo com sucesso!", "ok")
  } catch(e) {
    _aparStatus("aparFavStatus", "Erro: " + e.message, "err")
    mostrarToast("Erro ao salvar favicon.", "erro")
    if (btn) { btn.disabled = false; btn.textContent = "Salvar Favicon" }
  }
}

/* ─── Remover favicon ─────────────────────────────────── */
async function aparRemoverFavicon() {
  if (!confirm("Remover o favicon personalizado?")) return
  try {
    await _aparSalvarNoDrive({ ..._APAR, favicon: null })
    _APAR.favicon = null; _aparFaviconPendente = null
    const el = document.getElementById("pageFavicon"); if (el) el.href = _LOGO_ORIGINAL_SRC
    _aparMostrarImagem("fav", null)
    _aparStatus("aparFavInfo",   null)
    _aparStatus("aparFavStatus", null)
    mostrarToast("Favicon removido.", "ok")
  } catch(e) { mostrarToast("Erro: " + e.message, "erro") }
}

/* ─── Restaurar todos os padrões ─────────────────────── */
async function aparRestaurarPadroes() {
  if (!confirm("Restaurar todos os padrões?\nLogo, favicon e legenda personalizados serão removidos.")) return
  try {
    await _aparSalvarNoDrive({ logo:null, favicon:null, titulo:null, pastaId:null })
    _aparLogoPendente = null; _aparFaviconPendente = null
    localStorage.removeItem("pca-aparencia")
    // DOM
    const t = document.getElementById("pageTitle"); if (t) t.textContent = "PCA - Rio Verde"
    const inp = document.getElementById("aparTitulo"); if (inp) { inp.value = "PCA - Rio Verde"; aparTituloPreview("") }
    const img = document.getElementById("headerLogoImg"); if (img) img.src = _LOGO_ORIGINAL_SRC
    const _mlRestore = document.getElementById("menuLogoImg"); if (_mlRestore) _mlRestore.src = _LOGO_ORIGINAL_SRC
    const fav = document.getElementById("pageFavicon"); if (fav) fav.href = _LOGO_ORIGINAL_SRC
    _aparMostrarImagem("logo", null); _aparMostrarImagem("fav", null)
    _aparStatus("aparLogoInfo",   null); _aparStatus("aparLogoStatus", null)
    _aparStatus("aparFavInfo",    null); _aparStatus("aparFavStatus",  null)
    _aparStatus("aparTituloStatus", null)
    mostrarToast("Padrões restaurados.", "ok")
  } catch(e) { mostrarToast("Erro ao restaurar: " + e.message, "erro") }
}

/* ══════════════════════════════════════════════════
   ABAS
══════════════════════════════════════════════════ */
function mudarAba(aba) {
  const isDash = aba === "dashboard"
  document.getElementById("conteudoDashboard").style.display  = isDash ? "" : "none"
  document.getElementById("conteudoDocumentos").style.display = isDash ? "none" : ""
  document.getElementById("tabDashboard").classList.toggle("active",   isDash)
  document.getElementById("tabDocumentos").classList.toggle("active",  !isDash)
  if (!isDash && !window._docsJaCarregou) {
    document.getElementById("driveFolderId").value = _DRIVE_FOLDER
    buscarDocumentos()
  }
}

/* ══════════════════════════════════════════════════
   DOCUMENTOS — GOOGLE DRIVE
══════════════════════════════════════════════════ */
let _todosDocumentos = []

function _docsSetEstado(estado) {
  // estados: "loading" | "erro" | "vazio" | "grid" | "oculto"
  document.getElementById("docsLoading").style.display    = estado === "loading" ? "" : "none"
  document.getElementById("docsErro").style.display       = estado === "erro"    ? "" : "none"
  document.getElementById("docsVazio").style.display      = estado === "vazio"   ? "" : "none"
  document.getElementById("docsGrid").style.display       = estado === "grid"    ? "" : "none"
  document.getElementById("docsSearchBar").style.display  = estado === "grid"    ? "" : "none"
}

async function buscarDocumentos() {
  const folderId = document.getElementById("driveFolderId").value.trim()
  if (!folderId) {
    mostrarToast("Cole o ID da pasta do Google Drive.", "warn")
    return
  }
  localStorage.setItem("pca-drive-folder", folderId)
  window._docsJaCarregou = true
  _docsSetEstado("loading")
  document.getElementById("docsBusca").value = ""

  try {
    // Busca arquivos PDF na pasta usando Drive API v3
    const q      = encodeURIComponent(`'${folderId}' in parents and mimeType='application/pdf' and trashed=false`)
    const fields  = encodeURIComponent("files(id,name,size,modifiedTime,webViewLink,webContentLink)")
    const url    = `https://www.googleapis.com/drive/v3/files?q=${q}&fields=${fields}&orderBy=name&pageSize=100&key=${GS_API_KEY}`

    const resp = await fetch(url)
    if (!resp.ok) {
      const err = await resp.json().catch(() => ({}))
      throw new Error(err?.error?.message || `HTTP ${resp.status}`)
    }
    const data = await resp.json()

    if (!data.files || data.files.length === 0) {
      _todosDocumentos = []
      _docsSetEstado("vazio")
      return
    }

    _todosDocumentos = data.files
    _renderizarDocs(_todosDocumentos)
    _docsSetEstado("grid")
    mostrarToast(`${data.files.length} documento(s) encontrado(s)!`)

  } catch(e) {
    _docsSetEstado("erro")
    document.getElementById("docsErroMsg").textContent = e.message || "Erro desconhecido."
    console.error("Drive API:", e)
  }
}

function filtrarDocs() {
  const q = document.getElementById("docsBusca").value.toLowerCase().trim()
  const filtrados = q
    ? _todosDocumentos.filter(f => f.name.toLowerCase().includes(q))
    : _todosDocumentos
  _renderizarDocs(filtrados)
}

function _renderizarDocs(arquivos) {
  const grid  = document.getElementById("docsGrid")
  const count = document.getElementById("docsCount")
  count.textContent = `${arquivos.length} documento${arquivos.length !== 1 ? "s" : ""}`

  if (arquivos.length === 0) {
    grid.innerHTML = `
      <div style="grid-column:1/-1;display:flex;flex-direction:column;align-items:center;gap:10px;padding:48px 20px;color:var(--text-muted);text-align:center;">
        <div style="width:52px;height:52px;background:var(--surface2);border-radius:14px;display:flex;align-items:center;justify-content:center;">
          <i data-lucide="search-x" style="width:22px;height:22px;"></i>
        </div>
        <p style="font-weight:600;color:var(--text);margin:0;">Nenhum documento encontrado</p>
        <p style="font-size:12px;margin:0;">Tente outros termos de busca.</p>
      </div>`
    if (typeof lucide !== 'undefined') lucide.createIcons({ nodes: [grid] })
    return
  }

  grid.innerHTML = arquivos.map(f => {
    const nome    = f.name.replace(/\.pdf$/i, "")
    const tamanho = f.size ? _formatarTamanho(parseInt(f.size)) : "—"
    const data    = f.modifiedTime
      ? new Date(f.modifiedTime).toLocaleDateString("pt-BR", { day:"2-digit", month:"short", year:"numeric" })
      : "—"
    const viewUrl = `https://drive.google.com/file/d/${f.id}/view`
    const dlUrl   = `https://drive.google.com/uc?export=download&id=${f.id}`

    return `
    <div class="doc-card">
      <div class="doc-card-top"></div>
      <div class="doc-card-body">
        <div class="doc-card-title-row">
          <div class="doc-card-icon-wrap">
            <i data-lucide="file-text" style="width:20px;height:20px;"></i>
          </div>
          <div class="doc-card-title-col">
            <p class="doc-card-title" title="${f.name}">${nome}</p>
            <div class="doc-card-meta">
              <span class="doc-card-meta-item">
                <i data-lucide="calendar" style="width:11px;height:11px;"></i>
                ${data}
              </span>
              <span class="doc-card-meta-item">
                <i data-lucide="hard-drive" style="width:11px;height:11px;"></i>
                ${tamanho}
              </span>
            </div>
          </div>
        </div>
      </div>
      <div class="doc-card-divider"></div>
      <div class="doc-card-actions">
        <a href="${viewUrl}" target="_blank" class="doc-btn">
          <i data-lucide="eye" style="width:13px;height:13px;"></i>
          Visualizar
        </a>
        <a href="${dlUrl}" target="_blank" download class="doc-btn doc-btn-primary">
          <i data-lucide="download" style="width:13px;height:13px;"></i>
          Baixar
        </a>
      </div>
    </div>`
  }).join("")

  // Inicializa ícones Lucide nos cards recém-criados
  if (typeof lucide !== 'undefined') lucide.createIcons({ nodes: [grid] })
}

function _formatarTamanho(bytes) {
  if (bytes >= 1048576) return (bytes / 1048576).toFixed(1) + " MB"
  if (bytes >= 1024)    return (bytes / 1024).toFixed(0) + " KB"
  return bytes + " B"
}

/* ── Menu Sanduíche ── */
/* ── Safari: barra sempre transparente ─────────────────────────
   O elemento meta é cacheado uma vez — evita percorrer o DOM a
   cada evento de scroll. passive:true garante zero impacto no
   thread de composição.                                         */
const _themeColorMeta = document.querySelector('meta[name="theme-color"]')
function _syncThemeColor() {
  if (_themeColorMeta) _themeColorMeta.content = 'transparent'
}
window.addEventListener('scroll',    _syncThemeColor, { passive: true })
window.addEventListener('touchmove', _syncThemeColor, { passive: true })
document.addEventListener('DOMContentLoaded', _syncThemeColor)

function abrirMenu() {
  document.getElementById("sideMenu").classList.add("open")
  document.getElementById("menuOverlay").classList.add("open")
  document.getElementById("hamburgerBtn").classList.add("open")
  document.body.style.overflow = "hidden"
  _syncThemeColor()
  if (typeof lucide !== "undefined") lucide.createIcons({ nodes: [document.getElementById("sideMenu")] })
}
function fecharMenu() {
  document.getElementById("sideMenu").classList.remove("open")
  document.getElementById("menuOverlay").classList.remove("open")
  document.getElementById("hamburgerBtn").classList.remove("open")
  document.body.style.overflow = ""
  _syncThemeColor()
}

/* ══════════════════════════════════════════════════════════════
   MÓDULO DE GESTO SWIPE — menu lateral (mobile only)
   Abre o sideMenu arrastando da borda esquerda para a direita.
   Fecha arrastando o menu aberto para a esquerda.
   Não interfere em desktops (largura > 900px).
══════════════════════════════════════════════════════════════ */
;(function _swipeMenuInit() {

  var MENU_W       = 260   // largura do drawer (px)
  var EDGE_ZONE    = 56    // zona sensível na borda esquerda (px)
  var OPEN_THRESH  = 80    // distância mínima para confirmar abertura (px)
  var CLOSE_THRESH = 60    // distância mínima para confirmar fechamento (px)
  var VELOCITY_MIN = 0.3   // velocidade mínima px/ms para aceitar swipe rápido

  var _touching  = false
  var _startX    = 0
  var _startY    = 0
  var _startTime = 0
  var _dragging  = false

  function _menu()    { return document.getElementById("sideMenu") }
  function _overlay() { return document.getElementById("menuOverlay") }

  // Remove/restaura transition CSS para que o menu acompanhe o dedo sem delay
  function _setDragging(on) {
    var m = _menu(), ov = _overlay()
    if (m)  m.style.transition  = on ? "none" : ""
    if (ov) ov.style.transition = on ? "none" : ""
  }

  // Posiciona o menu durante o arraste (0 = totalmente aberto, -MENU_W = fechado)
  function _setPos(x) {
    var m = _menu(), ov = _overlay()
    var clamped = Math.max(-MENU_W, Math.min(0, x))
    if (m)  m.style.transform = "translateX(" + clamped + "px)"
    if (ov) {
      var ratio = 1 - (-clamped / MENU_W)
      ov.style.opacity     = (ratio * 0.35).toString()
      ov.style.pointerEvents = ratio > 0.02 ? "all" : "none"
    }
  }

  // Decide abrir ou fechar ao soltar o dedo
  function _release(dx, elapsed) {
    _setDragging(false)
    var m = _menu()
    if (!m) return
    var isOpen    = m.classList.contains("open")
    var velocity  = Math.abs(dx) / Math.max(elapsed, 1)
    var fastSwipe = velocity >= VELOCITY_MIN

    if (!isOpen) {
      if (dx >= OPEN_THRESH || (fastSwipe && dx > 20)) {
        abrirMenu()
      }
      m.style.transform = ""
      var ov = _overlay()
      if (ov) { ov.style.opacity = ""; ov.style.pointerEvents = "" }
    } else {
      if (dx <= -CLOSE_THRESH || (fastSwipe && dx < -20)) {
        fecharMenu()
      }
      m.style.transform = ""
    }
  }

  document.addEventListener("touchstart", function(e) {
    if (window.innerWidth > 900 || e.touches.length !== 1) return
    var touch  = e.touches[0]
    var m      = _menu()
    if (!m) return
    var isOpen = m.classList.contains("open")
    // Para abrir: só ativa na zona de borda esquerda
    if (!isOpen && touch.clientX > EDGE_ZONE) return
    _touching  = true
    _dragging  = false
    _startX    = touch.clientX
    _startY    = touch.clientY
    _startTime = Date.now()
  }, { passive: true })

  document.addEventListener("touchmove", function(e) {
    if (!_touching) return
    var touch = e.touches[0]
    var dx = touch.clientX - _startX
    var dy = touch.clientY - _startY
    var m  = _menu()
    if (!m) return
    var isOpen = m.classList.contains("open")

    // Cancela se gesto for predominantemente vertical (scroll da página)
    if (!_dragging && Math.abs(dy) > Math.abs(dx) + 5) {
      _touching = false; return
    }
    // Aguarda deslocamento mínimo antes de assumir controle
    if (!_dragging && Math.abs(dx) < 6) return
    _dragging = true

    if (!isOpen && dx > 0) {
      _setDragging(true)
      _setPos(-MENU_W + dx)
      e.preventDefault()
    } else if (isOpen && dx < 0) {
      _setDragging(true)
      _setPos(dx)
      e.preventDefault()
    }
  }, { passive: false })

  document.addEventListener("touchend", function(e) {
    if (!_touching) return
    _touching = false
    if (!_dragging) return
    _dragging = false
    var touch   = e.changedTouches[0]
    var dx      = touch.clientX - _startX
    var elapsed = Date.now() - _startTime
    _release(dx, elapsed)
  }, { passive: true })

  document.addEventListener("touchcancel", function() {
    if (!_touching && !_dragging) return
    _touching = false; _dragging = false
    _setDragging(false)
    var m = _menu(), ov = _overlay()
    if (m)  m.style.transform = ""
    if (ov) { ov.style.opacity = ""; ov.style.pointerEvents = "" }
  }, { passive: true })

})()
/* ── fim módulo swipe ── */
function _scrollToEl(el) {
  if (!el) return
  const headerH = document.querySelector("header")?.offsetHeight || 64
  const offset  = 16 // espaço extra acima do título
  const top     = el.getBoundingClientRect().top + window.scrollY - headerH - offset
  window.scrollTo({ top, behavior: "smooth" })
}
function scrollToSection(id) {
  _scrollToEl(document.getElementById(id))
}
function scrollToSectionByText(text) {
  // Busca em .section-title E .ci-banner-title (banner moderno)
  const headers = document.querySelectorAll(".section-title, .ci-banner-title")
  for (const h of headers) {
    if (h.textContent.includes(text)) {
      _scrollToEl(h.closest(".ci-banner") || h.closest(".section-header") || h)
      return
    }
  }
}

/* ── Sincronização automática ao carregar a página ── */
/* =====================================================
CONFIGURAÇÕES DO SISTEMA
===================================================== */
// ── Sidebar de configurações: toggle mobile ──────────────────────────────
function cfgToggleSidebar() {
  const sidebar  = document.getElementById('cfgSidebar')
  const overlay  = document.getElementById('cfgSidebarOverlay')
  const isOpen   = sidebar && sidebar.classList.contains('cfg-sidebar-open')
  if (!sidebar) return
  if (isOpen) {
    sidebar.classList.remove('cfg-sidebar-open')
    if (overlay) { overlay.classList.remove('open') }
  } else {
    sidebar.classList.add('cfg-sidebar-open')
    if (overlay) { overlay.classList.add('open') }
  }
}

// Ao navegar para uma seção no mobile, fecha a sidebar automaticamente
const _cfgMostrarSecaoOrigResponsive = typeof cfgMostrarSecao !== 'undefined' ? cfgMostrarSecao : null
function cfgMostrarSecaoWrapper(id) {
  if (_cfgMostrarSecaoOrigResponsive) _cfgMostrarSecaoOrigResponsive(id)
  // Fecha sidebar no mobile após seleção
  if (window.innerWidth < 768) {
    const sidebar = document.getElementById('cfgSidebar')
    const overlay = document.getElementById('cfgSidebarOverlay')
    if (sidebar) sidebar.classList.remove('cfg-sidebar-open')
    if (overlay) overlay.classList.remove('open')
  }
}

function abrirConfiguracoes() {
  fecharMenu()
  // Verifica sessão: se não autenticado, exibe banner de login e aguarda
  if (typeof window.loginGetSessao === "function" && !window.loginGetSessao()) {
    if (typeof window.loginAbrirBanner === "function") window.loginAbrirBanner()
    return
  }
  _abrirConfiguracoesAutenticado()
}
function _abrirConfiguracoesAutenticado() {
  _preencherCamposCfg()
  const t = (id, v) => { const el=document.getElementById(id); if(el) el.textContent=v }
  t("sobreSheetId", GS_SHEET_ID || "—")
  t("sobreAba",     GS_ABAS[0]  || "—")
  t("sobreOrc",     GS_ABA_ORC  || "—")
  t("sobreDrive",   _DRIVE_FOLDER || "—")
  t("sobreApi",     GS_API_KEY ? GS_API_KEY.slice(0,8) + "••••••••" : "—")

  // ── Força seletores conforme o usuário autenticado ─────────────────────
  const sessao = (typeof window.loginGetSessao === "function") ? window.loginGetSessao() : null
  if (sessao) _cfgAplicarRestricoesSessao(sessao)

  // ── Abre a aba inicial definida no menu ativo ──────────────────────────
  // Prioridade: 1) aba inicial do menu do usuário (sessao.menuId → menu.inicio)
  //             2) aba inicial do menu ativo global (_menListaAtual.find(ativo))
  //             3) fallback: "sheets"
  const _resolverAbaInicial = () => {
    const lista = Array.isArray(window._menListaAtual) ? window._menListaAtual : []
    // Menu vinculado ao usuário da sessão
    if (sessao && sessao.menuId) {
      const menuUsuario = lista.find(m => m.id === sessao.menuId)
      if (menuUsuario && menuUsuario.inicio) return menuUsuario.inicio
    }
    // Menu marcado como ativo globalmente
    const menuAtivo = lista.find(m => m.ativo)
    if (menuAtivo && menuAtivo.inicio) return menuAtivo.inicio
    return "sheets"
  }

  cfgMostrarSecao(_resolverAbaInicial())
  const _cfgModal = document.getElementById("modalConfiguracoes")
  _cfgModal.style.display = "flex"
  setTimeout(() => { if (typeof lucide !== "undefined") lucide.createIcons({ nodes: [_cfgModal] }) }, 50)
}

/**
 * Aplica restrições de PCA, repartição e menu conforme a sessão do usuário.
 * Chamada ao abrir Configurações (e exposta para uso futuro).
 *
 * Regras:
 *  - PCAs: se o usuário tem PCAs registrados, o seletor global só mostrará
 *    os PCAs da lista do usuário (intersecção com os ativos no sistema).
 *    Se a lista estiver vazia → sem restrição (acesso a todos).
 *  - Repartição: se registrada, o seletor global de repartição é forçado
 *    para o código da repartição do usuário (com lock visual).
 *  - Menu: se registrado, o menu correspondente é ativado na sidebar.
 */
function _cfgAplicarRestricoesSessao(sessao) {
  // ── 1. PCA ────────────────────────────────────────────────────────────
  const pcasUsuario = Array.isArray(sessao.pcas) ? sessao.pcas.filter(Boolean) : []
  if (pcasUsuario.length > 0 && typeof window.pcaGetLista === "function") {
    const todosAtivos = window.pcaGetLista().filter(p => p.ativoConfig !== false)
    // Intersecção: mantém apenas os PCAs atribuídos ao usuário
    const permitidos  = todosAtivos.filter(p => pcasUsuario.includes(p.id))
    const listaFinal  = permitidos.length > 0 ? permitidos : todosAtivos

    const globalSel = document.getElementById("cfgGlobalPcaSelector")
    if (globalSel) {
      // Reconstrói o select com apenas os PCAs permitidos
      const prevId     = globalSel.value
      const defaultId  = (prevId && listaFinal.find(p => p.id === prevId))
                           ? prevId
                           : (listaFinal[listaFinal.length - 1]?.id || "")
      globalSel.innerHTML = listaFinal.map(p =>
        `<option value="${p.id}" ${p.id === defaultId ? "selected" : ""}>${p.nome}</option>`
      ).join("") || '<option value="">Nenhum PCA disponível</option>'

      // Sincroniza selects ocultos dos módulos
      const optHtml = listaFinal.map(p =>
        `<option value="${p.id}" ${p.id === globalSel.value ? "selected" : ""}>${p.nome}</option>`
      ).join("")
      ;["editPcaSelector","addPcaSelector","exclPcaSelector","histPcaSelector","aprovPcaSelector","declPcaSelector"]
        .forEach(id => {
          const s = document.getElementById(id)
          if (s) { s.innerHTML = optHtml; s.value = globalSel.value }
        })
    }
  }

  // ── 2. Repartição ─────────────────────────────────────────────────────
  const reptCodigo = (sessao.reparticao || "").trim()
  const reptSel    = document.getElementById("cfgGlobalReptSelector")
  if (reptCodigo && reptSel) {
    // Garante que a opção exista (pode ter sido recém-carregada)
    const optExiste = [...reptSel.options].some(o => o.value === reptCodigo)
    if (optExiste) {
      reptSel.value = reptCodigo
    } else {
      // Adiciona dinamicamente se ainda não estiver na lista
      const lista  = (typeof window.reptGetLista === "function") ? window.reptGetLista() : []
      const rept   = lista.find(r => r.codigo === reptCodigo)
      const label  = rept ? `${rept.codigo} — ${rept.nome}` : reptCodigo
      const opt    = new Option(label, reptCodigo, true, true)
      reptSel.add(opt)
      reptSel.value = reptCodigo
    }
    // Trava o select visualmente (somente-leitura para o usuário)
    reptSel.disabled = true
    reptSel.title    = "Repartição definida pelo administrador"
    // Aplica o filtro de repartição globalmente
    if (typeof window.cfgGlobalTrocarReparticao === "function") {
      window.cfgGlobalTrocarReparticao()
    }
  } else if (reptSel) {
    // Sem repartição definida → desbloqueia o seletor
    reptSel.disabled = false
    reptSel.title    = ""
  }

  // ── 3. Menu ───────────────────────────────────────────────────────────
  const menuId = (sessao.menuId || "").trim()
  if (menuId) {
    const lista = Array.isArray(window._menListaAtual) ? window._menListaAtual : []
    const menu  = lista.find(m => m.id === menuId)
    if (menu) {
      // Marca como ativo em memória e aplica na sidebar (sem gravar na planilha)
      lista.forEach(m => { m.ativo = (m.id === menuId) })
      if (typeof window.menAplicarNaSidebar === "function") {
        window.menAplicarNaSidebar(menu.secoes || [], menu.inicio || "")
      }
    }
  }
}
function fecharConfiguracoes() {
  document.getElementById("modalConfiguracoes").style.display = "none"
}
function cfgMostrarSecao(id) {
  document.querySelectorAll(".cfg-section").forEach(s => s.style.display = "none")
  document.querySelectorAll(".cfg-nav-item").forEach(b => b.classList.remove("active"))
  const sec = document.getElementById("cfgSec-" + id)
  const nav = document.getElementById("cfgNav-" + id)
  if (sec) sec.style.display = ""
  if (nav) nav.classList.add("active")
  if (id === "sobre") {
    const t = (eid, v) => { const el=document.getElementById(eid); if(el) el.textContent=v }
    t("sobreSheetId", GS_SHEET_ID || "—")
    t("sobreAba",     GS_ABAS[0]  || "—")
    t("sobreOrc",     GS_ABA_ORC  || "—")
    t("sobreDrive",   _DRIVE_FOLDER || "—")
    t("sobreApi",     GS_API_KEY ? GS_API_KEY.slice(0,8) + "••••••••" : "—")
  }
  if (id === "drive-sync") {
    const el = document.getElementById("cfgFileIdDisplay")
    if (el) el.textContent = CONFIG_SHEET_ID || "Não encontrado"
  }
  if (id === "pdf-config" && typeof _pdfCfgOnOpen === "function") _pdfCfgOnOpen(id)
  // Preenche campos da seção Aparência
  if (id === "aparencia" && typeof aparPreencherCampos === "function") aparPreencherCampos()
  // Popula selects de PCA ao abrir seções de edição
  if (["editar-itens","adicionar-itens","excluir-itens"].includes(id)) {
    if (typeof pcaPopularSelects === "function") pcaPopularSelects()
  }
  if (id === "reparticoes" && typeof reptCarregar === "function") reptCarregar()
  // Ao abrir Histórico: re-renderiza tabela respeitando filtro de repartição ativo
  if (id === "historico" && typeof window._histAplicarFiltroReparticao === "function") {
    window._histAplicarFiltroReparticao()
  }
  // Ao abrir IA Copilot: preenche campo e atualiza status
  if (id === "ia-copilot") cfgIaAbrirSecao()
  if (id === "faq" && typeof faqCarregar === "function") faqCarregar()
  // Fecha sidebar automaticamente no mobile após selecionar seção
  if (window.innerWidth < 768) {
    const sidebar = document.getElementById('cfgSidebar')
    const overlay = document.getElementById('cfgSidebarOverlay')
    if (sidebar) sidebar.classList.remove('cfg-sidebar-open')
    if (overlay) overlay.classList.remove('open')
  }
}
/* salvarConfiguracoes definida no bloco bootstrap abaixo */

/* ──────────────────────────────────────────────────────────────
   IA COPILOT — funções da seção de configuração
   Salva a chave Anthropic na aba IAAPI da PCA_CONFIG e em
   localStorage. Leitura feita em bootstrapSistema() no boot.
   ────────────────────────────────────────────────────────────── */

/* ── IA COPILOT — configuração e seleção de provedor ─────────────────
   Suporta dois provedores: "anthropic" (pago) e "gemini" (gratuito).
   As chaves ficam em IAAPI (estrutura vertical): col A=Nome da IA, col B=API Key.
   ─────────────────────────────────────────────────────────────────── */

/* Seleciona provedor e atualiza a UI */
function cfgIaSelecionarProvedor(prov) {
  AI_PROVIDER = prov
  localStorage.setItem(LS.aiProvider, prov)
  _cfgIaRenderProvedor()
  cfgIaAtualizarStatus()
  // Persiste o provedor selecionado na IAAPI da PCA_CONFIG
  _cfgIaSalvarProvedor(prov)
}

/* Grava o provedor ativo na aba IAAPI — fire-and-forget */
function _cfgIaSalvarProvedor(prov) {
  if (!WEBAPP_URL || !CONFIG_SHEET_ID) return
  // Salva provedor
  const pProv = new URLSearchParams({
    acao         : 'salvarIaApiKey',
    configId     : CONFIG_SHEET_ID,
    chaveAnthrop : '',
    chaveGemini  : '',
    provedor     : prov,
  })
  fetch(WEBAPP_URL + '?' + pProv.toString(), {
    method: 'GET', mode: 'no-cors', cache: 'no-store',
  }).catch(e => console.warn('[PCA] _cfgIaSalvarProvedor:', e.message))
  // Garante IA_ATIVO persistido (migração de estrutura se necessário)
  const pToggle = new URLSearchParams({
    acao    : 'salvarToggleIa',
    configId: CONFIG_SHEET_ID,
    iaAtivo : String(typeof AI_ATIVO !== 'undefined' ? AI_ATIVO : true),
  })
  fetch(WEBAPP_URL + '?' + pToggle.toString(), {
    method: 'GET', mode: 'no-cors', cache: 'no-store',
  }).catch(e => console.warn('[PCA] _cfgIaSalvarProvedor toggle:', e.message))
}

/* Renderiza qual card/campo está ativo */
function _cfgIaRenderProvedor() {
  const prov = AI_PROVIDER || 'anthropic'

  const cardA = document.getElementById('cfgIaCardAnthropic')
  const cardG = document.getElementById('cfgIaCardGemini')
  const campoA = document.getElementById('cfgIaCampoAnthropic')
  const campoG = document.getElementById('cfgIaCampoGemini')
  const radA  = document.getElementById('cfgIaRadioAnthropic')
  const radG  = document.getElementById('cfgIaRadioGemini')

  const isA = prov === 'anthropic'

  if (cardA) {
    cardA.style.borderColor = isA ? 'var(--accent)' : 'var(--border)'
    cardA.style.background  = isA ? 'var(--accent-soft)' : 'var(--surface2)'
  }
  if (cardG) {
    cardG.style.borderColor = !isA ? '#4285f4' : 'var(--border)'
    cardG.style.background  = !isA ? 'rgba(66,133,244,.07)' : 'var(--surface2)'
  }
  if (campoA) campoA.style.display = isA ? '' : 'none'
  if (campoG) campoG.style.display = !isA ? '' : 'none'
  if (radA)   radA.checked = isA
  if (radG)   radG.checked = !isA
}

/* Abre a seção — preenche campos e sincroniza UI */
function cfgIaAbrirSecao() {
  const inpA = document.getElementById('cfgAnthropicKey')
  const inpG = document.getElementById('cfgGeminiKey')
  // CORREÇÃO 7: fallback ao localStorage se as variáveis globais ainda estiverem
  // vazias (bootstrap assíncrono ainda não concluiu a leitura da planilha)
  const valA = (AI_API_KEY    && AI_API_KEY.trim())    ? AI_API_KEY    : (localStorage.getItem(LS.aiKey)      || '')
  const valG = (AI_GEMINI_KEY && AI_GEMINI_KEY.trim()) ? AI_GEMINI_KEY : (localStorage.getItem(LS.geminiKey)  || '')
  if (!AI_PROVIDER || !AI_PROVIDER.trim()) {
    AI_PROVIDER = localStorage.getItem(LS.aiProvider) || 'anthropic'
  }
  if (inpA) inpA.value = valA
  if (inpG) inpG.value = valG
  _cfgIaRenderProvedor()
  cfgIaAtualizarStatus()
}

/* Atualiza dot de status conforme provedor e chave ativa */
function cfgIaAtualizarStatus() {
  const dot    = document.getElementById('cfgIaDot')
  const texto  = document.getElementById('cfgIaStatusText')
  if (!dot || !texto) return

  const prov = AI_PROVIDER || 'anthropic'
  const inpA = document.getElementById('cfgAnthropicKey')
  const inpG = document.getElementById('cfgGeminiKey')

  let val
  if (prov === 'gemini') {
    val = (inpG?.value || AI_GEMINI_KEY || '').trim()
    if (!val) {
      dot.style.background = '#94a3b8'; texto.textContent = 'Gemini: nenhuma chave configurada'; texto.style.color = 'var(--text-muted)'
    } else if (!val.startsWith('AIzaSy')) {
      dot.style.background = '#f59e0b'; texto.textContent = 'Gemini: formato inválido (deve começar com AIzaSy)'; texto.style.color = '#b45309'
    } else {
      dot.style.background = '#10b981'; texto.textContent = 'Gemini: ' + val.slice(0, 12) + '••••••••'; texto.style.color = '#059669'
    }
  } else {
    val = (inpA?.value || AI_API_KEY || '').trim()
    if (!val) {
      dot.style.background = '#94a3b8'; texto.textContent = 'Anthropic: nenhuma chave configurada'; texto.style.color = 'var(--text-muted)'
    } else if (!val.startsWith('sk-ant-')) {
      dot.style.background = '#f59e0b'; texto.textContent = 'Anthropic: formato inválido (deve começar com sk-ant-)'; texto.style.color = '#b45309'
    } else {
      dot.style.background = '#10b981'; texto.textContent = 'Anthropic: ' + val.slice(0, 14) + '••••••••'; texto.style.color = '#059669'
    }
  }
}

/* Salva chave do provedor ativo no localStorage + PCA_CONFIG (aba IAAPI) */
async function cfgSalvarIaKey() {
  const btn  = document.getElementById('btnSalvarIaKey')
  const prov = AI_PROVIDER || 'anthropic'
  const isG  = prov === 'gemini'

  const inpA = document.getElementById('cfgAnthropicKey')
  const inpG = document.getElementById('cfgGeminiKey')
  const keyA = inpA?.value.trim() || ''
  const keyG = inpG?.value.trim() || ''

  const keyAtiva = isG ? keyG : keyA

  if (!keyAtiva) {
    mostrarToast('Digite a chave antes de salvar.', 'warn'); return
  }
  if (!isG && !keyAtiva.startsWith('sk-ant-')) {
    mostrarToast('Chave Anthropic inválida — deve começar com sk-ant-', 'warn'); return
  }
  if (isG && !keyAtiva.startsWith('AIzaSy')) {
    mostrarToast('Chave Gemini inválida — deve começar com AIzaSy', 'warn'); return
  }

  // 1. Persiste em memória + localStorage
  if (isG) {
    AI_GEMINI_KEY = keyAtiva
    localStorage.setItem(LS.geminiKey, keyAtiva)
  } else {
    AI_API_KEY = keyAtiva
    localStorage.setItem(LS.aiKey, keyAtiva)
  }
  localStorage.setItem(LS.aiProvider, prov)
  cfgIaAtualizarStatus()

  // 2. Grava na aba IAAPI da PCA_CONFIG via POST (mesmo padrão salvarAppsScriptUrl)
  if (!WEBAPP_URL || !CONFIG_SHEET_ID) {
    mostrarToast('Chave salva localmente. Configure o Web App para gravar na planilha.', 'warn'); return
  }

  if (btn) { btn.disabled = true; btn.textContent = 'Salvando...' }
  try {
    const params = {
      acao         : 'salvarIaApiKey',
      configId     : CONFIG_SHEET_ID,
      chaveAnthrop : keyA,   // envia ambas; Apps Script só grava se não-vazio
      chaveGemini  : keyG,
      provedor     : prov,
      iaAtivo      : String(typeof AI_ATIVO !== 'undefined' ? AI_ATIVO : true),
    }

    // Tentativa 1: POST com CORS — lê a resposta e confirma a gravação
    let gravadoNaPlanilha = false
    try {
      const resp = await fetch(WEBAPP_URL, {
        method : 'POST', mode: 'cors',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body   : new URLSearchParams(params).toString(),
      })
      if (resp.ok) {
        const json = await resp.json().catch(() => ({}))
        if (json.ok !== false) gravadoNaPlanilha = true
        else throw new Error(json.erro || 'Apps Script retornou erro')
      } else {
        throw new Error('HTTP ' + resp.status)
      }
    } catch(corsErr) {
      // Tentativa 2: GET no-cors — Apps Script recebe via e.parameter (doGet)
      // sem problemas de redirect/CORS. Fire-and-forget confiável.
      console.warn('[PCA] cfgSalvarIaKey — POST/CORS falhou, usando GET fallback:', corsErr.message)
      const qs = new URLSearchParams(params)
      await fetch(`${WEBAPP_URL}?${qs.toString()}`, {
        method: 'GET', mode: 'no-cors', cache: 'no-store',
      })
      // Aguarda o Apps Script processar (assíncrono no servidor)
      await new Promise(r => setTimeout(r, 1200))
      gravadoNaPlanilha = true  // fire-and-forget: assumir sucesso
    }

    if (gravadoNaPlanilha) {
      mostrarToast({ title: 'Chave salva com sucesso', sub: 'Gravada na aba IAAPI da PCA_CONFIG' }, 'ok')
    }
  } catch(e) {
    console.warn('[PCA] cfgSalvarIaKey erro:', e.message)
    mostrarToast('Chave salva localmente. Erro ao gravar na planilha: ' + e.message, 'warn')
  } finally {
    if (btn) { btn.disabled = false; btn.textContent = 'Salvar Chave na PCA_CONFIG' }
  }
}

/* Testa a chave do provedor ativo */
async function cfgTestarIaKey() {
  const btn       = document.getElementById('btnTestarIaKey')
  const resultado = document.getElementById('cfgIaTesteResult')
  const prov      = AI_PROVIDER || 'anthropic'
  const isG       = prov === 'gemini'

  const inpA = document.getElementById('cfgAnthropicKey')
  const inpG = document.getElementById('cfgGeminiKey')
  const key  = isG
    ? (inpG?.value.trim() || AI_GEMINI_KEY || '')
    : (inpA?.value.trim() || AI_API_KEY    || '')

  if (!key) { mostrarToast('Configure e salve uma chave válida primeiro.', 'warn'); return }
  if (!isG && !key.startsWith('sk-ant-')) { mostrarToast('Chave Anthropic inválida.', 'warn'); return }
  if (isG  && !key.startsWith('AIzaSy'))  { mostrarToast('Chave Gemini inválida.', 'warn');    return }

  if (btn)      { btn.disabled = true; btn.textContent = 'Testando...' }
  if (resultado){ resultado.style.display = 'none' }

  const _exibirResultado = (ok, msg) => {
    if (!resultado) return
    resultado.style.display    = 'block'
    resultado.style.background = ok ? 'rgba(16,185,129,.08)' : 'rgba(239,68,68,.07)'
    resultado.style.border     = ok ? '1px solid rgba(16,185,129,.25)' : '1px solid rgba(239,68,68,.22)'
    resultado.style.color      = ok ? '#065f46' : '#991b1b'
    resultado.innerHTML        = msg
    mostrarToast(ok ? (isG ? 'Chave Gemini válida.' : 'Chave Anthropic válida.') : msg.replace(/<[^>]+>/g,''), ok ? 'ok' : 'erro')
  }

  try {
    if (isG) {
      // Gemini: chamada direta (sem CORS por ser GET com key na URL)
      // Testa usando gemini-2.0-flash (padrão v1beta — março/2026).
      // gemini-1.5-flash e gemini-1.5-flash-latest foram descontinuados.
      const _gModelos = ['gemini-2.0-flash', 'gemini-2.0-flash-lite']
      let _gTestOk = false
      let _gModelUsado = ''
      let _gLastErr = ''
      for (const modelo of _gModelos) {
        const url  = `https://generativelanguage.googleapis.com/v1beta/models/${modelo}:generateContent?key=${encodeURIComponent(key)}`
        const resp = await fetch(url, {
          method : 'POST',
          headers: { 'Content-Type': 'application/json' },
          body   : JSON.stringify({ contents: [{ parts: [{ text: 'Responda: OK' }] }] }),
        })
        const data = await resp.json()
        if (resp.ok && data.candidates?.[0]?.content) {
          _gTestOk = true; _gModelUsado = modelo; break
        }
        const err = data.error?.message || 'HTTP ' + resp.status
        _gLastErr  = err
        // Tenta próximo modelo para: quota excedida, not found, indisponível.
        // Para imediatamente apenas em erro de autenticação (401/403).
        const _isAuth = resp.status === 401 || resp.status === 403
        if (_isAuth) break
      }
      if (_gTestOk) {
        _exibirResultado(true, `<strong>Gemini conectado</strong> (${_gModelUsado}). Chave válida e funcionando gratuitamente.`)
      } else {
        const isQuota = _gLastErr.toLowerCase().includes('quota') || _gLastErr.toLowerCase().includes('exceeded')
        const hint = isQuota
          ? '<br><small>Todos os modelos com quota esgotada. Verifique seu projeto no <a href="https://console.cloud.google.com" target="_blank">Google Cloud Console</a> ou aguarde o reset diário.</small>'
          : ''
        throw new Error(_gLastErr + (isQuota ? ' [quota]' : ''))
      }
    } else {
      // Anthropic: proxy via Apps Script se disponível
      if (WEBAPP_URL && CONFIG_SHEET_ID) {
        // CORREÇÃO 4: POST em vez de GET para não expor a chave sk-ant- na URL
        const resp = await fetch(WEBAPP_URL, {
          method: 'POST', mode: 'cors',
          headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
          body: new URLSearchParams({ acao: 'testarIaApiKey', configId: CONFIG_SHEET_ID, chaveAnthrop: key }).toString(),
        })
        const data = await resp.json().catch(() => ({}))
        if (!data.ok && data.erro?.toLowerCase().includes('desconhecida')) {
          _exibirResultado(false, '<strong>Apps Script desatualizado.</strong> Reimplante o V18.2.'); return
        }
        if (data.ok && data.valida) {
          _exibirResultado(true, '<strong>Anthropic conectado.</strong> Chave válida e funcionando.')
        } else {
          _exibirResultado(false, '<strong>Chave inválida.</strong> ' + (data.erro || 'Sem permissão.'))
        }
      } else {
        // Fallback direto
        const resp = await fetch('https://api.anthropic.com/v1/messages', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'x-api-key': key, 'anthropic-version': '2023-06-01', 'anthropic-dangerous-direct-browser-access': 'true' },
          body  : JSON.stringify({ model: 'claude-haiku-4-5-20251001', max_tokens: 10, messages: [{ role: 'user', content: 'OK' }] }),
        })
        const data = await resp.json()
        if (resp.ok && data.content?.[0]?.text) {
          _exibirResultado(true, '<strong>Anthropic conectado.</strong> Chave válida.')
        } else {
          throw new Error(data.error?.message || 'HTTP ' + resp.status)
        }
      }
    }
  } catch(e) {
    const ehCors = e.message === 'Failed to fetch' || e.message.includes('NetworkError')
    _exibirResultado(false,
      '<strong>Erro de conexão.</strong> ' +
      (ehCors ? 'Verifique sua conexão com a internet.' : e.message))
  } finally {
    if (btn) { btn.disabled = false; btn.textContent = 'Testar Conexão' }
  }
}



/* ══════════════════════════════════════════════════════════════
   MÓDULO: GERENCIAR PCAs
   ─ Cada PCA: { id, nome, sheetId, aba, orc, cor }
   ─ Persistência: localStorage "pca-lista" + "pca-ativo-id"
   ─ PCA ativo determina GS_SHEET_ID, GS_ABAS, GS_ABA_ORC
══════════════════════════════════════════════════════════════ */
;(function() {

  const LS_PCAS  = "pca-lista"
  const LS_ATIVO = "pca-ativo-id"

  // ── Estado ────────────────────────────────────────────────
  let _pcaLista = []
  let _pcaAtivo = null
  let _pcaCorSelecionada = "#4361ee"

  // ── Persistência ──────────────────────────────────────────
  function _pcaCarregar() {
    try {
      const raw = localStorage.getItem(LS_PCAS)
      _pcaLista = raw ? JSON.parse(raw) : []
    } catch(_) { _pcaLista = [] }

    // Se não há PCAs, cria o PCA padrão apontando para PCA 2026
    if (_pcaLista.length === 0) {