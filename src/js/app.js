/** app.js — Suporte, Declaracao PCA, Dock, Chart, Navbar
 *  Dependencias: todos os modulos */


// --- Suporte Chat e Admin ---
══════════════════════════════════════════════════════════════ */
;(function _supChat() {
  'use strict'

  /* ── Estado ──────────────────────────────────────────────── */
  const _SESSION_KEY = 'pca-sup-session'
  let _sessionId     = localStorage.getItem(_SESSION_KEY) || _gerarSessao()
  let _pollingTimer  = null
  let _ultimaMsg     = null   // timestamp da última mensagem recebida
  let _abaAtiva      = false  // true = aba suporte visível
  let _enviando      = false

  function _gerarSessao() {
    const id = 'sup-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2,6)
    localStorage.setItem(_SESSION_KEY, id)
    return id
  }

  /* ── Helpers de UI ───────────────────────────────────────── */
  function _el(id) { return document.getElementById(id) }

  function _setStatus(estado) {
    const dot  = _el('supStatusDot')
    const txt  = _el('supStatusText')
    if (!dot || !txt) return
    dot.className = 'sup-status-dot ' + estado
    const msgs = {
      online  : 'Equipe disponível — Diretoria de Planejamento',
      waiting : 'Aguardando resposta...',
      offline : 'Fora do horário — responderemos em breve',
    }
    txt.textContent = msgs[estado] || 'Diretoria de Planejamento — PCA'
  }

  function _fmtHora(iso) {
    try {
      const d = new Date(iso)
      return d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })
    } catch(_) { return '' }
  }

  /* Insere uma mensagem na área de chat do suporte */
  function _renderMsg(remetente, texto, dataHora) {
    const wrap   = _el('supMessages')
    const empty  = _el('supEmpty')
    if (!wrap) return
    if (empty) empty.style.display = 'none'

    const isSuport = remetente.toUpperCase() === 'SUPORTE'
    const cls      = isSuport ? 'sup-msg-suporte' : 'sup-msg-user'
    const hora     = _fmtHora(dataHora)
    const nome     = isSuport ? 'Diretoria de Planejamento' : 'Você'
    const textoEsc = String(texto).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/\n/g,'<br>')

    const div = document.createElement('div')
    div.className = `sup-msg ${cls}`
    if (isSuport) {
      div.innerHTML = `
        <div class="sup-msg-icon">
          <i data-lucide="users" style="width:13px;height:13px;color:#fff;"></i>
        </div>
        <div>
          <div class="sup-msg-bubble">${textoEsc}</div>
          <div class="sup-msg-meta">${nome} · ${hora}</div>
        </div>`
    } else {
      div.innerHTML = `
        <div>
          <div class="sup-msg-bubble">${textoEsc}</div>
          <div class="sup-msg-meta">${hora}</div>
        </div>`
    }
    wrap.appendChild(div)
    wrap.scrollTop = wrap.scrollHeight
    if (typeof lucide !== 'undefined') lucide.createIcons({ nodes: [div] })
  }

  /* ── Enviar mensagem (usuário → planilha) ────────────────── */
  window.supEnviar = async function() {
    if (_enviando) return
    const inp   = _el('supInput')
    const btn   = _el('supSendBtn')
    const texto = inp?.value.trim()
    if (!texto) return
    if (!WEBAPP_URL || !CONFIG_SHEET_ID) {
      _renderMsg('SUPORTE', 'Configure o Web App nas Configurações para usar o suporte.', new Date().toISOString())
      return
    }

    inp.value = ''
    supAutoResize(inp)
    _enviando = true
    if (btn) btn.disabled = true

    _renderMsg('USUARIO', texto, new Date().toISOString())
    _setStatus('waiting')

    try {
      const params = new URLSearchParams({
        acao      : 'enviarMensagemSuporte',
        configId  : CONFIG_SHEET_ID,
        sessionId : _sessionId,
        remetente : 'USUARIO',
        mensagem  : texto,
        usuario   : (typeof window._loginGetSessao === 'function'
                      ? (window._loginGetSessao()?.nome || 'Anônimo')
                      : 'Anônimo'),
      })
      // POST cors; fallback GET no-cors se CORS falhar
      try {
        const r = await fetch(WEBAPP_URL, {
          method: 'POST', mode: 'cors',
          headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
          body: params.toString(),
        })
        if (!r.ok) throw new Error('HTTP ' + r.status)
      } catch(_) {
        await fetch(`${WEBAPP_URL}?${params.toString()}`, {
          method: 'GET', mode: 'no-cors', cache: 'no-store',
        })
      }
      _ultimaMsg = new Date().toISOString()
    } catch(e) {
      console.warn('[Suporte]', e.message)
    } finally {
      _enviando = false
      if (btn) btn.disabled = false
      inp?.focus()
    }
  }

  /* ── Polling: busca respostas da equipe ──────────────────── */
  async function _poll() {
    if (!_abaAtiva || !WEBAPP_URL || !CONFIG_SHEET_ID) return
    try {
      const qs = new URLSearchParams({
        acao      : 'lerMensagensSuporte',
        configId  : CONFIG_SHEET_ID,
        sessionId : _sessionId,
        desde     : _ultimaMsg || '',
      })
      const r = await fetch(`${WEBAPP_URL}?${qs.toString()}`, {
        method: 'GET', cache: 'no-store',
      })
      if (!r.ok) return
      const data = await r.json().catch(() => ({}))
      if (!data.ok || !Array.isArray(data.mensagens)) return

      let temNova = false
      data.mensagens.forEach(m => {
        if (m.remetente?.toUpperCase() === 'SUPORTE') {
          _renderMsg('SUPORTE', m.mensagem, m.dataHora)
          _ultimaMsg = m.dataHora
          temNova = true
        }
      })
      if (temNova) {
        _setStatus('online')
        if (!_abaAtiva) _atualizarBadge(true)
      }
    } catch(e) {
      console.warn('[Suporte poll]', e.message)
    }
  }

  function _iniciarPolling() {
    if (_pollingTimer) return
    _pollingTimer = setInterval(_poll, 12000)
    _poll()  // primeira verificação imediata
  }

  function _pararPolling() {
    if (_pollingTimer) { clearInterval(_pollingTimer); _pollingTimer = null }
  }

  /* ── Badge de notificação na aba ─────────────────────────── */
  function _atualizarBadge(mostrar) {
    const badge = _el('supBadge')
    if (badge) badge.classList.toggle('visible', !!mostrar)
  }

  /* ── Controle das abas ───────────────────────────────────── */
  window.aiMudarAba = function(aba) {
    const abas = ['ia', 'suporte']
    abas.forEach(a => {
      const tab  = _el(`aiTab-${a}`)
      const pane = _el(`aiPane-${a}`)
      const ativo = a === aba
      if (tab)  { tab.classList.toggle('active', ativo); tab.setAttribute('aria-selected', ativo) }
      if (pane) pane.classList.toggle('active', ativo)
    })
    _abaAtiva = aba === 'suporte'
    if (_abaAtiva) {
      _atualizarBadge(false)
      _iniciarPolling()
    } else {
      _pararPolling()
    }
  }

  /* ── Input helpers ───────────────────────────────────────── */
  window.supHandleKey = function(e) {
    if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); supEnviar() }
  }
  window.supAutoResize = function(el) {
    el.style.height = 'auto'
    el.style.height = Math.min(el.scrollHeight, 120) + 'px'
  }

  /* ── Inicialização ───────────────────────────────────────── */
  document.addEventListener('DOMContentLoaded', () => {
    // Conecta parar polling ao fechar painel
    const origToggle = window.aiTogglePanel
    if (typeof origToggle === 'function' && !window.__supPanelPatched) {
      window.__supPanelPatched = true
      window.aiTogglePanel = function() {
        origToggle()
        const panel = document.getElementById('aiCopilotPanel')
        const aberto = panel?.classList.contains('ai-open')
        if (!aberto) { _pararPolling(); _abaAtiva = false }
      }
    }
  })

})()
/* ── fim CHAT_SUPORTE ── */


/* ══════════════════════════════════════════════════════════════
   MÓDULO SUPORTE ADMIN
   Interface da equipe de suporte — painel de atendimento.
   Carrega todas as conversas da aba CHAT_SUPORTE da PCA_CONFIG,
   agrupa por SESSION_ID, e permite responder em tempo real.
   Polling automático a cada 15 s enquanto a seção estiver aberta.
══════════════════════════════════════════════════════════════ */
;(function _supAdmin() {
  'use strict'

  /* ── Estado ──────────────────────────────────────────────── */
  let _conversas     = {}   // { sessionId: { nome, usuario, msgs:[], temNova } }
  let _sessaoAtiva   = null // sessionId selecionado
  let _pollingTimer  = null
  let _enviando      = false
  let _secaoAberta   = false

  /* ── Helpers ─────────────────────────────────────────────── */
  const _el = id => document.getElementById(id)

  function _setStatus(msg, tipo) {
    const el = _el('supAdminStatus')
    if (!el) return
    const bgs  = { ok:'#dcfce7', erro:'#fee2e2', info:'#eff6ff', '':'var(--surface2)' }
    const txts = { ok:'#166534', erro:'#991b1b', info:'#1e40af', ''  :'var(--text-muted)' }
    el.style.display    = msg ? 'block' : 'none'
    el.style.background = bgs[tipo]  || bgs['']
    el.style.color      = txts[tipo] || txts['']
    el.textContent      = msg
  }

  function _fmtHora(iso) {
    if (!iso) return ''
    try {
      const d = new Date(iso)
      const hoje = new Date()
      if (d.toDateString() === hoje.toDateString()) {
        return d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })
      }
      return d.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' })
        + ' ' + d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })
    } catch(_) { return '' }
  }

  function _iniciais(nome) {
    return (nome || 'U').trim().split(' ').slice(0,2).map(w => w[0]).join('').toUpperCase() || '?'
  }

  function _esc(t) {
    return String(t || '').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/\n/g,'<br>')
  }

  /* ══════════════════════════════════════════════════════════
     CARREGAR TODAS AS MENSAGENS
  ══════════════════════════════════════════════════════════ */
  window.supAdminCarregar = async function() {
    if (!CONFIG_SHEET_ID || !GS_API_KEY) {
      _setStatus('Configure o Google Sheets e a API Key para usar o suporte.', 'info')
      return
    }
    _setStatus('Carregando conversas...', 'info')
    try {
      // Lê a aba CHAT_SUPORTE diretamente via Sheets API pública
      const url = `https://sheets.googleapis.com/v4/spreadsheets/${CONFIG_SHEET_ID}/values/CHAT_SUPORTE!A1:F500`
               + `?valueRenderOption=FORMATTED_VALUE&key=${GS_API_KEY}`
      const r = await fetch(url)
      if (!r.ok) {
        if (r.status === 400 || r.status === 404) {
          _setStatus('', '')
          _renderLista({})  // aba ainda não existe — zero conversas
          return
        }
        throw new Error('HTTP ' + r.status)
      }
      const data  = await r.json()
      const rows  = (data.values || []).slice(1)  // pula cabeçalho

      // Agrupa por SESSION_ID
      const conv = {}
      rows.forEach(row => {
        const sessionId = String(row[0] || '').trim()
        const dataHora  = String(row[1] || '')
        const remetente = String(row[2] || '').toUpperCase()
        const mensagem  = String(row[3] || '')
        const usuario   = String(row[4] || 'Anônimo')
        const lida      = String(row[5] || '').toUpperCase()
        if (!sessionId || !mensagem) return

        if (!conv[sessionId]) {
          conv[sessionId] = {
            sessionId,
            nome    : usuario,
            msgs    : [],
            temNova : false,
            ultimaData: '',
          }
        }
        conv[sessionId].msgs.push({ dataHora, remetente, mensagem, lida })
        if (dataHora > conv[sessionId].ultimaData) {
          conv[sessionId].ultimaData = dataHora
          if (remetente === 'USUARIO') conv[sessionId].nomeDisplay = usuario
        }
        // Marca se há mensagem do usuário não respondida
        if (remetente === 'USUARIO' && lida !== 'SIM') {
          conv[sessionId].temNova = true
        }
      })

      _conversas = conv
      _setStatus('', '')
      _renderLista(conv)

      // Atualiza badge da nav
      const totalNovo = Object.values(conv).filter(c => c.temNova).length
      _atualizarBadgeNav(totalNovo)

      // Se havia sessão ativa, re-renderiza o chat
      if (_sessaoAtiva && conv[_sessaoAtiva]) {
        _renderChat(_sessaoAtiva)
      }
    } catch(e) {
      _setStatus('Erro ao carregar: ' + e.message, 'erro')
      console.error('[SupAdmin]', e.message)
    }
  }

  /* ══════════════════════════════════════════════════════════
     RENDERIZAR LISTA DE CONVERSAS
  ══════════════════════════════════════════════════════════ */
  function _renderLista(conv) {
    const body  = _el('supAdminListBody')
    const count = _el('supAdminCount')
    if (!body) return

    const lista = Object.values(conv).sort((a, b) =>
      (b.ultimaData || '').localeCompare(a.ultimaData || '')
    )

    if (count) count.textContent = lista.length
      ? `${lista.length} conversa${lista.length > 1 ? 's' : ''}`
      : 'Nenhuma conversa'

    if (lista.length === 0) {
      body.innerHTML = `<div style="padding:24px 16px;text-align:center;color:var(--text-muted);font-size:12px;">
        <i data-lucide="inbox" style="width:28px;height:28px;opacity:.3;display:block;margin:0 auto 8px;"></i>
        Nenhuma mensagem recebida ainda.
      </div>`
      if (typeof lucide !== 'undefined') lucide.createIcons({ nodes: [body] })
      return
    }

    body.innerHTML = lista.map(c => {
      const ultimaMsg = c.msgs[c.msgs.length - 1]
      const ini = _iniciais(c.nomeDisplay || c.nome)
      const ativo = c.sessionId === _sessaoAtiva ? ' active' : ''
      const novaDot = c.temNova
        ? '<span class="sup-conv-new visible"></span>'
        : '<span class="sup-conv-new"></span>'
      return `<div class="sup-conv-item${ativo}" onclick="supAdminSelecionarConversa('${_escAttr(c.sessionId)}')">
        <div class="sup-conv-avatar">${ini}</div>
        <div class="sup-conv-info">
          <div class="sup-conv-nome">${_esc(c.nomeDisplay || c.nome || 'Usuário')}</div>
          <div class="sup-conv-preview">${_esc(ultimaMsg?.mensagem || '').slice(0, 50)}</div>
        </div>
        <div class="sup-conv-meta">
          <span class="sup-conv-hora">${_fmtHora(c.ultimaData)}</span>
          ${novaDot}
        </div>
      </div>`
    }).join('')

    if (typeof lucide !== 'undefined') lucide.createIcons({ nodes: [body] })
  }

  function _escAttr(s) { return String(s).replace(/'/g, "\\'") }

  /* ══════════════════════════════════════════════════════════
     SELECIONAR E RENDERIZAR CONVERSA
  ══════════════════════════════════════════════════════════ */
  window.supAdminSelecionarConversa = function(sessionId) {
    _sessaoAtiva = sessionId
    // Atualiza destaque na lista
    document.querySelectorAll('.sup-conv-item').forEach(el => {
      el.classList.toggle('active', el.onclick?.toString().includes(sessionId))
    })
    _renderChat(sessionId)
  }

  function _renderChat(sessionId) {
    const conv = _conversas[sessionId]
    if (!conv) return

    const header = _el('supAdminChatHeader')
    const empty  = _el('supAdminChatEmpty')
    const msgs   = _el('supAdminChatMsgs')
    const input  = _el('supAdminChatInput')
    const nome   = _el('supAdminChatNome')
    const sub    = _el('supAdminChatSub')
    const avatar = _el('supAdminChatAvatar')

    // Mostra/oculta elementos
    if (empty)  empty.style.display  = 'none'
    if (header) header.style.display = ''
    if (msgs)   msgs.style.display   = ''
    if (input)  input.style.display  = ''

    // Header
    if (nome)   nome.textContent   = conv.nomeDisplay || conv.nome || 'Usuário'
    if (sub)    sub.textContent    = `Sessão ${sessionId.slice(0, 16)}... · ${conv.msgs.length} mensagem(ns)`
    if (avatar) avatar.textContent = _iniciais(conv.nomeDisplay || conv.nome)

    // Mensagens
    if (!msgs) return
    msgs.innerHTML = conv.msgs.map(m => {
      const isAdmin = m.remetente === 'SUPORTE'
      const cls     = isAdmin ? 'msg-admin' : 'msg-usuario'
      const label   = isAdmin ? 'Você (equipe)' : (conv.nomeDisplay || 'Usuário')
      return `<div>
        <div style="font-size:10px;color:var(--text-muted);margin-bottom:3px;${isAdmin ? 'text-align:right;' : ''}">${_esc(label)}</div>
        <div class="msg-row ${cls}">
          <div>
            <div class="sup-msg-bubble">${_esc(m.mensagem)}</div>
            <div class="sup-msg-time">${_fmtHora(m.dataHora)}</div>
          </div>
        </div>
      </div>`
    }).join('')
    msgs.scrollTop = msgs.scrollHeight

    // Limpa o badge de nova mensagem
    if (conv.temNova) {
      conv.temNova = false
      _renderLista(_conversas)
      _atualizarBadgeNav(Object.values(_conversas).filter(c => c.temNova).length)
    }

    // Foca no textarea
    setTimeout(() => _el('supAdminTextarea')?.focus(), 80)
  }

  /* ══════════════════════════════════════════════════════════
     ENVIAR RESPOSTA DA EQUIPE
  ══════════════════════════════════════════════════════════ */
  window.supAdminEnviar = async function() {
    if (_enviando || !_sessaoAtiva) return
    const ta   = _el('supAdminTextarea')
    const btn  = _el('supAdminSendBtn')
    const texto = ta?.value.trim()
    if (!texto) return

    if (!WEBAPP_URL || !CONFIG_SHEET_ID) {
      _setStatus('Configure o Web App para enviar respostas.', 'info'); return
    }

    ta.value = ''
    supAdminAutoResize(ta)
    _enviando = true
    if (btn) btn.disabled = true

    // Otimismo: adiciona a mensagem localmente imediatamente
    const agora = new Date().toISOString()
    if (_conversas[_sessaoAtiva]) {
      _conversas[_sessaoAtiva].msgs.push({
        dataHora  : agora,
        remetente : 'SUPORTE',
        mensagem  : texto,
        lida      : 'SIM',
      })
      _conversas[_sessaoAtiva].ultimaData = agora
      _renderChat(_sessaoAtiva)
      _renderLista(_conversas)
    }

    try {
      const sessao = typeof window.loginGetSessao === 'function'
        ? window.loginGetSessao() : null
      const params = new URLSearchParams({
        acao      : 'enviarMensagemSuporte',
        configId  : CONFIG_SHEET_ID,
        sessionId : _sessaoAtiva,
        remetente : 'SUPORTE',
        mensagem  : texto,
        usuario   : sessao?.nome || 'Equipe PCA',
      })
      // POST cors; fallback GET no-cors
      try {
        const r = await fetch(WEBAPP_URL, {
          method: 'POST', mode: 'cors',
          headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
          body: params.toString(),
        })
        if (!r.ok) throw new Error('HTTP ' + r.status)
      } catch(_) {
        await fetch(`${WEBAPP_URL}?${params.toString()}`, {
          method: 'GET', mode: 'no-cors', cache: 'no-store',
        })
      }
    } catch(e) {
      console.warn('[SupAdmin enviar]', e.message)
      _setStatus('Mensagem enviada localmente, mas houve um erro ao gravar: ' + e.message, 'info')
    } finally {
      _enviando = false
      if (btn) btn.disabled = false
      ta?.focus()
    }
  }

  /* ══════════════════════════════════════════════════════════
     POLLING E BADGE
  ══════════════════════════════════════════════════════════ */
  function _atualizarBadgeNav(total) {
    const badge = _el('supAdminBadge')
    if (!badge) return
    badge.style.display = total > 0 ? 'inline' : 'none'
    badge.textContent   = total
  }

  function _iniciarPolling() {
    if (_pollingTimer) return
    _pollingTimer = setInterval(supAdminCarregar, 15000)
  }
  function _pararPolling() {
    if (_pollingTimer) { clearInterval(_pollingTimer); _pollingTimer = null }
  }

  /* ══════════════════════════════════════════════════════════
     INPUT HELPERS
  ══════════════════════════════════════════════════════════ */
  window.supAdminHandleKey = function(e) {
    if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); supAdminEnviar() }
  }
  window.supAdminAutoResize = function(el) {
    el.style.height = 'auto'
    el.style.height = Math.min(el.scrollHeight, 120) + 'px'
  }

  /* ══════════════════════════════════════════════════════════
     HOOK: ao abrir a seção Suporte
  ══════════════════════════════════════════════════════════ */
  const _origCfg = window.cfgMostrarSecao
  if (typeof _origCfg === 'function' && !window.__supAdminPatched) {
    window.__supAdminPatched = true
    window.cfgMostrarSecao = function(id) {
      _origCfg(id)
      if (id === 'suporte') {
        _secaoAberta = true
        supAdminCarregar()
        _iniciarPolling()
      } else {
        if (_secaoAberta) {
          _secaoAberta = false
          _pararPolling()
        }
      }
    }
  }

})()
/* ── fim SUPORTE ADMIN ── */


/* ══════════════════════════════════════════════════════════════
   MÓDULO IA TOGGLE + FAQ
   Controla se a IA está ativa ou não.
   Estado persistido em: IAAPI (linha IA_ATIVO) via Apps Script
   e localStorage ('pca-ia-ativo') como fallback offline.
══════════════════════════════════════════════════════════════ */
/* ──────────────────────────────────────────────────────────────
   _faqStore — fonte de verdade única para o cache de FAQs.
   Compartilhado entre _iaToggle, _moduloFaq e _pcaCopilot.
   API: window._faqStore.get() / .set(lista) / .clear()
   _faqCache mantido como alias para retrocompatibilidade.
────────────────────────────────────────────────────────────── */

// --- Declaracao, Dock, Chart, Navbar ---

})() // fim MÓDULO LOGIN

/* ══════════════════════════════════════════════════════════════
   MÓDULO: DECLARAÇÃO PCA  — v19
   ─ Edicao de saldo (valor + qtd) no banner de detalhe do item
   ─ Saldos editados vinculados ao __localIdx do item
   ─ Travamento ao gerar: vlTotal→SALDO_UTIL, qtd→QTDE_UTIL
   ─ Bloqueio: SALDO_UTIL>=VALOR_TOTAL ou QTDE_UTIL>=QUANTIDADE
   ─ Filtro por DFD na barra de filtros
   ─ Registro enriquecido: vlUtilizado, qtdeUtilizada, saldoRestante
   ─ Codigo de autenticidade unico por declaracao
   ─ Modulo Consulta Declaracao com colunas de quantitativo
══════════════════════════════════════════════════════════════ */
;(function() {
  'use strict'

  const PG = 50

  // ── Estado interno — Declaracao PCA ──────────────────────
  let _itens        = []
  let _filtrados    = []
  let _selecionados = new Set()
  let _pagAtual     = 0
  let _carregado    = false
  let _pcaAtual     = null
  let _pastaLink    = ''

  // Mapa de saldos editados no banner: { __localIdx -> { vlEditado, qtdEditada } }
  // vlEditado  = valor a declarar (o que sera abatido de SALDO_UTIL)
  // qtdEditada = qtde a declarar (o que sera abatido de QTDE_UTIL)
  let _saldosEditados  = {}
  let _itemBannerAtivo = null   // item atualmente aberto no banner

  // ── Estado interno — Consulta Declaracao ─────────────────
  let _cdDecls     = []
  let _cdFiltrados = []
  let _cdPag       = 0
  let _cdModalReg  = null
  const CD_PG      = 20

  // ── Helper de coluna ─────────────────────────────────────
  function _col(key) {
    if (typeof COL === 'undefined') return key
    return COL[key] ?? key
  }

  // ── Disponibilidade de item por tipo de controle ─────────
  // Bloqueio: SALDO_UTIL >= VALOR_TOTAL  OU  QTDE_UTIL >= QUANTIDADE
  // Sem tipo definido: trava quando SALDO_UTIL >= VALOR_TOTAL (travamento padrao)
  function _getDisponibilidade(r) {
    const tipo      = String(r[_col('TIPO_CONTROLE')] || '').trim().toUpperCase()
    const vlTotal   = parseFloat(r[_col('VALOR_TOTAL')]) || 0
    const saldoUtil = parseFloat(r[_col('SALDO_UTIL')]) || 0
    const qtdeUtil  = parseFloat(r[_col('QTDE_UTIL')])  || 0
    const qtdTotal  = parseFloat(r[_col('QUANTIDADE')]) || 0

    if (tipo === 'SALDO') {
      const bloqueado = saldoUtil >= vlTotal
      const disponivel = Math.max(0, vlTotal - saldoUtil)
      return { tipo, disponivel, disponQtde: null, bloqueado,
               vlTotal, qtdTotal, saldoUtil, qtdeUtil }
    }
    if (tipo === 'QTDE') {
      const bloqueado  = qtdeUtil >= qtdTotal
      const disponivel = Math.max(0, qtdTotal - qtdeUtil)
      return { tipo, disponivel, disponQtde: disponivel, bloqueado,
               vlTotal, qtdTotal, saldoUtil, qtdeUtil }
    }
    if (tipo === 'AMBOS') {
      const bloqueado  = (saldoUtil >= vlTotal) || (qtdeUtil >= qtdTotal)
      const dispSaldo  = Math.max(0, vlTotal  - saldoUtil)
      const dispQtde   = Math.max(0, qtdTotal - qtdeUtil)
      return { tipo, disponivel: dispSaldo, disponQtde: dispQtde, bloqueado,
               vlTotal, qtdTotal, saldoUtil, qtdeUtil }
    }
    // Sem tipo definido — trava quando saldo ja foi preenchido (travamento padrao)
    const bloqueado = saldoUtil >= vlTotal && vlTotal > 0
    return { tipo: '', disponivel: Math.max(0, vlTotal - saldoUtil), disponQtde: null, bloqueado,
             vlTotal, qtdTotal, saldoUtil, qtdeUtil }
  }

  function _fmtBRL(v) { return formatBRL(v) }  /* usa o formatador global cacheado (Intl) */

  // ── Formatar disponibilidade ──────────────────────────────
  function _fmtDisp(r) {
    const d = _getDisponibilidade(r)
    if (d.bloqueado) return '<span style="color:#dc2626;font-weight:700;font-size:11px;">Esgotado</span>'
    if (d.tipo === 'QTDE')  return '<span style="color:#06b6d4;font-weight:700;font-size:11px;">' + d.disponivel + ' un.</span>'
    if (d.tipo === 'AMBOS') return '<span style="color:#8b5cf6;font-weight:700;font-size:11px;">' + _fmtBRL(d.disponivel) + '<br><small style="font-size:10px;">' + d.disponQtde + ' un.</small></span>'
    if (d.tipo === 'SALDO') return '<span style="color:#10b981;font-weight:700;font-size:11px;">' + _fmtBRL(d.disponivel) + '</span>'
    return '<span style="color:var(--text-muted);font-size:11px;">—</span>'
  }

  function _fmtTipo(r) {
    const tipo = String(r[_col('TIPO_CONTROLE')] || '').trim().toUpperCase()
    const cores = { SALDO:'#10b981', QTDE:'#06b6d4', AMBOS:'#8b5cf6' }
    const cor = cores[tipo] || 'var(--text-muted)'
    return tipo ? '<span style="background:' + cor + '20;color:' + cor + ';border-radius:5px;padding:2px 7px;font-size:10px;font-weight:700;">' + tipo + '</span>' : '—'
  }

  // ── Gerar codigo de autenticidade unico ───────────────────
  function _gerarCodAutenticidade(declId, ano) {
    const ts   = Date.now().toString(36).toUpperCase()
    const rand = Math.random().toString(36).slice(2, 6).toUpperCase()
    return 'DECL-' + ano + '-' + ts + '-' + rand
  }

  // ── Filtrar lista ─────────────────────────────────────────
  function _aplicarFiltros() {
    const busca   = (document.getElementById('declBusca')?.value || '').toLowerCase().trim()
    const campo   = document.getElementById('declCampoBusca')?.value || 'todos'
    const classif = document.getElementById('declFiltroClassif')?.value || ''
    const dominio = document.getElementById('declFiltroDominio')?.value || ''
    const dfd     = document.getElementById('declFiltroDFD')?.value || ''
    const btnLimpar = document.getElementById('declBuscaLimpar')
    if (btnLimpar) btnLimpar.style.display = busca ? '' : 'none'

    _filtrados = _itens.filter(r => {
      if (busca) {
        let haystack = ''
        if (campo === 'produto')     haystack = String(r[_col('PRODUTO')] || '').toLowerCase()
        else if (campo === 'codigo') haystack = String(r[_col('CODIGO')] || '').toLowerCase()
        else if (campo === 'seq')    haystack = String(r[_col('SEQUENCIAL')] || '').toLowerCase()
        else haystack = [r[_col('PRODUTO')], r[_col('CODIGO')], r[_col('SEQUENCIAL')], r[_col('ID_PROTO')]].map(v => String(v||'').toLowerCase()).join(' ')
        if (!haystack.includes(busca)) return false
      }
      if (classif && String(r[_col('CLASSIFICACAO')]||'').trim() !== classif) return false
      if (dominio && String(r[_col('DOMINIO')]||'').trim() !== dominio) return false
      if (dfd     && String(r[_col('DFD')]||'').trim() !== dfd) return false
      return true
    })
    _pagAtual = 0
    _renderizar()
  }

  // ── Renderizar tabela de itens ────────────────────────────
  function _renderizar() {
    const tbody    = document.getElementById('declTbody')
    const contador = document.getElementById('declContador')
    if (!tbody) return

    if (contador) contador.textContent = _filtrados.length.toLocaleString('pt-BR') + ' item(s)'

    const ini    = _pagAtual * PG
    const pagina = _filtrados.slice(ini, ini + PG)

    if (pagina.length === 0) {
      const pca  = _pcaAtual
      const rept = window._reptFiltroAtivo
      let msg = 'Nenhum item encontrado.'
      if (!_carregado) msg = 'Carregando itens...'
      else if (rept && pca) msg = 'Nenhum item da reparticao <strong>' + rept.codigo + ' — ' + rept.nome + '</strong> no PCA <strong>' + pca.nome + '</strong>.'
      else if (pca) msg = 'Nenhum item no PCA <strong>' + pca.nome + '</strong>.'
      tbody.innerHTML = '<tr><td colspan="9" style="text-align:center;padding:48px;color:var(--text-muted);line-height:1.7;">' + msg + '</td></tr>'
      _atualizarPaginacao()
      return
    }

    tbody.innerHTML = pagina.map(function(r) {
      const idx       = r.__localIdx
      const checked   = _selecionados.has(idx)
      const disp      = _getDisponibilidade(r)
      const bloqueado = disp.bloqueado
      const seq    = r[_col('SEQUENCIAL')] || '—'
      const proto  = r[_col('ID_PROTO')]   || '—'
      const local  = r[_col('LOCAL')]      || '—'
      const prod   = r[_col('PRODUTO')]    || '—'
      const classif= r[_col('CLASSIFICACAO')] || '—'
      const vlTotal= parseFloat(r[_col('VALOR_TOTAL')]) || 0
      const editado= !!_saldosEditados[idx]

      const rowStyle = bloqueado
        ? 'border-bottom:1px solid var(--border);background:rgba(239,68,68,.04);opacity:.7;'
        : 'border-bottom:1px solid var(--border);transition:background .12s;cursor:pointer;'
      const cbExtra = bloqueado ? 'disabled style="width:15px;height:15px;cursor:not-allowed;opacity:.4;"' : 'style="width:15px;height:15px;cursor:pointer;accent-color:#059669;"'

      const editBadge = editado
        ? ' <span style="display:inline-block;padding:1px 5px;border-radius:5px;background:rgba(245,158,11,.15);color:#d97706;font-size:9px;font-weight:700;margin-left:4px;vertical-align:middle;">Saldo editado</span>'
        : ''
      const prodHtml = bloqueado
        ? '<s style="color:var(--text-muted);">' + prod + '</s> <span style="display:inline-block;padding:1px 5px;border-radius:5px;background:rgba(220,38,38,.1);color:#dc2626;font-size:9px;font-weight:700;margin-left:4px;">Esgotado</span>'
        : (prod + editBadge)

      return '<tr style="' + rowStyle + '" data-localidx="' + idx + '" title="' + (bloqueado ? 'Item esgotado: totalmente utilizado' : 'Clique para ver detalhes e editar saldos') + '"' +
        (bloqueado ? '' : ' onclick="(function(e){if(e.target.type!==\'checkbox\')declAbrirBannerItem(' + idx + ')})(event)"') + '>' +
        '<td style="padding:10px 14px;" onclick="event.stopPropagation()"><input type="checkbox" data-localidx="' + idx + '" ' + (checked?'checked':'') + ' ' + cbExtra + '></td>' +
        '<td style="padding:10px 10px;font-family:monospace;font-weight:700;font-size:12px;color:var(--accent);">' + seq + '</td>' +
        '<td style="padding:10px 10px;font-size:11px;color:var(--text-muted);font-family:monospace;">' + proto + '</td>' +
        '<td style="padding:10px 10px;font-size:12px;font-weight:600;color:var(--text-muted);white-space:nowrap;">' + local + '</td>' +
        '<td style="padding:10px 10px;font-size:12px;max-width:260px;">' + prodHtml + '</td>' +
        '<td style="padding:10px 10px;font-size:11px;color:var(--text-muted);white-space:nowrap;">' + classif + '</td>' +
        '<td style="padding:10px 10px;text-align:center;">' + _fmtTipo(r) + '</td>' +
        '<td style="padding:10px 10px;font-size:12px;font-family:monospace;font-weight:700;text-align:right;white-space:nowrap;">' + (vlTotal>0 ? _fmtBRL(vlTotal) : '—') + '</td>' +
        '<td style="padding:10px 10px;text-align:right;white-space:nowrap;">' + _fmtDisp(r) + '</td>' +
      '</tr>'
    }).join('')

    tbody.querySelectorAll('input[type=checkbox]:not([disabled])').forEach(function(cb) {
      cb.addEventListener('change', function(e) {
        const i = parseInt(e.target.dataset.localidx)
        if (!isNaN(i)) {
          e.target.checked ? _selecionados.add(i) : _selecionados.delete(i)
          _atualizarBarraSel()
          _syncCheckAll()
        }
      })
    })
    _atualizarPaginacao()
    _atualizarBarraSel()
    _syncCheckAll()
    if (typeof lucide !== 'undefined') lucide.createIcons({ nodes: [tbody] })
  }

  function _atualizarPaginacao() {
    const total  = Math.ceil(_filtrados.length / PG)
    const el     = document.getElementById('declPagInfo')
    const pagDiv = document.getElementById('declPaginacao')
    if (el) el.textContent = total > 0 ? 'Pagina ' + (_pagAtual + 1) + ' de ' + total : ''
    if (pagDiv) pagDiv.style.display = total > 1 ? 'flex' : 'none'
  }

  function _atualizarBarraSel() {
    const barra = document.getElementById('declBarraSel')
    const ct    = document.getElementById('declSelContador')
    const n     = _selecionados.size
    if (barra) barra.style.display = n > 0 ? 'flex' : 'none'
    if (ct)    ct.textContent = n + ' item(s) selecionado(s)'
  }

  function _syncCheckAll() {
    const cb = document.getElementById('declCheckAll')
    if (!cb) return
    const ini  = _pagAtual * PG
    const idxs = _filtrados.slice(ini, ini + PG).filter(function(r) { return !_getDisponibilidade(r).bloqueado }).map(function(r) { return r.__localIdx })
    const marc = idxs.filter(function(i) { return _selecionados.has(i) }).length
    cb.checked       = marc > 0 && marc === idxs.length
    cb.indeterminate = marc > 0 && marc < idxs.length
  }

  // ── Popular selects de filtro ─────────────────────────────
  function _popularFiltros() {
    function _unicos(col) {
      const s = new Set(_itens.map(r => String(r[_col(col)]||'').trim()).filter(Boolean))
      return Array.from(s).sort()
    }
    const selClassif = document.getElementById('declFiltroClassif')
    if (selClassif) {
      const prev = selClassif.value
      selClassif.innerHTML = '<option value="">Classificacao</option>'
      _unicos('CLASSIFICACAO').forEach(v => { const o = document.createElement('option'); o.value = v; o.textContent = v; selClassif.appendChild(o) })
      if (prev) selClassif.value = prev
    }
    const selDom = document.getElementById('declFiltroDominio')
    if (selDom) {
      const prev = selDom.value
      selDom.innerHTML = '<option value="">Dominio</option>'
      _unicos('DOMINIO').forEach(v => { const o = document.createElement('option'); o.value = v; o.textContent = v; selDom.appendChild(o) })
      if (prev) selDom.value = prev
    }
    // Filtro DFD
    const selDFD = document.getElementById('declFiltroDFD')
    if (selDFD) {
      const prev = selDFD.value
      selDFD.innerHTML = '<option value="">DFD</option>'
      _unicos('DFD').forEach(v => { const o = document.createElement('option'); o.value = v; o.textContent = v; selDFD.appendChild(o) })
      if (prev) selDFD.value = prev
    }
  }

  // ── Carregar dados do PCA ─────────────────────────────────
  async function _carregar() {
    const sel = document.getElementById('declPcaSelector')
    if (!sel || !sel.value) return
    const lista = typeof window.pcaGetLista === 'function' ? window.pcaGetLista() : []
    const pca   = lista.find(function(p) { return p.id === sel.value })
    if (!pca || !pca.sheetId) {
      const ct = document.getElementById('declContador')
      if (ct) ct.textContent = 'PCA sem planilha configurada'
      return
    }
    const rept = window._reptFiltroAtivo
    try {
      const dadosBrutos = await carregarDadosDoPca(pca)
      _pcaAtual  = pca
      _carregado = true
      const dadosFilt = rept
        ? dadosBrutos.filter(function(r) { const local = String(r[_col('LOCAL')]||'').trim(); return local === rept.codigo || local === rept.nome })
        : dadosBrutos
      _itens = dadosFilt.map(function(r, i) { return Object.assign({}, r, { __localIdx: i }) })
      _selecionados.clear()
      _popularFiltros()
      _aplicarFiltros()
    } catch(e) {
      mostrarToast('Erro ao carregar itens: ' + e.message, 'erro')
    }
  }

  // ── API publica ───────────────────────────────────────────
  window.declFiltrar     = () => _aplicarFiltros()
  window.declTrocarPca   = () => { _carregado=false; _itens=[]; _filtrados=[]; _selecionados.clear(); _saldosEditados={}; _itemBannerAtivo=null; _carregar() }
  window.declLimparFiltros = () => {
    const _s = (id, v) => { const el=document.getElementById(id); if(el) el.value=v }
    _s('declBusca',''); _s('declCampoBusca','todos'); _s('declFiltroClassif',''); _s('declFiltroDominio',''); _s('declFiltroDFD','')
    const b = document.getElementById('declBuscaLimpar'); if(b) b.style.display='none'
    _pagAtual=0; _aplicarFiltros()
  }
  window.declToggleTodos = function(marcar) {
    const ini = _pagAtual * PG
    _filtrados.slice(ini, ini+PG).forEach(function(r) {
      if (!_getDisponibilidade(r).bloqueado) { marcar ? _selecionados.add(r.__localIdx) : _selecionados.delete(r.__localIdx) }
    })
    _renderizar()
  }
  window.declDesmarcarTodos = function() { _selecionados.clear(); _renderizar() }
  window.declPaginar = function(dir) {
    const total = Math.ceil(_filtrados.length/PG); const nova = _pagAtual+dir
    if (nova>=0 && nova<total) { _pagAtual=nova; _renderizar() }
  }

  // ══════════════════════════════════════════════════════════
  //  BANNER DE DETALHE — Abrir com campos editáveis de saldo
  // ══════════════════════════════════════════════════════════

  // Abre o itemDetalheOverlay em modo "declaracao":
  //   - Mostra campos editaveis de saldo valor e saldo qtd
  //   - Exibe botao "Salvar Saldos" no footer
  //   - Vincula edicao ao _saldosEditados[item.__localIdx]
  window.declAbrirBannerItem = function(localIdx) {
    const r = _itens.find(x => x.__localIdx === localIdx)
    if (!r) return
    _itemBannerAtivo = r

    const overlay = document.getElementById('itemDetalheOverlay')
    if (!overlay) return

    const seq      = r[_col('SEQUENCIAL')] || '—'
    const produto  = String(r[_col('PRODUTO')] || 'Item sem nome')
    const vlTotal  = parseFloat(r[_col('VALOR_TOTAL')]) || 0
    const vlUnit   = parseFloat(r[_col('VALOR_UNIT')])  || 0
    const qtdTotal = parseFloat(r[_col('QUANTIDADE')])  || 0
    const d        = _getDisponibilidade(r)

    // Recupera edicao previa deste item (se o usuario ja editou antes)
    const prev   = _saldosEditados[localIdx] || {}
    const vlIni  = prev.vlEditado  !== undefined ? prev.vlEditado  : d.disponivel
    const qtdIni = prev.qtdEditada !== undefined ? prev.qtdEditada : (d.disponQtde !== null ? d.disponQtde : qtdTotal)

    document.getElementById('itemDetalheTag').textContent      = 'SEQ. ' + seq
    document.getElementById('itemDetalheTitulo').textContent   = produto

    // Muda hint do footer para contexto de declaracao
    const hint = document.getElementById('itemDetalheFooterHint')
    if (hint) { hint.innerHTML = '<i data-lucide="pencil" style="width:12px;height:12px;"></i> Edite os saldos e salve para vincular ao item' }

    // Exibe botao Salvar Saldos
    const btnSalvar = document.getElementById('itemDetalheBtnSalvarSaldos')
    if (btnSalvar) btnSalvar.style.display = 'inline-flex'

    // Monta secao editavel de saldo
    const temSaldoVl  = d.tipo === 'SALDO' || d.tipo === 'AMBOS' || d.tipo === ''
    const temSaldoQtd = d.tipo === 'QTDE'  || d.tipo === 'AMBOS'

    const inputVlHtml = temSaldoVl ? `
      <div class="id-campo" style="grid-column:1/-1;">
        <span class="id-campo-label" style="color:#059669;">
          <i data-lucide="edit-3" style="width:11px;height:11px;display:inline;"></i>
          Valor a Declarar (maximo: ${_fmtBRL(vlTotal||0)})
        </span>
        <div style="display:flex;gap:8px;align-items:center;margin-top:5px;">
          <input type="number" id="declBannerInpVl"
            min="0.01" max="${vlTotal}" step="0.01" value="${vlIni.toFixed ? vlIni.toFixed(2) : vlIni}"
            style="flex:1;max-width:200px;padding:9px 12px;border:1.5px solid rgba(5,150,105,.4);
                   border-radius:9px;background:var(--surface);color:var(--text);
                   font-size:14px;font-weight:700;outline:none;"
            onfocus="this.style.borderColor='#059669'" onblur="this.style.borderColor='rgba(5,150,105,.4)'"
            oninput="declBannerValidarVl(this,${vlTotal})">
          <span style="font-size:12px;color:var(--text-muted);">de ${_fmtBRL(vlTotal||0)}</span>
        </div>
        <div id="declBannerErrVl" style="font-size:11px;color:#dc2626;margin-top:3px;display:none;"></div>
      </div>` : ''

    const inputQtdHtml = temSaldoQtd ? `
      <div class="id-campo" style="grid-column:1/-1;">
        <span class="id-campo-label" style="color:#059669;">
          <i data-lucide="edit-3" style="width:11px;height:11px;display:inline;"></i>
          Quantidade a Declarar (maximo: ${qtdTotal})
        </span>
        <div style="display:flex;gap:8px;align-items:center;margin-top:5px;">
          <input type="number" id="declBannerInpQtd"
            min="1" max="${qtdTotal}" step="1" value="${Math.floor(qtdIni)||1}"
            style="max-width:140px;padding:9px 12px;border:1.5px solid rgba(5,150,105,.4);
                   border-radius:9px;background:var(--surface);color:var(--text);
                   font-size:14px;font-weight:700;outline:none;"
            onfocus="this.style.borderColor='#059669'" onblur="this.style.borderColor='rgba(5,150,105,.4)'"
            oninput="declBannerValidarQtd(this,${qtdTotal})">
          <span style="font-size:12px;color:var(--text-muted);">de ${qtdTotal}</span>
        </div>
        <div id="declBannerErrQtd" style="font-size:11px;color:#dc2626;margin-top:3px;display:none;"></div>
      </div>` : ''

    const editSec = (temSaldoVl || temSaldoQtd) ? `
      <div class="id-secao" style="border:1.5px solid rgba(5,150,105,.2);border-radius:12px;background:rgba(5,150,105,.03);padding:14px 16px;">
        <div class="id-secao-titulo" style="color:#059669;">
          <i data-lucide="sliders" style="width:12px;height:12px;"></i>
          Saldos para esta Declaracao
        </div>
        <div class="id-grid">
          ${inputVlHtml}
          ${inputQtdHtml}
        </div>
      </div>` : ''

    document.getElementById('itemDetalheBody').innerHTML = `
      <div class="id-produto-destaque">
        <div class="id-produto-destaque-label">Produto / Servico</div>
        <div class="id-produto-destaque-nome">${produto}</div>
      </div>
      <div class="id-secao">
        <div class="id-secao-titulo"><i data-lucide="fingerprint" style="width:12px;height:12px;"></i> Identificacao</div>
        <div class="id-grid">
          <div class="id-campo"><span class="id-campo-label">Sequencial</span><span class="id-campo-valor">${seq}</span></div>
          <div class="id-campo"><span class="id-campo-label">Codigo</span><span class="id-campo-valor">${r[_col('CODIGO')]||'—'}</span></div>
          <div class="id-campo"><span class="id-campo-label">Local</span><span class="id-campo-valor">${r[_col('LOCAL')]||'—'}</span></div>
          <div class="id-campo"><span class="id-campo-label">Unidade</span><span class="id-campo-valor">${r[_col('UNIDADE')]||'—'}</span></div>
          <div class="id-campo"><span class="id-campo-label">Classificacao</span><span class="id-campo-valor">${r[_col('CLASSIFICACAO')]||'—'}</span></div>
          <div class="id-campo"><span class="id-campo-label">DFD</span><span class="id-campo-valor">${r[_col('DFD')]||'—'}</span></div>
        </div>
      </div>
      <div class="id-secao">
        <div class="id-secao-titulo"><i data-lucide="banknote" style="width:12px;height:12px;"></i> Valores e Quantidades</div>
        <div class="id-grid">
          <div class="id-campo"><span class="id-campo-label">Quantidade Total</span><span class="id-campo-valor">${qtdTotal||'—'}</span></div>
          <div class="id-campo"><span class="id-campo-label">Valor Unitario</span><span class="id-campo-valor">${vlUnit>0?vlUnit.toLocaleString('pt-BR',{style:'currency',currency:'BRL'}):'—'}</span></div>
          <div class="id-campo"><span class="id-campo-valor" style="font-size:15px;font-weight:800;color:var(--accent);">${vlTotal>0?vlTotal.toLocaleString('pt-BR',{style:'currency',currency:'BRL'}):'—'}</span><span class="id-campo-label">Valor Total</span></div>
          <div class="id-campo"><span class="id-campo-label">Saldo Disp. (Valor)</span><span class="id-campo-valor" style="color:${d.disponivel>0?'#059669':'#dc2626'};font-weight:700;">${temSaldoVl&&d.disponivel>0?d.disponivel.toLocaleString('pt-BR',{style:'currency',currency:'BRL'}):'—'}</span></div>
          <div class="id-campo"><span class="id-campo-label">Saldo Disp. (Qtd)</span><span class="id-campo-valor" style="color:${d.disponQtde>0?'#059669':'#dc2626'};font-weight:700;">${temSaldoQtd&&d.disponQtde>0?d.disponQtde+' un.':'—'}</span></div>
          <div class="id-campo"><span class="id-campo-label">Data Contratacao</span><span class="id-campo-valor">${r[_col('DATA')]||'—'}</span></div>
        </div>
      </div>
      ${editSec}
    `

    overlay.classList.add('aberto')
    if (typeof lucide !== 'undefined') lucide.createIcons({ nodes: [document.getElementById('itemDetalheBody'), document.querySelector('.id-footer')] })

    overlay._clickHandler = e => { if (e.target === overlay) _declFecharBannerItem() }
    overlay.addEventListener('click', overlay._clickHandler)
    overlay._keyHandler = e => { if (e.key === 'Escape') _declFecharBannerItem() }
    document.addEventListener('keydown', overlay._keyHandler)
  }

  // Fecha o banner e restaura o footer padrao
  function _declFecharBannerItem() {
    const overlay = document.getElementById('itemDetalheOverlay')
    if (!overlay) return
    overlay.classList.remove('aberto')
    if (overlay._clickHandler) overlay.removeEventListener('click', overlay._clickHandler)
    if (overlay._keyHandler)   document.removeEventListener('keydown', overlay._keyHandler)

    // Restaura footer padrao
    const hint    = document.getElementById('itemDetalheFooterHint')
    const btnSal  = document.getElementById('itemDetalheBtnSalvarSaldos')
    if (hint)   hint.innerHTML = '<i data-lucide="info" style="width:12px;height:12px;"></i> Clique em outra linha para navegar entre os itens'
    if (btnSal) btnSal.style.display = 'none'
    if (typeof lucide !== 'undefined') lucide.createIcons({ nodes: [document.querySelector('.id-footer')] })

    _itemBannerAtivo = null
  }

  // Validadores em tempo real dos inputs do banner
  window.declBannerValidarVl = function(el, max) {
    const err = document.getElementById('declBannerErrVl')
    const v   = parseFloat(el.value)
    if (isNaN(v) || v <= 0) {
      el.style.borderColor = '#dc2626'
      if (err) { err.textContent = 'Informe um valor maior que zero.'; err.style.display = '' }
      return false
    }
    if (v > max) {
      el.style.borderColor = '#dc2626'
      if (err) { err.textContent = 'Maximo: ' + max.toLocaleString('pt-BR',{style:'currency',currency:'BRL'}); err.style.display = '' }
      return false
    }
    el.style.borderColor = '#059669'
    if (err) err.style.display = 'none'
    return true
  }
  window.declBannerValidarQtd = function(el, max) {
    const err = document.getElementById('declBannerErrQtd')
    const v   = parseFloat(el.value)
    if (isNaN(v) || v <= 0) {
      el.style.borderColor = '#dc2626'
      if (err) { err.textContent = 'Informe um valor maior que zero.'; err.style.display = '' }
      return false
    }
    if (v > max) {
      el.style.borderColor = '#dc2626'
      if (err) { err.textContent = 'Maximo: ' + max + ' un.'; err.style.display = '' }
      return false
    }
    el.style.borderColor = '#059669'
    if (err) err.style.display = 'none'
    return true
  }

  // Salva os saldos editados no banner e vincula ao item
  window.declSalvarSaldosDoItem = function() {
    const r = _itemBannerAtivo
    if (!r) return

    const d        = _getDisponibilidade(r)
    const vlTotal  = parseFloat(r[_col('VALOR_TOTAL')]) || 0
    const qtdTotal = parseFloat(r[_col('QUANTIDADE')])  || 0
    const idx      = r.__localIdx
    let ok         = true

    const inpVl  = document.getElementById('declBannerInpVl')
    const inpQtd = document.getElementById('declBannerInpQtd')

    let vlEditado  = d.disponivel
    let qtdEditada = d.disponQtde !== null ? d.disponQtde : qtdTotal

    if (inpVl) {
      if (!window.declBannerValidarVl(inpVl, vlTotal)) { ok = false }
      else vlEditado = parseFloat(inpVl.value)
    }
    if (inpQtd) {
      if (!window.declBannerValidarQtd(inpQtd, qtdTotal)) { ok = false }
      else qtdEditada = parseFloat(inpQtd.value)
    }

    if (!ok) { mostrarToast('Corrija os valores antes de salvar.', 'erro'); return }

    _saldosEditados[idx] = { vlEditado, qtdEditada }
    mostrarToast('Saldos vinculados ao item Seq. ' + (r[_col('SEQUENCIAL')]||'') + '.', 'ok')
    _declFecharBannerItem()
    _renderizar()
  }

  // ── Salvar link da pasta ──────────────────────────────────
  window.declSalvarPasta = async function() {
    const input  = document.getElementById('declPastaLinkInput')
    const status = document.getElementById('declPastaStatus')
    if (!input) return
    const link = input.value.trim()
    if (!link) { if(status){status.textContent='Informe o link da pasta.';status.style.color='#dc2626'} return }
    if (!CONFIG_SHEET_ID) { if(status){status.textContent='PCA_CONFIG nao configurado.';status.style.color='#dc2626'} return }
    if (!WEBAPP_URL)      { if(status){status.textContent='Web App nao configurado.';status.style.color='#dc2626'} return }
    const pcaId = document.getElementById('cfgGlobalPcaSelector')?.value || ''
    if (status) { status.textContent='Salvando...'; status.style.color='var(--text-muted)' }
    try {
      const body = new URLSearchParams({ acao:'salvarLinkDeclaracoes', configId:CONFIG_SHEET_ID, pcaId, link })
      const res  = await fetch(WEBAPP_URL, { method:'POST', mode:'cors', headers:{'Content-Type':'application/x-www-form-urlencoded'}, body:body.toString() })
      const json = await res.json()
      if (!json.ok) throw new Error(json.erro||'Erro')
      _pastaLink = link
      if (status) { status.textContent='Salvo com sucesso.'; status.style.color='#059669' }
      mostrarToast('Pasta Declaracoes salva.', 'ok')
      setTimeout(function(){ if(status) status.textContent='' }, 4000)
    } catch(_) {
      await fetch(WEBAPP_URL + '?' + new URLSearchParams({ acao:'salvarLinkDeclaracoes', configId:CONFIG_SHEET_ID, pcaId, link }), { method:'GET', mode:'no-cors', cache:'no-store' })
      await new Promise(function(r){ setTimeout(r, 1800) })
      _pastaLink = link
      if (status) { status.textContent='Salvo (sem confirmacao).'; status.style.color='#d97706' }
      mostrarToast('Pasta Declaracoes salva.', 'ok')
    }
  }

  // ── Carregar link da pasta ────────────────────────────────
  window.declCarregarPastaLink = async function() {
    const input = document.getElementById('declPastaLinkInput')
    if (!CONFIG_SHEET_ID || !GS_API_KEY) return
    const pcaId = document.getElementById('cfgGlobalPcaSelector')?.value || ''
    try {
      const url = 'https://sheets.googleapis.com/v4/spreadsheets/' + CONFIG_SHEET_ID + '/values/LINK%20DECLARA%C3%87%C3%95ES!A1:B100?valueRenderOption=UNFORMATTED_VALUE&key=' + GS_API_KEY
      const res  = await fetch(url)
      if (!res.ok) return
      const data = await res.json()
      const rows = data.values || []
      const linha = rows.find(function(r) { return String(r[0]||'') === pcaId })
      if (linha && linha[1]) { if (input) input.value = linha[1]; _pastaLink = linha[1] }
      else _pastaLink = ''
    } catch(_) { _pastaLink = '' }
  }

  // ── Gerar declaracao PDF ───────────────────────────────────
  window.declGerarDeclaracao = async function() {
    const n = _selecionados.size
    if (n === 0) { mostrarToast('Selecione pelo menos um item.', 'warn'); return }

    await declCarregarPastaLink()
    if (!_pastaLink) {
      mostrarToast('Configure a pasta de destino em Sync com Drive antes de gerar.', 'erro')
      const input = document.getElementById('declPastaLinkInput')
      if (input) { input.style.borderColor='#dc2626'; input.style.background='rgba(220,38,38,.06)'; setTimeout(() => { input.style.borderColor=''; input.style.background='' }, 4000) }
      cfgMostrarSecao('drive-sync')
      return
    }

    if (typeof window.jspdf === 'undefined' && typeof window.jsPDF === 'undefined') {
      mostrarToast('Biblioteca PDF nao carregada. Recarregue a pagina.', 'erro'); return
    }

    const itensSel = Array.from(_selecionados)
      .map(idx => _itens[idx]).filter(Boolean)
      .sort((a,b) => parseFloat(a[_col('SEQUENCIAL')]||0) - parseFloat(b[_col('SEQUENCIAL')]||0))

    // Bloquear itens esgotados selecionados
    const bloqueados = itensSel.filter(r => _getDisponibilidade(r).bloqueado)
    if (bloqueados.length > 0) {
      mostrarToast(bloqueados.length + ' item(s) esgotado(s) selecionado(s). Desmarque-os antes de prosseguir.', 'erro')
      return
    }

    // Gera PDF diretamente — os saldos foram editados no banner (ou usam valores padrao)
    await _gerarPDF(itensSel, null)
  }

  // ── Núcleo de geração do PDF ──────────────────────────────
  async function _gerarPDF(itensSel, _unused) {
    const pca      = _pcaAtual
    const sessao   = typeof window.loginGetSessao === 'function' ? window.loginGetSessao() : null
    const rept     = window._reptFiltroAtivo
    const reptNome = rept ? (rept.nome||rept.codigo) : (itensSel[0] ? String(itensSel[0][_col('LOCAL')]||'') : '')
    const ano      = pca?.ano || new Date().getFullYear()
    const vlTotal  = itensSel.reduce(function(s,r){ return s+(parseFloat(r[_col('VALOR_TOTAL')])||0) }, 0)

    const declId    = String(Date.now()).slice(-8)
    const codAutent = _gerarCodAutenticidade(declId, ano)
    const agora     = new Date()
    const dataISO   = agora.toISOString()
    const dataFmt   = agora.toLocaleDateString('pt-BR', {day:'2-digit',month:'long',year:'numeric'})
    const horaFmt   = agora.toLocaleTimeString('pt-BR', {hour:'2-digit',minute:'2-digit',second:'2-digit'})

    const btn = document.getElementById('declBtnGerar')
    if (btn) { btn.disabled=true; btn.innerHTML='<i data-lucide="loader" style="width:14px;height:14px;"></i> Gerando...' }

    try {
      const { jsPDF } = window.jspdf || { jsPDF: window.jsPDF }
      const doc = new jsPDF({ orientation:'portrait', unit:'mm', format:'a4' })
      const W=210, H=297, ML=20, MR=20, TW=170
      const AZUL=[30,42,74], VERDE=[5,150,105], CINZA=[100,116,139], BRANCO=[255,255,255]

      doc.setFillColor(...AZUL); doc.rect(0,0,W,18,'F')
      doc.setTextColor(...BRANCO); doc.setFont('helvetica','bold'); doc.setFontSize(8)
      doc.text('PREFEITURA MUNICIPAL DE RIO VERDE — PLANO DE CONTRATAÇÕES ANUAL', W/2, 11, {align:'center'})

      doc.setFillColor(240,242,247); doc.rect(ML,22,TW,20,'F')
      doc.setDrawColor(...VERDE); doc.setLineWidth(0.8); doc.line(ML,22,ML,42)
      doc.setTextColor(...AZUL); doc.setFont('helvetica','bold'); doc.setFontSize(12)
      doc.text('DEMONSTRAÇÃO DA PREVISÃO DA CONTRATAÇÃO NO PLANO DE CONTRATAÇÕES ANUAL', W/2, 30, {align:'center',maxWidth:TW-4})
      doc.setFont('helvetica','normal'); doc.setFontSize(9); doc.setTextColor(...CINZA)
      doc.text('Plano de Contratações Anual ' + ano + ' — ' + (pca?.nome||''), W/2, 38, {align:'center'})

      let y = 50
      doc.setTextColor(...AZUL); doc.setFont('helvetica','normal'); doc.setFontSize(9.5)
      const t1 = 'A presente contratação, destinada a atender às demandas da ' + (reptNome||'unidade demandante') + ', encontra-se devidamente alinhada aos objetivos estratégicos da Administração Municipal.'
      const l1 = doc.splitTextToSize(t1, TW); doc.text(l1,ML,y); y+=l1.length*5.5+4

      const t2 = 'O fornecimento dos itens é essencial para o adequado funcionamento das unidades administrativas e operacionais do Município, garantindo suporte às atividades institucionais desenvolvidas no âmbito da Prefeitura, bem como assegurando a continuidade e a eficiência dos serviços públicos prestados.'
      const l2 = doc.splitTextToSize(t2, TW); doc.text(l2,ML,y); y+=l2.length*5.5+4

      const t3 = 'A demanda encontra-se regularmente prevista no Plano de Contratações Anual (PCA), conforme os sequenciais e respectivos IDs constantes na tabela a seguir, os quais identificam precisamente os itens a serem contratados:'
      const l3 = doc.splitTextToSize(t3, TW); doc.text(l3,ML,y); y+=l3.length*5.5+6

      // Tabela PDF — inclui coluna Qtd. Declarada se houver edicao de qtd
      const temQtdDecl = itensSel.some(r => {
        const tipo = String(r[_col('TIPO_CONTROLE')]||'').trim().toUpperCase()
        return tipo === 'QTDE' || tipo === 'AMBOS'
      })
      const cabTab = temQtdDecl
        ? [['Seq.','ID Protocolo','Item / Servico','Qtd. Total','Qtd. Decl.','Valor Total']]
        : [['Sequencial','ID Protocolo','Item / Servico','Qtd.','Valor Total']]

      const bodyTab = itensSel.map(r => {
        const idx     = r.__localIdx
        const edit    = _saldosEditados[idx] || {}
        const qtdDecl = edit.qtdEditada !== undefined ? String(edit.qtdEditada) : String(parseFloat(r[_col('QUANTIDADE')])||'—')
        if (temQtdDecl) {
          return [
            String(r[_col('SEQUENCIAL')]||''),
            String(r[_col('ID_PROTO')]||'—'),
            String(r[_col('PRODUTO')]||''),
            String(parseFloat(r[_col('QUANTIDADE')])||'—'),
            qtdDecl,
            _fmtBRL(parseFloat(r[_col('VALOR_TOTAL')])||0)
          ]
        }
        return [
          String(r[_col('SEQUENCIAL')]||''),
          String(r[_col('ID_PROTO')]||'—'),
          String(r[_col('PRODUTO')]||''),
          String(parseFloat(r[_col('QUANTIDADE')])||'—'),
          _fmtBRL(parseFloat(r[_col('VALOR_TOTAL')])||0)
        ]
      })

      const footTab = temQtdDecl
        ? [['','','TOTAL GERAL (' + itensSel.length + ' item(s))','','', _fmtBRL(vlTotal)]]
        : [['','','TOTAL GERAL (' + itensSel.length + ' item(s))','', _fmtBRL(vlTotal)]]

      const colStyles = temQtdDecl
        ? {0:{cellWidth:20,halign:'center'},1:{cellWidth:24,halign:'center'},2:{cellWidth:64,halign:'left'},3:{cellWidth:16,halign:'center'},4:{cellWidth:18,halign:'center'},5:{cellWidth:28,halign:'right'}}
        : {0:{cellWidth:24,halign:'center'},1:{cellWidth:28,halign:'center'},2:{cellWidth:80,halign:'left'},3:{cellWidth:14,halign:'center'},4:{cellWidth:24,halign:'right'}}

      doc.autoTable({
        startY:y, head:cabTab, body:bodyTab, foot:footTab, theme:'grid',
        headStyles:{fillColor:AZUL,textColor:BRANCO,fontStyle:'bold',fontSize:8,halign:'center'},
        footStyles:{fillColor:[240,242,247],textColor:AZUL,fontStyle:'bold',fontSize:8},
        bodyStyles:{fontSize:8,textColor:[30,42,74]},
        alternateRowStyles:{fillColor:[248,249,252]},
        columnStyles:colStyles,
        tableWidth:TW, margin:{left:ML,right:MR}, showHead:'firstPage', showFoot:'lastPage',
        didDrawPage:function(d){
          if(d.pageNumber>1){
            doc.setFillColor(...AZUL);doc.rect(0,0,W,12,'F')
            doc.setTextColor(...BRANCO);doc.setFont('helvetica','bold');doc.setFontSize(7)
            doc.text('PREFEITURA MUNICIPAL DE RIO VERDE — PLANO DE CONTRATAÇÕES ANUAL',W/2,8,{align:'center'})
          }
        }
      })

      y = doc.lastAutoTable.finalY + 10
      if (y > H-70) { doc.addPage(); y=30 }

      doc.setTextColor(...AZUL); doc.setFont('helvetica','normal'); doc.setFontSize(9.5)
      const t4 = 'Dessa forma, resta evidenciado que a contratação encontra-se compatível com o planejamento anual das contratações, atendendo ao disposto no artigo 12 da Lei n.º 14.133/2021, assegurando a adequada vinculação entre a demanda identificada, o Plano de Contratações Anual e a futura contratação.'
      const l4 = doc.splitTextToSize(t4, TW); doc.text(l4,ML,y); y+=l4.length*5.5+14

      doc.setFont('helvetica','normal'); doc.setFontSize(9); doc.setTextColor(...CINZA)
      doc.text('Rio Verde — GO, ' + dataFmt + ', às ' + horaFmt, ML, y); y+=16

      const userNome = sessao?.nome||sessao?.matricula||''
      const userMatr = sessao?.matricula||''
      if (y > H-50) { doc.addPage(); y=30 }
      doc.setDrawColor(...CINZA); doc.setLineWidth(0.3); doc.line(ML,y,ML+90,y); y+=5
      doc.setFont('helvetica','bold'); doc.setFontSize(9); doc.setTextColor(...AZUL)
      if (userNome) doc.text(userNome,ML,y); y+=4.5
      doc.setFont('helvetica','normal'); doc.setFontSize(8); doc.setTextColor(...CINZA)
      if (reptNome) doc.text(reptNome,ML,y)
      if (userMatr) { y+=4; doc.text('Matricula: '+userMatr,ML,y) }

      const totalPgs = doc.internal.getNumberOfPages()
      for (let p=1; p<=totalPgs; p++) {
        doc.setPage(p)
        doc.setFont('helvetica','normal'); doc.setFontSize(7); doc.setTextColor(...CINZA)
        doc.text('Pag. '+p+' / '+totalPgs, W-MR, H-8, {align:'right'})
        doc.text('Plano de Contratações Anual — Rio Verde/GO', ML, H-8)
        if (p === totalPgs) {
          doc.setFillColor(245,246,250); doc.rect(ML,H-22,TW,10,'F')
          doc.setDrawColor(...CINZA); doc.setLineWidth(0.2); doc.rect(ML,H-22,TW,10,'S')
          doc.setFont('helvetica','bold'); doc.setFontSize(7); doc.setTextColor(...AZUL)
          doc.text('Codigo de Autenticidade: ' + codAutent, ML+3, H-16)
          doc.setFont('helvetica','normal'); doc.setFontSize(6.5); doc.setTextColor(...CINZA)
          doc.text('Documento gerado pelo Sistema PCA — Prefeitura Municipal de Rio Verde/GO', ML+3, H-12)
        }
      }

      const nomeArquivo = 'DECLARACAO_PCA_' + ano + '_' + declId + '.pdf'
      doc.save(nomeArquivo)

      _abaterERegistrar({
        id:declId, codAutent,
        pcaId:pca?.id||'', pcaNome:pca?.nome||'', ano:String(ano),
        reparticao:reptNome, itens:itensSel,
        vlTotal, usuario:userNome, matricula:userMatr,
        arquivo:nomeArquivo, dataISO, dataFmt, horaFmt
      })
      mostrarToast('Declaracao gerada: ' + nomeArquivo, 'ok')
      _selecionados.clear(); _renderizar()
    } catch(e) {
      console.error('[DECL]', e)
      mostrarToast('Erro ao gerar PDF: ' + e.message, 'erro')
    } finally {
      if (btn) {
        btn.disabled = false
        btn.innerHTML = '<i data-lucide="file-text" style="width:14px;height:14px;"></i> Gerar Declaracao PDF'
        if (typeof lucide !== 'undefined') lucide.createIcons({ nodes: [btn] })
      }
    }
  }

  // ── Abater itens e registrar declaracao ───────────────────
  // TRAVAMENTO: ao declarar, copia vlTotal → SALDO_UTIL e qtd → QTDE_UTIL
  // Isso impede o item de ser usado novamente (bloqueio automatico)
  async function _abaterERegistrar(info) {
    if (!WEBAPP_URL || !CONFIG_SHEET_ID) return

    const abatimentos = info.itens.map(r => {
      const tipo     = String(r[_col('TIPO_CONTROLE')]||'').trim().toUpperCase()
      const vlTotal  = parseFloat(r[_col('VALOR_TOTAL')])||0
      const qtdTotal = parseFloat(r[_col('QUANTIDADE')])||0
      const idx      = r.__localIdx

      // Recupera saldo editado pelo usuario no banner (se houver)
      const edit     = _saldosEditados[idx] || {}
      const vlDecl   = edit.vlEditado  !== undefined ? edit.vlEditado  : vlTotal
      const qtdDecl  = edit.qtdEditada !== undefined ? edit.qtdEditada : qtdTotal

      // Travamento: grava o valor declarado em SALDO_UTIL e a qtd declarada em QTDE_UTIL
      // Isso bloqueia o item automaticamente (SALDO_UTIL >= VALOR_TOTAL ou QTDE_UTIL >= QUANTIDADE)
      let novoSaldo = null, novaQtde = null
      if (tipo === 'SALDO' || tipo === 'AMBOS' || tipo === '') novoSaldo = vlDecl
      if (tipo === 'QTDE'  || tipo === 'AMBOS') novaQtde = qtdDecl

      return {
        seq:          String(r[_col('SEQUENCIAL')]||''),
        tipo,
        saldo:        novoSaldo !== null ? String(novoSaldo) : 'NULL',
        qtde:         novaQtde  !== null ? String(novaQtde)  : 'NULL',
        vlDeclarado:  vlDecl,
        qtdDeclarada: qtdDecl,
      }
    })

    // Monta itensJson enriquecido para rastreabilidade
    const itensJson = info.itens.map(r => {
      const d        = _getDisponibilidade(r)
      const idx      = r.__localIdx
      const edit     = _saldosEditados[idx] || {}
      const vlTotal  = parseFloat(r[_col('VALOR_TOTAL')])||0
      const qtdTotal = parseFloat(r[_col('QUANTIDADE')])||0
      const vlDecl   = edit.vlEditado  !== undefined ? edit.vlEditado  : vlTotal
      const qtdDecl  = edit.qtdEditada !== undefined ? edit.qtdEditada : qtdTotal

      const saldoRestanteVl  = (d.tipo==='SALDO'||d.tipo==='AMBOS'||d.tipo==='') ? Math.max(0, vlTotal  - vlDecl)  : null
      const saldoRestanteQtd = (d.tipo==='QTDE' ||d.tipo==='AMBOS')              ? Math.max(0, qtdTotal - qtdDecl) : null

      return {
        seq:             r[_col('SEQUENCIAL')],
        id:              r[_col('ID_PROTO')],
        prod:            r[_col('PRODUTO')],
        vlTotal:         vlTotal,
        qtdTotal:        qtdTotal,
        vlDeclarado:     vlDecl,
        qtdDeclarada:    qtdDecl,
        saldoRestanteVl,
        saldoRestanteQtd,
        tipo:            r[_col('TIPO_CONTROLE')],
        dfd:             r[_col('DFD')]||'',
      }
    })

    const seqList = info.itens.map(r => String(r[_col('SEQUENCIAL')]||'')).join(', ')

    try {
      const body = new URLSearchParams({
        acao:'registrarDeclaracaoV2', configId:CONFIG_SHEET_ID,
        declId:info.id, codAutenticidade:info.codAutent,
        pcaId:info.pcaId, pcaNome:info.pcaNome, ano:info.ano,
        reparticao:info.reparticao, usuario:info.usuario, matricula:info.matricula,
        qtdItens:String(info.itens.length), vlTotal:String(info.vlTotal),
        sequenciais:seqList, arquivo:info.arquivo,
        dataCriacao:info.dataISO, dataFmt:info.dataFmt, horaFmt:info.horaFmt,
        abatimentosJson:JSON.stringify(abatimentos),
        itensJson:JSON.stringify(itensJson),
      })
      await fetch(WEBAPP_URL, { method:'POST', mode:'cors', headers:{'Content-Type':'application/x-www-form-urlencoded'}, body:body.toString() })
        .catch(() => fetch(WEBAPP_URL+'?acao=registrarDeclaracaoV2&configId='+CONFIG_SHEET_ID+'&declId='+info.id, { method:'GET', mode:'no-cors', cache:'no-store' }))

      // Limpa saldos editados dos itens declarados
      info.itens.forEach(r => { delete _saldosEditados[r.__localIdx] })

      setTimeout(() => { if (_pcaAtual) { _carregado=false; _carregar() } }, 2500)
    } catch(e) {
      console.warn('[DECL] Registro falhou (nao critico):', e.message)
    }
  }

  // ══════════════════════════════════════════════════════════
  //  MODULO CONSULTA DECLARACAO
  // ══════════════════════════════════════════════════════════

  function _cdSetStatus(msg, tipo) {
    const el = document.getElementById('cdeclStatus')
    if (!el) return
    const cores = { ok:'#dcfce7', erro:'#fee2e2', info:'#eff6ff', '':'var(--surface2)' }
    const txts  = { ok:'#166534', erro:'#991b1b', info:'#1e40af', ''  :'var(--text-muted)' }
    el.style.display=msg?'block':'none'; el.style.background=cores[tipo]||cores['']
    el.style.color=txts[tipo]||txts['']
    el.textContent = msg
  }

  window.cdeclCarregar = async function() {
    if (!CONFIG_SHEET_ID || !GS_API_KEY) { _cdSetStatus('PCA_CONFIG ou API Key nao configurados.','erro'); return }
    const btn = document.getElementById('cdeclBtnAtualizar')
    if (btn) btn.disabled = true
    _cdSetStatus('Carregando declaracoes...','info')
    try {
      const url = 'https://sheets.googleapis.com/v4/spreadsheets/' + CONFIG_SHEET_ID + '/values/DECLARA%C3%87%C3%95ES%20FEITAS!A1:Z500?valueRenderOption=FORMATTED_VALUE&key=' + GS_API_KEY
      const res  = await fetch(url)
      if (!res.ok) {
        const e = await res.json().catch(function(){return {}})
        if (res.status===400||res.status===404) {
          _cdSetStatus('Nenhuma declaracao encontrada. A aba sera criada ao gerar a primeira.','info')
          _cdDecls=[]; _cdFiltrados=[]; _cdRenderTabela(); return
        }
        throw new Error(e?.error?.message||'HTTP '+res.status)
      }
      const data = await res.json()
      const rows = data.values||[]
      if (rows.length < 2) {
        _cdSetStatus('Nenhuma declaracao registrada ainda.','info')
        _cdDecls=[]; _cdFiltrados=[]; _cdRenderTabela(); return
      }
      const cab = rows[0]
      _cdDecls = rows.slice(1).map(function(r){ const o={}; cab.forEach(function(h,i){ o[String(h).trim()]=(r[i]??'').toString().trim() }); return o }).reverse()
      _cdSetStatus('','')
      _cdPopularFiltros()
      _cdAplicarFiltros()
    } catch(e) {
      _cdSetStatus('Erro ao carregar: '+e.message,'erro'); console.error('[CDECL]',e)
    } finally {
      if (btn) btn.disabled = false
    }
  }

  function _cdPopularFiltros() {
    const selAno = document.getElementById('cdeclFiltroAno')
    if (selAno) {
      const prev = selAno.value
      const anos = Array.from(new Set(_cdDecls.map(function(d){return d['ANO']||''}).filter(Boolean))).sort().reverse()
      selAno.innerHTML = '<option value="">Todos os anos</option>'
      anos.forEach(function(a){ const o=document.createElement('option'); o.value=a; o.textContent=a; selAno.appendChild(o) })
      if (prev) selAno.value = prev
    }
    const selR = document.getElementById('cdeclFiltroRept')
    if (selR) {
      const prev = selR.value
      const repts = Array.from(new Set(_cdDecls.map(function(d){return d['REPARTICAO']||''}).filter(Boolean))).sort()
      selR.innerHTML = '<option value="">Todas as reparticoes</option>'
      repts.forEach(function(r){ const o=document.createElement('option'); o.value=r; o.textContent=r; selR.appendChild(o) })
      if (prev) selR.value = prev
    }
  }

  function _cdAplicarFiltros() {
    const busca = (document.getElementById('cdeclBusca')?.value||'').toLowerCase().trim()
    const ano   = document.getElementById('cdeclFiltroAno')?.value||''
    const rept  = document.getElementById('cdeclFiltroRept')?.value||''
    _cdFiltrados = _cdDecls.filter(function(d) {
      if (ano  && (d['ANO']||'')!==ano)   return false
      if (rept && (d['REPARTICAO']||'')!==rept) return false
      if (busca && !Object.values(d).join(' ').toLowerCase().includes(busca)) return false
      return true
    })
    _cdPag = 0; _cdRenderTabela()
  }

  function _cdFmtDT(v) {
    if (!v) return '—'
    const dt = new Date(v)
    if (!isNaN(dt)) return dt.toLocaleString('pt-BR',{day:'2-digit',month:'2-digit',year:'numeric',hour:'2-digit',minute:'2-digit'})
    return v
  }

  function _cdRenderTabela() {
    const tbody  = document.getElementById('cdeclTbody')
    const pagDiv = document.getElementById('cdeclPaginacao')
    const pagInf = document.getElementById('cdeclPagInfo')
    if (!tbody) return
    const ini   = _cdPag * CD_PG
    const pag   = _cdFiltrados.slice(ini, ini+CD_PG)
    const total = Math.ceil(_cdFiltrados.length/CD_PG)
    if (pagInf) pagInf.textContent = total>0 ? 'Pagina '+(_cdPag+1)+' de '+total : ''
    if (pagDiv) pagDiv.style.display = total>1 ? 'flex' : 'none'
    if (pag.length === 0) {
      tbody.innerHTML = '<tr><td colspan="8" style="text-align:center;padding:48px;color:var(--text-muted);">' + (_cdDecls.length===0?'Nenhuma declaracao encontrada.':'Nenhum resultado para os filtros aplicados.') + '</td></tr>'
      return
    }
    tbody.innerHTML = pag.map(function(d) {
      const cod = d['CODIGO_AUTENTICIDADE']||d['COD_AUTENTICIDADE']||'—'
      const vlFmt = (parseFloat(d['VALOR_TOTAL'])||0).toLocaleString('pt-BR',{style:'currency',currency:'BRL'})
      const jsonStr = JSON.stringify(JSON.stringify(d))
      return '<tr style="border-bottom:1px solid var(--border);transition:background .12s;" onmouseover="this.style.background=\'var(--hover)\'" onmouseout="this.style.background=\'\'">' +
        '<td style="padding:10px 14px;"><div style="font-family:monospace;font-size:12px;font-weight:700;color:var(--accent);">' + (d['ID']||'—') + '</div><div style="font-size:10px;color:#047857;font-family:monospace;margin-top:2px;word-break:break-all;">' + cod + '</div></td>' +
        '<td style="padding:10px 10px;font-size:12px;white-space:nowrap;">' + _cdFmtDT(d['DATA_CRIACAO']) + '</td>' +
        '<td style="padding:10px 10px;font-size:12px;"><div style="font-weight:700;color:var(--text);">' + (d['PCA_NOME']||'—') + '</div><div style="font-size:11px;color:var(--text-muted);">' + (d['ANO']||'') + '</div></td>' +
        '<td style="padding:10px 10px;font-size:12px;">' + (d['REPARTICAO']||'—') + '</td>' +
        '<td style="padding:10px 10px;font-size:12px;"><div>' + (d['USUARIO']||'—') + '</div><div style="font-size:11px;color:var(--text-muted);">' + (d['MATRICULA']?'Mat. '+d['MATRICULA']:'') + '</div></td>' +
        '<td style="padding:10px 10px;text-align:center;font-size:13px;font-weight:700;color:var(--accent);">' + (d['QTD_ITENS']||'—') + '</td>' +
        '<td style="padding:10px 10px;text-align:right;font-family:monospace;font-size:12px;font-weight:700;">' + vlFmt + '</td>' +
        '<td style="padding:10px 14px;text-align:center;"><button onclick="cdeclAbrirModal(' + jsonStr + ')" style="padding:6px 12px;border:1.5px solid #047857;border-radius:7px;background:none;color:#047857;font-size:12px;font-weight:700;cursor:pointer;display:inline-flex;align-items:center;gap:5px;white-space:nowrap;"><i data-lucide="eye" style="width:12px;height:12px;"></i> Ver</button></td>' +
      '</tr>'
    }).join('')
    if (typeof lucide !== 'undefined') lucide.createIcons({ nodes: [tbody] })
  }

  window.cdeclFiltrar       = function() { _cdAplicarFiltros() }
  window.cdeclLimparFiltros = function() {
    const _s = function(id,v){ const el=document.getElementById(id); if(el) el.value=v }
    _s('cdeclBusca',''); _s('cdeclFiltroAno',''); _s('cdeclFiltroRept',''); _cdAplicarFiltros()
  }
  window.cdeclPaginar = function(dir) {
    const total = Math.ceil(_cdFiltrados.length/CD_PG); const nova=_cdPag+dir
    if (nova>=0&&nova<total) { _cdPag=nova; _cdRenderTabela() }
  }

  window.cdeclAbrirModal = function(jsonStr) {
    const d      = JSON.parse(jsonStr)
    _cdModalReg  = d
    const modal  = document.getElementById('cdeclModal')
    const title  = document.getElementById('cdeclModalTitle')
    const body   = document.getElementById('cdeclModalBody')
    if (!modal) return
    const cod   = d['CODIGO_AUTENTICIDADE']||d['COD_AUTENTICIDADE']||'—'
    const vlFmt = (parseFloat(d['VALOR_TOTAL'])||0).toLocaleString('pt-BR',{style:'currency',currency:'BRL'})
    if (title) title.textContent = 'Declaracao #' + (d['ID']||'—') + ' — ' + (d['PCA_NOME']||'') + ' ' + (d['ANO']||'')

    let itensHtml = ''
    try {
      const itens = JSON.parse(d['ITENS_JSON']||'[]')
      if (itens.length > 0) {
        // Detecta se declaracao possui controle de quantidade
        const temQtdDecl = itens.some(function(it){ return it.qtdDeclarada !== undefined && it.qtdDeclarada !== null })
        const thExtra = temQtdDecl
          ? '<th style="padding:8px 12px;text-align:right;font-size:11px;font-weight:700;color:var(--th-color);">Qtd. Decl.</th>' +
            '<th style="padding:8px 12px;text-align:right;font-size:11px;font-weight:700;color:var(--th-color);">Saldo Rest.</th>'
          : ''
        const rows = itens.map(function(it) {
          const qtdDecl   = (it.qtdDeclarada !== undefined && it.qtdDeclarada !== null) ? it.qtdDeclarada : (it.qtd||'—')
          const saldoRest = it.saldoRestante !== undefined && it.saldoRestante !== null ? it.saldoRestante : null
          const saldoCor  = saldoRest === 0 ? '#dc2626' : saldoRest > 0 ? '#059669' : 'var(--text-muted)'
          const saldoTxt  = saldoRest !== null ? (saldoRest + ' un.') : '—'
          const tdExtra = temQtdDecl
            ? '<td style="padding:7px 12px;text-align:right;font-weight:700;color:#059669;">' + qtdDecl + '</td>' +
              '<td style="padding:7px 12px;text-align:right;font-weight:700;color:' + saldoCor + ';">' + saldoTxt + '</td>'
            : ''
          return (
            '<tr style="border-top:1px solid var(--border);">' +
              '<td style="padding:7px 12px;font-family:monospace;font-weight:700;color:var(--accent);">' + (it.seq||'—') + '</td>' +
              '<td style="padding:7px 12px;font-size:11px;color:var(--text-muted);font-family:monospace;">' + (it.id||'—') + '</td>' +
              '<td style="padding:7px 12px;">' + (it.prod||'—') + '</td>' +
              '<td style="padding:7px 12px;text-align:right;">' + (it.qtd||'—') + '</td>' +
              tdExtra +
              '<td style="padding:7px 12px;text-align:right;font-family:monospace;">' + (it.vl?(parseFloat(it.vl)||0).toLocaleString('pt-BR',{style:'currency',currency:'BRL'}):'—') + '</td>' +
            '</tr>'
          )
        }).join('')
        itensHtml = (
          '<div style="margin-top:16px;">' +
            '<div style="font-size:11px;font-weight:700;color:var(--text-muted);text-transform:uppercase;letter-spacing:.07em;margin-bottom:8px;">Itens da Declaracao</div>' +
            '<div style="border:1px solid var(--border);border-radius:8px;overflow:hidden;">' +
              '<table style="width:100%;border-collapse:collapse;font-size:12px;">' +
                '<thead><tr style="background:var(--th-bg);">' +
                  '<th style="padding:8px 12px;text-align:left;font-size:11px;font-weight:700;color:var(--th-color);">Seq.</th>' +
                  '<th style="padding:8px 12px;text-align:left;font-size:11px;font-weight:700;color:var(--th-color);">ID</th>' +
                  '<th style="padding:8px 12px;text-align:left;font-size:11px;font-weight:700;color:var(--th-color);">Produto / Servico</th>' +
                  '<th style="padding:8px 12px;text-align:right;font-size:11px;font-weight:700;color:var(--th-color);">Qtd. Total</th>' +
                  thExtra +
                  '<th style="padding:8px 12px;text-align:right;font-size:11px;font-weight:700;color:var(--th-color);">Valor</th>' +
                '</tr></thead>' +
                '<tbody>' + rows + '</tbody>' +
              '</table>' +
            '</div>' +
          '</div>'
        )
      }
    } catch(_) {}

    if (body) body.innerHTML = (
      '<div style="display:grid;grid-template-columns:1fr 1fr;gap:12px;margin-bottom:4px;">' +
        _cdCard('Data de Criacao', _cdFmtDT(d['DATA_CRIACAO'])) +
        _cdCard('PCA / Ano', (d['PCA_NOME']||'—') + ' — ' + (d['ANO']||'—')) +
        _cdCard('Reparticao', d['REPARTICAO']||'—') +
        _cdCard('Usuario', (d['USUARIO']||'—') + (d['MATRICULA'] ? '<br><small style="color:var(--text-muted);">Mat. '+d['MATRICULA']+'</small>' : '')) +
        _cdCard('Itens / Valor', (d['QTD_ITENS']||'—') + ' item(s)<br><span style="color:#047857;font-weight:700;">' + vlFmt + '</span>') +
        _cdCard('Arquivo', '<span style="word-break:break-all;font-size:12px;">' + (d['ARQUIVO']||'—') + '</span>') +
      '</div>' +
      '<div style="background:linear-gradient(135deg,rgba(4,120,87,.08),rgba(4,120,87,.03));border:1.5px solid rgba(4,120,87,.2);border-radius:10px;padding:14px;margin-top:12px;">' +
        '<div style="font-size:10px;font-weight:700;color:#047857;text-transform:uppercase;letter-spacing:.07em;margin-bottom:6px;display:flex;align-items:center;gap:6px;"><i data-lucide="shield-check" style="width:12px;height:12px;"></i> Codigo de Autenticidade</div>' +
        '<div style="font-family:monospace;font-size:13px;font-weight:700;color:#047857;word-break:break-all;">' + cod + '</div>' +
      '</div>' +
      itensHtml
    )
    modal.style.display = 'flex'
    if (typeof lucide !== 'undefined') lucide.createIcons({ nodes: [body, modal] })
  }

  function _cdCard(label, value) {
    return '<div style="background:var(--surface2);border:1px solid var(--border);border-radius:10px;padding:14px;"><div style="font-size:10px;font-weight:700;color:var(--text-muted);text-transform:uppercase;letter-spacing:.07em;margin-bottom:6px;">'+label+'</div><div style="font-size:13px;font-weight:700;color:var(--text);">'+value+'</div></div>'
  }

  window.cdeclFecharModal = function() {
    const m = document.getElementById('cdeclModal')
    if (m) m.style.display = 'none'
    _cdModalReg = null
  }

  window.cdeclBaixarPdf = function() {
    if (!_cdModalReg) return
    const arquivo = _cdModalReg['ARQUIVO']||''
    if (_pastaLink) {
      if (window.confirm('O arquivo "' + arquivo + '" esta salvo na pasta configurada.\n\nClique OK para abrir a pasta no Google Drive.')) {
        window.open(_pastaLink, '_blank')
      }
    } else {
      mostrarToast('Nenhuma pasta de destino configurada. Configure em Sync com Drive.', 'warn')
    }
  }

  // ── Hook em cfgMostrarSecao ───────────────────────────────
  const _cfgMostrarSecaoOrigDecl = cfgMostrarSecao
  cfgMostrarSecao = function(id) {
    _cfgMostrarSecaoOrigDecl(id)
    if (id === 'declaracao-pca') {
      if (typeof window.pcaPopularSelects === 'function') window.pcaPopularSelects()
      if (typeof window.declCarregarPastaLink === 'function') window.declCarregarPastaLink()
      if (!_carregado) _carregar()
    }
    if (id === 'consulta-declaracao') {
      if (_cdDecls.length === 0) window.cdeclCarregar()
    }
    if (id === 'drive-sync') {
      setTimeout(function() {
        if (typeof window.declCarregarPastaLink === 'function') window.declCarregarPastaLink()
        const _driveSyncEl = document.getElementById('declDriveSyncWrap') || document.getElementById('modalConsultaDecl')
        if (typeof lucide !== 'undefined' && _driveSyncEl) lucide.createIcons({ nodes: [_driveSyncEl] })
      }, 80)
    }
  }

  // ── Recarrega ao trocar reparticao global ─────────────────
  const _cfgGlobalTrocarReptOrigDecl = window.cfgGlobalTrocarReparticao
  window.cfgGlobalTrocarReparticao = function() {
    if (typeof _cfgGlobalTrocarReptOrigDecl === 'function') _cfgGlobalTrocarReptOrigDecl()
    const sec = document.getElementById('cfgSec-declaracao-pca')
    if (sec && sec.style.display !== 'none') { _carregado=false; _carregar() }
  }

})() // fim MÓDULO DECLARAÇÃO PCA v19

/* =====================================================
   FLOATING DOCK + CONSULTA RÁPIDA DE DECLARAÇÃO
   Versão 1.0
===================================================== */
;(function() {
  'use strict'

  // ── Variável de estado da declaração localizada ───────────
  var _mcdDeclAtual = null

  // ── Oculta/exibe o dock quando o modal de configs abre ───
  var _modalCfg = null
  function _bindDockVisibility() {
    _modalCfg = document.getElementById('modalConfiguracoes')
    if (!_modalCfg) return

    var observer = new MutationObserver(function() {
      var dock = document.getElementById('floatingDock')
      if (!dock) return
      var aberto = _modalCfg.classList.contains('cfg-open') ||
                   _modalCfg.style.display === 'flex'
      if (aberto) {
        dock.classList.add('dock-hidden')
      } else {
        dock.classList.remove('dock-hidden')
      }
    })
    observer.observe(_modalCfg, { attributes: true, attributeFilter: ['class','style'] })
  }

  // ── Esconde/exibe dock ao rolar (scroll-aware com threshold) ──
  ;(function _bindDockScroll() {
    var dock       = null
    var lastY      = 0      // última posição Y registrada
    var upDelta    = 0      // acúmulo de scroll para cima desde que ficou oculto
    var hidden     = false  // estado atual: dock oculto?
    var ticking    = false
    var CFG_OPEN_CLASS = 'cfg-open'
    var HIDE_CLASS     = 'dock-scroll-hidden'

    // Distância mínima de scroll para cima necessária para reexibir o dock.
    // Evita que micro-movimentos (tremor de mão) reexibam o menu.
    var SHOW_THRESHOLD = 80  // px

    // Distância mínima descendo antes de ocultar (evita ocultar logo ao tocar)
    var HIDE_AFTER = 80      // px da posição de topo

    function onScroll() {
      if (ticking) return
      ticking = true
      requestAnimationFrame(function() {
        ticking = false

        if (!dock) dock = document.getElementById('floatingDock')
        if (!dock) return

        // Não interfere se o modal de configurações estiver aberto
        var cfg = document.getElementById('modalConfiguracoes')
        if (cfg && (cfg.classList.contains(CFG_OPEN_CLASS) || cfg.style.display === 'flex')) return

        var y = window.scrollY || document.documentElement.scrollTop
        var delta = y - lastY

        if (delta > 0) {
          // ── Rolando para BAIXO ──────────────────────────────
          // Oculta quando passou do topo + margem de segurança
          if (y > HIDE_AFTER && !hidden) {
            dock.classList.add(HIDE_CLASS)
            hidden = true
          }
          // Zera o acumulador de scroll para cima ao rolar para baixo
          upDelta = 0

        } else if (delta < 0) {
          // ── Rolando para CIMA ───────────────────────────────
          // Acumula a distância percorrida para cima
          upDelta += Math.abs(delta)

          // Só reexibe quando o usuário rolou para cima o suficiente
          if (hidden && upDelta >= SHOW_THRESHOLD) {
            dock.classList.remove(HIDE_CLASS)
            hidden = false
            upDelta = 0
          }
        }

        lastY = y
      })
    }

    window.addEventListener('scroll', onScroll, { passive: true })
  })()

  // ── Formata data ─────────────────────────────────────────
  function _fmtData(str) {
    if (!str) return '—'
    try {
      var d = new Date(str)
      if (isNaN(d)) return str
      return d.toLocaleDateString('pt-BR', { day:'2-digit', month:'2-digit', year:'numeric' }) +
             ' ' + d.toLocaleTimeString('pt-BR', { hour:'2-digit', minute:'2-digit' })
    } catch(_) { return str }
  }

  // ── Formata moeda BRL ─────────────────────────────────────
  function _fmtBRL(v) {
    return (parseFloat(v)||0).toLocaleString('pt-BR', { style:'currency', currency:'BRL' })
  }

  // ── Define status no modal ───────────────────────────────
  function _mcdStatus(msg, tipo) {
    var el = document.getElementById('mcdStatus')
    if (!el) return
    if (!msg) { el.style.display = 'none'; el.textContent = ''; return }
    el.className = 'mcd-status ' + (tipo||'info')
    el.textContent = msg
    el.style.display = 'block'
  }

  // ── Abre o modal de consulta ─────────────────────────────
  window.abrirConsultaDeclaracao = function() {
    var modal = document.getElementById('modalConsultaDecl')
    if (!modal) return
    // Limpa estado anterior
    _mcdDeclAtual = null
    _mcdStatus('', '')
    var res = document.getElementById('mcdResult')
    if (res) res.classList.remove('visivel')
    var inp = document.getElementById('mcdBuscaInput')
    if (inp) { inp.value = ''; }
    modal.classList.add('ativo')
    setTimeout(function() {
      if (typeof lucide !== 'undefined') lucide.createIcons({ nodes: [modal] })
      if (inp) inp.focus()
    }, 60)
  }

  // ── Fecha o modal de consulta ─────────────────────────────
  window.fecharConsultaDeclaracao = function() {
    var modal = document.getElementById('modalConsultaDecl')
    if (modal) modal.classList.remove('ativo')
    _mcdDeclAtual = null
  }

  // Fecha ao clicar no backdrop
  document.addEventListener('click', function(e) {
    var modal = document.getElementById('modalConsultaDecl')
    if (modal && e.target === modal) window.fecharConsultaDeclaracao()
  })

  // Fecha com Escape
  document.addEventListener('keydown', function(e) {
    if (e.key === 'Escape') {
      var modal = document.getElementById('modalConsultaDecl')
      if (modal && modal.classList.contains('ativo')) window.fecharConsultaDeclaracao()
    }
  })

  // ── Renderiza o resultado ─────────────────────────────────
  function _mcdRenderizar(d) {
    _mcdDeclAtual = d

    var cod   = d['CODIGO_AUTENTICIDADE'] || d['COD_AUTENTICIDADE'] || '—'
    var vlFmt = _fmtBRL(d['VALOR_TOTAL'])

    // Grid de informações
    var grid = document.getElementById('mcdInfoGrid')
    if (grid) {
      grid.innerHTML = [
        _mcdCard('Data de Criação',   _fmtData(d['DATA_CRIACAO'])),
        _mcdCard('PCA / Ano',         (d['PCA_NOME']||'—') + ' — ' + (d['ANO']||'—')),
        _mcdCard('Repartição',        d['REPARTICAO']||'—'),
        _mcdCard('Usuário / Matrícula', (d['USUARIO']||'—') + (d['MATRICULA'] ? ' · ' + d['MATRICULA'] : '')),
        _mcdCard('Itens / Valor Total', (d['QTD_ITENS']||'—') + ' item(s) · <span style="color:#047857;font-weight:700;">' + vlFmt + '</span>'),
        _mcdCard('Arquivo',            '<span style="font-size:11px;word-break:break-all;">' + (d['ARQUIVO']||'—') + '</span>')
      ].join('')
    }

    // Autenticidade
    var autentCode = document.getElementById('mcdAutentCode')
    if (autentCode) autentCode.textContent = cod

    // Itens
    var itensWrap  = document.getElementById('mcdItensWrap')
    var itensTbody = document.getElementById('mcdItensTbody')
    try {
      var itens = JSON.parse(d['ITENS_JSON'] || '[]')
      if (itens.length > 0 && itensTbody && itensWrap) {
        itensTbody.innerHTML = itens.map(function(it) {
          return '<tr>' +
            '<td style="font-family:monospace;font-weight:700;color:var(--accent);">' + (it.seq||'—') + '</td>' +
            '<td style="font-family:monospace;font-size:11px;color:var(--text-muted);">' + (it.id||'—') + '</td>' +
            '<td>' + (it.prod||'—') + '</td>' +
            '<td style="text-align:right;">' + (it.qtd||'—') + '</td>' +
            '<td style="text-align:right;font-family:monospace;">' + (it.vl ? _fmtBRL(it.vl) : '—') + '</td>' +
          '</tr>'
        }).join('')
        itensWrap.style.display = 'block'
      } else if (itensWrap) {
        itensWrap.style.display = 'none'
      }
    } catch(_) {
      if (itensWrap) itensWrap.style.display = 'none'
    }

    // Exibe resultado
    var res = document.getElementById('mcdResult')
    if (res) res.classList.add('visivel')

    setTimeout(function() {
      if (typeof lucide !== 'undefined' && res) lucide.createIcons({ nodes: [res] })
    }, 40)
  }

  function _mcdCard(label, value) {
    return '<div class="mcd-info-card">' +
      '<div class="mcd-info-card-label">' + label + '</div>' +
      '<div class="mcd-info-card-value">' + value + '</div>' +
    '</div>'
  }

  // ── Busca a declaração na PCA_CONFIG ─────────────────────
  window.buscarDeclaracaoRapida = async function() {
    var inp   = document.getElementById('mcdBuscaInput')
    var btn   = document.getElementById('mcdBtnBuscar')
    var termo = (inp ? inp.value : '').trim().toLowerCase()

    if (!termo) {
      _mcdStatus('Digite um ID, código de autenticidade ou sequencial para buscar.', 'info')
      return
    }

    // Verifica variáveis globais necessárias
    var configId = (typeof CONFIG_SHEET_ID !== 'undefined') ? CONFIG_SHEET_ID : ''
    var apiKey   = (typeof GS_API_KEY     !== 'undefined') ? GS_API_KEY     : ''

    if (!configId || !apiKey) {
      _mcdStatus('Sistema não configurado. Configure o Google Sheets nas Configurações.', 'erro')
      return
    }

    if (btn) { btn.disabled = true }
    _mcdStatus('Buscando declaração...', 'info')
    var res = document.getElementById('mcdResult')
    if (res) res.classList.remove('visivel')

    try {
      var url = 'https://sheets.googleapis.com/v4/spreadsheets/' + configId +
                '/values/DECLARA%C3%87%C3%95ES%20FEITAS!A1:Z1000' +
                '?valueRenderOption=FORMATTED_VALUE&key=' + apiKey

      var resp = await fetch(url)
      if (!resp.ok) throw new Error('HTTP ' + resp.status)
      var json = await resp.json()

      var rows = json.values || []
      if (rows.length < 2) {
        _mcdStatus('Nenhuma declaração registrada ainda.', 'info')
        return
      }

      var headers = rows[0].map(function(h) { return (h||'').trim().toUpperCase() })
      var declIdx = -1

      // Busca por ID, CODIGO_AUTENTICIDADE, SEQUENCIAL
      var keysToSearch = ['ID','CODIGO_AUTENTICIDADE','COD_AUTENTICIDADE','SEQUENCIAL']

      for (var i = 1; i < rows.length; i++) {
        var row = rows[i]
        var obj = {}
        headers.forEach(function(h, idx) { obj[h] = row[idx] || '' })

        var encontrado = keysToSearch.some(function(key) {
          var val = (obj[key] || '').toLowerCase()
          return val === termo || val.includes(termo)
        })

        if (encontrado) { declIdx = i; break }
      }

      if (declIdx === -1) {
        _mcdStatus('Declaração não encontrada. Verifique o código e tente novamente.', 'erro')
        return
      }

      var row = rows[declIdx]
      var decl = {}
      headers.forEach(function(h, idx) { decl[h] = row[idx] || '' })

      _mcdStatus('', '')
      _mcdRenderizar(decl)

    } catch(e) {
      console.error('[CONSULTA-DECL]', e)
      _mcdStatus('Erro ao buscar: ' + e.message, 'erro')
    } finally {
      if (btn) { btn.disabled = false }
    }
  }

  // ── Imprime a declaração usando o mesmo template do sistema ──
  window.imprimirDeclaracaoRapida = async function() {
    if (!_mcdDeclAtual) return

    var d = _mcdDeclAtual

    // Verifica jsPDF
    if (typeof window.jspdf === 'undefined' && typeof window.jsPDF === 'undefined') {
      if (typeof mostrarToast === 'function') mostrarToast('Biblioteca PDF não carregada. Recarregue a página.', 'erro')
      return
    }

    var btn = document.getElementById('mcdBtnImprimir')
    if (btn) { btn.disabled = true; btn.innerHTML = '<i data-lucide="loader" style="width:14px;height:14px;"></i> Gerando...'; if(typeof lucide!=='undefined') lucide.createIcons({nodes:[btn]}) }

    try {
      var { jsPDF } = window.jspdf || { jsPDF: window.jsPDF }
      var doc = new jsPDF({ orientation:'portrait', unit:'mm', format:'a4' })
      var W=210, H=297, ML=20, MR=20, TW=170
      var AZUL=[30,42,74], VERDE=[5,150,105], CINZA=[100,116,139], BRANCO=[255,255,255]

      // Lê campos da declaração
      var cod      = d['CODIGO_AUTENTICIDADE'] || d['COD_AUTENTICIDADE'] || '—'
      var pcaNome  = d['PCA_NOME']  || ''
      var ano      = d['ANO']       || ''
      var reptNome = d['REPARTICAO'] || ''
      var userNome = d['USUARIO']   || ''
      var userMatr = d['MATRICULA'] || ''
      var dataFmt  = d['DATA_CRIACAO'] ? (function(){
        try {
          var dt = new Date(d['DATA_CRIACAO'])
          return dt.toLocaleDateString('pt-BR',{day:'2-digit',month:'long',year:'numeric'})
        } catch(_){ return d['DATA_CRIACAO'] || '' }
      })() : ''
      var horaFmt  = d['DATA_CRIACAO'] ? (function(){
        try {
          var dt = new Date(d['DATA_CRIACAO'])
          return dt.toLocaleTimeString('pt-BR',{hour:'2-digit',minute:'2-digit',second:'2-digit'})
        } catch(_){ return '' }
      })() : ''

      var itens = []
      try { itens = JSON.parse(d['ITENS_JSON'] || '[]') } catch(_) {}
      var vlTotal = parseFloat(d['VALOR_TOTAL']) || 0

      // ── Cabeçalho ──
      doc.setFillColor(...AZUL); doc.rect(0,0,W,18,'F')
      doc.setTextColor(...BRANCO); doc.setFont('helvetica','bold'); doc.setFontSize(8)
      doc.text('PREFEITURA MUNICIPAL DE RIO VERDE — PLANO DE CONTRATAÇÕES ANUAL', W/2, 11, {align:'center'})

      doc.setFillColor(240,242,247); doc.rect(ML,22,TW,20,'F')
      doc.setDrawColor(...VERDE); doc.setLineWidth(0.8); doc.line(ML,22,ML,42)
      doc.setTextColor(...AZUL); doc.setFont('helvetica','bold'); doc.setFontSize(12)
      doc.text('DEMONSTRAÇÃO DA PREVISÃO DA CONTRATAÇÃO NO PLANO DE CONTRATAÇÕES ANUAL', W/2, 30, {align:'center',maxWidth:TW-4})
      doc.setFont('helvetica','normal'); doc.setFontSize(9); doc.setTextColor(...CINZA)
      doc.text('Plano de Contratações Anual ' + ano + ' — ' + pcaNome, W/2, 38, {align:'center'})

      var y = 50
      doc.setTextColor(...AZUL); doc.setFont('helvetica','normal'); doc.setFontSize(9.5)

      var t1 = 'A presente contratação, destinada a atender às demandas da ' + (reptNome||'unidade demandante') + ', encontra-se devidamente alinhada aos objetivos estratégicos da Administração Municipal.'
      var l1 = doc.splitTextToSize(t1, TW); doc.text(l1,ML,y); y+=l1.length*5.5+4

      var t2 = 'O fornecimento dos itens é essencial para o adequado funcionamento das unidades administrativas e operacionais do Município, garantindo suporte às atividades institucionais desenvolvidas no âmbito da Prefeitura, bem como assegurando a continuidade e a eficiência dos serviços públicos prestados.'
      var l2 = doc.splitTextToSize(t2, TW); doc.text(l2,ML,y); y+=l2.length*5.5+4

      var t3 = 'A demanda encontra-se regularmente prevista no Plano de Contratações Anual (PCA), conforme os sequenciais e respectivos IDs constantes na tabela a seguir, os quais identificam precisamente os itens a serem contratados:'
      var l3 = doc.splitTextToSize(t3, TW); doc.text(l3,ML,y); y+=l3.length*5.5+6

      // ── Tabela de itens ──
      var cabTab  = [['Sequencial','ID Protocolo','Item','Qtd.','Valor Total']]
      var bodyTab = itens.map(function(it){
        return [
          String(it.seq||''),
          String(it.id||'—'),
          String(it.prod||''),
          String(it.qtd||'—'),
          (it.vl ? (parseFloat(it.vl)||0).toLocaleString('pt-BR',{style:'currency',currency:'BRL'}) : '—')
        ]
      })

      var fmtVl = function(v){ return (v||0).toLocaleString('pt-BR',{style:'currency',currency:'BRL'}) }
      var footTab = [['','','TOTAL GERAL (' + itens.length + ' item(s))','', fmtVl(vlTotal)]]

      doc.autoTable({
        startY:y, head:cabTab, body:bodyTab, foot:footTab, theme:'grid',
        headStyles:{fillColor:AZUL,textColor:BRANCO,fontStyle:'bold',fontSize:8,halign:'center'},
        footStyles:{fillColor:[240,242,247],textColor:AZUL,fontStyle:'bold',fontSize:8},
        bodyStyles:{fontSize:8,textColor:[30,42,74]},
        alternateRowStyles:{fillColor:[248,249,252]},
        columnStyles:{0:{cellWidth:24,halign:'center'},1:{cellWidth:28,halign:'center'},2:{cellWidth:80,halign:'left'},3:{cellWidth:14,halign:'center'},4:{cellWidth:24,halign:'right'}},
        tableWidth:TW, margin:{left:ML,right:MR}, showHead:'firstPage', showFoot:'lastPage',
        didDrawPage:function(dp){ if(dp.pageNumber>1){ doc.setFillColor(...AZUL);doc.rect(0,0,W,12,'F');doc.setTextColor(...BRANCO);doc.setFont('helvetica','bold');doc.setFontSize(7);doc.text('PREFEITURA MUNICIPAL DE RIO VERDE — PLANO DE CONTRATAÇÕES ANUAL',W/2,8,{align:'center'}) } }
      })

      y = doc.lastAutoTable.finalY + 10
      if (y > H-70) { doc.addPage(); y=30 }

      doc.setTextColor(...AZUL); doc.setFont('helvetica','normal'); doc.setFontSize(9.5)
      var t4 = 'Dessa forma, resta evidenciado que a contratação encontra-se compatível com o planejamento anual das contratações, atendendo ao disposto no artigo 12 da Lei n.º 14.133/2021, assegurando a adequada vinculação entre a demanda identificada, o Plano de Contratações Anual e a futura contratação.'
      var l4 = doc.splitTextToSize(t4, TW); doc.text(l4,ML,y); y+=l4.length*5.5+14

      doc.setFont('helvetica','normal'); doc.setFontSize(9); doc.setTextColor(...CINZA)
      doc.text('Rio Verde — GO, ' + dataFmt + (horaFmt ? ', às ' + horaFmt : ''), ML, y); y+=16

      if (y > H-50) { doc.addPage(); y=30 }
      doc.setDrawColor(...CINZA); doc.setLineWidth(0.3); doc.line(ML,y,ML+90,y); y+=5
      doc.setFont('helvetica','bold'); doc.setFontSize(9); doc.setTextColor(...AZUL)
      if (userNome) doc.text(userNome,ML,y); y+=4.5
      doc.setFont('helvetica','normal'); doc.setFontSize(8); doc.setTextColor(...CINZA)
      if (reptNome) doc.text(reptNome,ML,y)
      if (userMatr) { y+=4; doc.text('Matricula: '+userMatr,ML,y) }

      // Rodapé com autenticidade
      var totalPgs = doc.internal.getNumberOfPages()
      for (var p=1; p<=totalPgs; p++) {
        doc.setPage(p)
        doc.setFont('helvetica','normal'); doc.setFontSize(7); doc.setTextColor(...CINZA)
        doc.text('Pag. '+p+' / '+totalPgs, W-MR, H-8, {align:'right'})
        doc.text('Plano de Contratações Anual — Rio Verde/GO', ML, H-8)
        if (p === totalPgs) {
          doc.setFillColor(245,246,250); doc.rect(ML,H-22,TW,10,'F')
          doc.setDrawColor(...CINZA); doc.setLineWidth(0.2); doc.rect(ML,H-22,TW,10,'S')
          doc.setFont('helvetica','bold'); doc.setFontSize(7); doc.setTextColor(...AZUL)
          doc.text('Codigo de Autenticidade: ' + cod, ML+3, H-16)
          doc.setFont('helvetica','normal'); doc.setFontSize(6.5); doc.setTextColor(...CINZA)
          doc.text('Documento gerado pelo Sistema PCA — Prefeitura Municipal de Rio Verde/GO', ML+3, H-12)
        }
      }

      var nomeArquivo = d['ARQUIVO'] || ('DECLARACAO_PCA_' + ano + '_' + (d['ID']||'consulta') + '.pdf')
      doc.save(nomeArquivo)

      if (typeof mostrarToast === 'function') mostrarToast('Declaração gerada: ' + nomeArquivo, 'ok')

    } catch(e) {
      console.error('[IMPR-DECL]', e)
      if (typeof mostrarToast === 'function') mostrarToast('Erro ao gerar PDF: ' + e.message, 'erro')
    } finally {
      if (btn) {
        btn.disabled = false
        btn.innerHTML = '<i data-lucide="printer" style="width:14px;height:14px;"></i> Imprimir Declaração'
        if (typeof lucide !== 'undefined') lucide.createIcons({ nodes: [btn] })
      }
    }
  }

  // ── Inicialização ─────────────────────────────────────────
  function _init() {
    _bindDockVisibility()
    _bindStickySearch()
    const _dock = document.getElementById('floatingDock')
    if (typeof lucide !== 'undefined' && _dock) lucide.createIcons({ nodes: [_dock] })
  }

  // ── Barra de pesquisa sticky — IntersectionObserver ───────
  function _bindStickySearch() {
    var banner = document.querySelector('.ci-search-banner')
    if (!banner) return

    // Insere um sentinel invisível logo ANTES do banner
    // para detectar quando o banner sai da viewport
    var sentinel = document.createElement('div')
    sentinel.id = 'ciSearchSentinel'
    sentinel.style.cssText = 'height:1px;pointer-events:none;position:relative;z-index:-1;'
    banner.parentNode.insertBefore(sentinel, banner)

    var observer = new IntersectionObserver(function(entries) {
      var entry = entries[0]
      if (!entry.isIntersecting) {
        // Sentinel saiu da tela → banner passou do topo → fixar
        banner.classList.add('is-stuck')
      } else {
        // Sentinel voltou para a tela → banner está na posição natural
        banner.classList.remove('is-stuck')
      }
    }, {
      // rootMargin negativo igual à altura do header (68px)
      // para acionar quando o sentinel atingir o topo do header
      rootMargin: '-68px 0px 0px 0px',
      threshold: 0
    })

    observer.observe(sentinel)
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', _init)
  } else {
    _init()
  }

})() // fim FLOATING DOCK + CONSULTA DECLARAÇÃO
