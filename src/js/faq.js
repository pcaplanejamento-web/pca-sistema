/** faq.js — _faqStore, motor busca, CRUD FAQ, busca de itens
 *  Dependências: config.js, storage.js */


────────────────────────────────────────────────────────────── */
;(function _initFaqStore() {
  if (window._faqStore) return   // já inicializado
  let _store = []
  window._faqStore = {
    get  : ()     => _store,
    set  : (lista) => { _store = Array.isArray(lista) ? lista : []; window._faqCache = _store },
    clear: ()     => { _store = []; window._faqCache = [] },
    add  : (item) => { _store.push(item); window._faqCache = _store },
    update: (id, item) => {
      const idx = _store.findIndex(f => String(f.id) === String(id))
      if (idx >= 0) _store[idx] = item; else _store.push(item)
      window._faqCache = _store
    },
    remove: (id)  => { _store = _store.filter(f => String(f.id) !== String(id)); window._faqCache = _store },
  }
  // Alias retrocompatível
  window._faqCache = _store
})()

;(function _iaToggle() {
  'use strict'

  /* ══════════════════════════════════════════════════════════
     MOTOR DE FAQ DINÂMICO
     Fonte de dados: window._faqCache (populado por _moduloFaq)
     Fallback: FAQ_BUILTIN hardcoded abaixo
  ══════════════════════════════════════════════════════════ */
  const FAQ_BUILTIN = [
    { id:'b1', pergunta:'O que é o PCA?',
      resposta:'O PCA (Plano de Contratações Anual) é o planejamento das contratações que o município pretende realizar no ano. Ele centraliza todos os itens a serem contratados, com valores, quantidades e prioridades por secretaria.',
      keywords:'pca,plano,contratações,anual,planejamento' },
    { id:'b2', pergunta:'Como adicionar um item ao PCA?',
      resposta:'Acesse Configurações → Adicionar Item. Preencha os campos obrigatórios (secretaria, produto, valor, quantidade) e clique em Salvar. O item será enviado para aprovação antes de ser efetivado.',
      keywords:'adicionar,item,novo,secretaria,produto' },
    { id:'b3', pergunta:'Como gerar o relatório PDF?',
      resposta:'No Dashboard, clique no botão Gerar PCA no menu lateral. Você pode gerar o relatório completo ou filtrado por secretaria. O PDF é gerado com todos os itens do PCA ativo.',
      keywords:'pdf,relatório,exportar,imprimir,gerar' },
    { id:'b4', pergunta:'Como filtrar itens por secretaria?',
      resposta:'No topo da tela, ao lado do nome do PCA, clique no seletor de Repartição/Secretaria. Os KPIs e a tabela serão atualizados para mostrar apenas os itens da secretaria selecionada.',
      keywords:'filtro,secretaria,repartição,selector,selecionar' },
    { id:'b5', pergunta:'Como exportar os dados para Excel?',
      resposta:'Na tela principal, clique em Exportar Excel na área de Consulta de Itens. O arquivo baixado contém todos os itens visíveis na tabela, respeitando os filtros ativos.',
      keywords:'excel,exportar,xlsx,planilha,download' },
    { id:'b6', pergunta:'O que é saldo utilizado?',
      resposta:'Saldo utilizado é o valor que já foi empenhado ou declarado para um item do PCA. O saldo restante indica quanto ainda está disponível para novas contratações daquele item.',
      keywords:'saldo,utilizado,empenho,declaração,restante' },
    { id:'b7', pergunta:'Como alterar o PCA ativo?',
      resposta:'No cabeçalho do sistema, clique na seta ao lado do nome do PCA. Um menu exibirá todos os PCAs cadastrados para seleção. Você também pode gerenciá-los em Configurações → Gerenciar PCAs.',
      keywords:'pca ativo,trocar,alterar,selecionar pca' },
  ]

  /* Retorna lista unificada (cache dinâmico + builtin fallback) */
  function _getFaqs() {
    // Prioridade: _faqStore (fonte de verdade) → _faqCache (alias) → FAQ_BUILTIN
    const store = window._faqStore ? window._faqStore.get() : (window._faqCache || [])
    if (Array.isArray(store) && store.length > 0) return store
    return FAQ_BUILTIN
  }

  /* ── Motor de similaridade textual (Jaccard por tokens) ───── */
  function _norm(t) { return String(t||'').toLowerCase().replace(/[^a-záéíóúãõâêôç\s]/g,'').trim() }
  function _tokens(t) { return _norm(t).split(/\s+/).filter(w => w.length > 2) }
  function _jaccard(a, b) {
    const sa = new Set(a), sb = new Set(b)
    const inter = [...sa].filter(x => sb.has(x)).length
    const union = new Set([...sa,...sb]).size
    return union ? inter / union : 0
  }

  /* Busca FAQ mais relevante para uma pergunta (retorna {faq, score}) */
  window._faqBuscarResposta = function(pergunta) {
    const faqs = _getFaqs()
    if (!faqs.length) return null
    const qTok = _tokens(pergunta)
    if (!qTok.length) return null

    let melhor = null, melhorScore = 0
    for (const faq of faqs) {
      const campos = [faq.pergunta, faq.resposta, faq.keywords||''].join(' ')
      const fTok   = _tokens(campos)
      // Jaccard base
      let score = _jaccard(qTok, fTok)
      // Bônus: palavra da pergunta aparece literalmente no título FAQ
      if (qTok.some(w => _norm(faq.pergunta).includes(w))) score += 0.25
      // Bônus: keyword exata presente
      const kws = (faq.keywords||'').split(',').map(k => _norm(k.trim()))
      if (qTok.some(w => kws.some(k => k.includes(w)))) score += 0.20
      if (score > melhorScore) { melhorScore = score; melhor = faq }
    }
    return melhorScore > 0.08 ? { faq: melhor, score: melhorScore } : null
  }

  /* ── Renderiza chips no painel flutuante ──────────────────── */
  window.aiFaqRenderChips = function(filtro) {
    // Popula tanto o container principal (#aiFaqList) quanto o do chat IA (#aiFaqChipsIA se existir)
    const container = document.getElementById('aiFaqList')
    if (!container) return
    const faqs = _getFaqs()
    const q    = _norm(filtro || '')
    const vis  = q
      ? faqs.filter(f => {
          const full = _norm([f.pergunta, f.resposta, f.keywords||''].join(' '))
          return full.includes(q) || _jaccard(_tokens(q), _tokens(full)) > 0.05
        })
      : faqs

    if (!vis.length) {
      container.innerHTML = '<div style="font-size:12px;color:var(--text-muted);padding:8px 4px;">Nenhuma pergunta encontrada.</div>'
      return
    }
    container.innerHTML = vis.map(f =>
      `<button class="ai-faq-chip" onclick="aiFaqResponder(this)"
         data-faq-id="${String(f.id||'').replace(/"/g,'&quot;')}"
         title="${String(f.pergunta).replace(/"/g,'&quot;')}">${
        String(f.pergunta).replace(/</g, '&lt;').replace(/>/g, '&gt;')
      }</button>`
    ).join('')
  }

  // aiFaqFiltrarPainel é definida abaixo em _moduloBuscaItemFaq (busca inteligente)
  // Esta linha é mantida como referência — a versão final é a do módulo de busca
  window.aiFaqFiltrarPainel = window.aiFaqFiltrarPainel || function(v) { window.aiFaqRenderChips(v) }

  /* ── Renderiza resposta do FAQ ──────────────────────────── */
  /* ── Responde uma FAQ ao clicar em um chip ─────────────── */
  /* Busca a FAQ pelo texto do botão (normalizado) e exibe
     pergunta + resposta completa no container #aiMessages.    */
  window.aiFaqResponder = function(btn) {
    const perguntaTexto = btn.textContent.trim()
    const pergNorm      = perguntaTexto.toLowerCase()
    const faqs          = _getFaqs()

    // Busca tolerante: primeiro match exato (normalizado), depois parcial
    let faq = faqs.find(f => f.pergunta.trim().toLowerCase() === pergNorm)
    if (!faq) faq = faqs.find(f => f.pergunta.trim().toLowerCase().includes(pergNorm) ||
                                   pergNorm.includes(f.pergunta.trim().toLowerCase()))
    // Último recurso: busca por id no data-attribute
    if (!faq && btn.dataset.faqId) {
      faq = faqs.find(f => f.id === btn.dataset.faqId || String(f.id) === btn.dataset.faqId)
    }

    const resposta = faq ? faq.resposta : null
    if (!resposta) {
      console.warn('[FAQ] Resposta não encontrada para:', perguntaTexto)
      return
    }

    // Marca o chip como respondido
    btn.style.opacity = '.45'
    btn.disabled = true

    // Obtém ou cria o container de mensagens
    const msgs = document.getElementById('aiMessages')
    if (!msgs) return

    const esc = s => String(s || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/\n/g, '<br>')
    const wrap = document.createElement('div')
    wrap.style.cssText = 'display:flex;flex-direction:column;gap:8px;padding:0 4px;animation:aiMsgIn .28s cubic-bezier(.22,1,.36,1) both;'
    wrap.innerHTML = `
      <div style="display:flex;justify-content:flex-end;">
        <div class="ai-msg-bubble" style="background:linear-gradient(135deg,#4361ee,#6f42c1);color:#fff;border-bottom-right-radius:5px;max-width:88%;padding:9px 13px;border-radius:14px;font-size:12.5px;line-height:1.5;">${esc(faq.pergunta || perguntaTexto)}</div>
      </div>
      <div style="display:flex;gap:8px;align-items:flex-start;">
        <div style="width:26px;height:26px;border-radius:8px;background:linear-gradient(145deg,#4361ee,#7c3aed);display:flex;align-items:center;justify-content:center;flex-shrink:0;margin-top:2px;">
          <i data-lucide="sparkles" style="width:13px;height:13px;color:#fff;"></i>
        </div>
        <div class="ai-msg-bubble" style="background:var(--lg-bg-sm);border:1px solid var(--lg-border-dim);color:var(--text);border-bottom-left-radius:5px;max-width:88%;padding:10px 14px;border-radius:14px;font-size:12.5px;line-height:1.6;word-break:break-word;">${esc(resposta)}</div>
      </div>`
    msgs.appendChild(wrap)
    // Scroll suave para a resposta recém-adicionada
    requestAnimationFrame(() => { wrap.scrollIntoView({ behavior:'smooth', block:'nearest' }) })
    if (typeof lucide !== 'undefined') lucide.createIcons({ nodes: [wrap] })
  }

  /* ── Aplica estado (ativo/desativado) na UI ──────────────── */
  window._iaAplicarEstado = function() {
    const paneIa = document.getElementById('aiPane-ia')   // zona input IA
    const subTit = document.getElementById('aiPanelSubtitle')

    // Zona IA (seletor + sugestões + input) só aparece quando IA ativa
    const iaAtiva = typeof AI_ATIVO !== 'undefined' ? AI_ATIVO : false
    if (paneIa) paneIa.style.display = iaAtiva ? 'flex' : 'none'

    if (subTit) subTit.textContent = iaAtiva
      ? 'Assistente inteligente do PCA'
      : 'Dúvidas frequentes · PCA'

    // FAQ chips sempre renderizados
    setTimeout(() => window.aiFaqRenderChips && window.aiFaqRenderChips(), 50)
  }

  /* ── Toggle: inverte estado e salva ─────────────────────── */
  window.cfgIaToggle = async function() {
    AI_ATIVO = !AI_ATIVO
    localStorage.setItem('pca-ia-ativo', String(AI_ATIVO))
    window._iaAplicarEstado()

    // Grava na aba IAAPI via Apps Script (linha IA_ATIVO)
    if (!WEBAPP_URL || !CONFIG_SHEET_ID) {
      mostrarToast('Estado salvo localmente. Configure o Web App para persistir.', 'warn')
      return
    }
    try {
      const params = new URLSearchParams({
        acao    : 'salvarToggleIa',
        configId: CONFIG_SHEET_ID,
        iaAtivo : String(AI_ATIVO),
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
      mostrarToast(
        AI_ATIVO ? 'IA Copilot ativado e salvo.' : 'IA Copilot desativado e salvo.',
        AI_ATIVO ? 'ok' : 'warn'
      )
    } catch(e) {
      console.warn('[IA Toggle]', e.message)
      mostrarToast('Estado salvo localmente. Erro ao gravar na planilha: ' + e.message, 'warn')
    }
  }

  /* ── Inicialização ───────────────────────────────────────── */
  document.addEventListener('DOMContentLoaded', () => {
    // Aplica estado inicial assim que o DOM está pronto
    window._iaAplicarEstado()

    // Hook ao abrir IA Copilot nas configs: sincroniza o toggle
    const origCfg = window.cfgIaAbrirSecao
    if (typeof origCfg === 'function' && !window.__iaTogglePatched) {
      window.__iaTogglePatched = true
      window.cfgIaAbrirSecao = function() {
        origCfg()
        window._iaAplicarEstado()
      }
    }
  })

})()
/* ── fim IA TOGGLE ── */


/* ══════════════════════════════════════════════════════════════
   MÓDULO FAQ — Gerenciamento de Perguntas & Respostas
   Armazena na aba FAQ_CONFIG da PCA_CONFIG (via Apps Script).
   Colunas: ID | PERGUNTA | RESPOSTA | KEYWORDS | ATIVO | CRIADO_EM
   Expõe:
     window._faqCache      — lista em memória (usada pelo motor de busca)
     window.faqCarregar()  — carrega do Sheets API
     window.faqAbrirModal(id?)
     window.faqFecharModal()
     window.faqSalvar()
     window.faqExcluir(id)
     window.faqFiltrar(q)
══════════════════════════════════════════════════════════════ */
;(function _moduloFaq() {
  'use strict'

  /* ── Estado ──────────────────────────────────────────────── */
  // Inicializa store se ainda não existir (caso módulo carregue antes do init)
  if (!window._faqStore) window._faqCache = window._faqCache || []
  // Alias local para o store (retrocompatibilidade)
  Object.defineProperty(window, '_faqCache', {
    get: () => window._faqStore ? window._faqStore.get() : (window.__faqCacheLocal || []),
    set: (v) => { if (window._faqStore) window._faqStore.set(v); else window.__faqCacheLocal = v },
    configurable: true,
  })
  let _filtroAtual = ''
  let _salvando    = false

  /* ── Helpers ─────────────────────────────────────────────── */
  const _el   = id  => document.getElementById(id)
  const _esc  = s   => String(s||'').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;')
  const _gerarId = () => 'faq-' + Date.now().toString(36) + Math.random().toString(36).slice(2,5)

  function _setStatus(msg, tipo) {
    const el = _el('faqStatus')
    if (!el) return
    const bgs  = { ok:'#dcfce7', erro:'#fee2e2', info:'#eff6ff', '':'var(--surface2)' }
    const txts = { ok:'#166534', erro:'#991b1b', info:'#1e40af', ''  :'var(--text-muted)' }
    el.style.display    = msg ? 'block' : 'none'
    el.style.background = bgs[tipo]  || bgs['']
    el.style.color      = txts[tipo] || txts['']
    el.textContent      = msg
  }

  /* ── Carregar FAQs da planilha via Sheets API ─────────────── */
  window.faqCarregar = async function() {
    if (!CONFIG_SHEET_ID || !GS_API_KEY) {
      // Sem conexão: usa dados do _faqStore ou builtin
      const listaLocal = window._faqStore ? window._faqStore.get() : (window._faqCache || [])
      const listaExib  = listaLocal.length ? listaLocal : (typeof FAQ_BUILTIN !== 'undefined' ? FAQ_BUILTIN : [])
      _renderLista(listaExib)
      if (typeof window.aiFaqRenderChips === 'function') window.aiFaqRenderChips()
      return
    }
    _setStatus('Carregando FAQs...', 'info')
    try {
      const url = `https://sheets.googleapis.com/v4/spreadsheets/${CONFIG_SHEET_ID}/values/FAQ_CONFIG!A1:F500`
               + `?valueRenderOption=FORMATTED_VALUE&key=${GS_API_KEY}`
      const r = await fetch(url)
      if (!r.ok) {
        if (r.status === 400 || r.status === 404) {
          // Aba FAQ_CONFIG ainda não existe — cria via Apps Script e popula com builtin
          _setStatus('Criando base de FAQs...', 'info')
          await _faqInicializarRemoto()
          _setStatus('', '')
          return
        }
        throw new Error('HTTP ' + r.status)
      }
      const data = await r.json()
      const rows = (data.values || []).slice(1)   // pula cabeçalho
      const lista = rows
        .filter(r => r[0] && r[1])
        .map(r => ({
          id      : String(r[0]||''),
          pergunta: String(r[1]||''),
          resposta: String(r[2]||''),
          keywords: String(r[3]||''),
          ativo   : String(r[4]||'SIM').toUpperCase() !== 'NÃO',
          criadoEm: String(r[5]||''),
        }))
        .filter(f => f.ativo)
      // Atualiza via _faqStore (fonte de verdade única)
      if (window._faqStore) window._faqStore.set(lista)
      else window._faqCache = lista
      _setStatus('', '')
      _renderLista(lista)
      // Atualiza chips no painel flutuante
      if (typeof window.aiFaqRenderChips === 'function') window.aiFaqRenderChips()
    } catch(e) {
      _setStatus('Erro ao carregar: ' + e.message, 'erro')
    }
  }

  /* ── Renderizar lista na seção de configuração ────────────── */
  function _renderLista(faqs) {
    const lista  = _el('faqLista')
    const count  = _el('faqContador')
    if (!lista) return

    const q = _filtroAtual.toLowerCase()
    const vis = q
      ? faqs.filter(f => [f.pergunta, f.resposta, f.keywords].join(' ').toLowerCase().includes(q))
      : faqs

    if (count) count.textContent = `${vis.length} pergunta${vis.length !== 1 ? 's' : ''} cadastrada${vis.length !== 1 ? 's' : ''}`

    if (!vis.length) {
      lista.innerHTML = `<div style="padding:36px 20px;text-align:center;color:var(--text-muted);font-size:13px;">
        <i data-lucide="help-circle" style="width:36px;height:36px;opacity:.2;display:block;margin:0 auto 12px;"></i>
        ${_filtroAtual ? 'Nenhuma FAQ encontrada para "' + _esc(_filtroAtual) + '".' : 'Nenhuma FAQ cadastrada ainda. Clique em <strong>Nova FAQ</strong> para começar.'}
      </div>`
      if (typeof lucide !== 'undefined') lucide.createIcons({ nodes: [lista] })
      return
    }

    lista.innerHTML = vis.map(f => {
      const kws = (f.keywords || '').split(',').map(k => k.trim()).filter(Boolean)
      return `<div class="faq-card">
        <div class="faq-card-pergunta">${_esc(f.pergunta)}</div>
        <div class="faq-card-resposta">${_esc(f.resposta)}</div>
        ${kws.length ? `<div class="faq-card-keywords">${kws.map(k => `<span class="faq-kw-tag">${_esc(k)}</span>`).join('')}</div>` : ''}
        <div class="faq-card-actions">
          <button class="faq-btn-edit" onclick="faqAbrirModal('${_esc(f.id)}')">
            <i data-lucide="pencil" style="width:12px;height:12px;"></i>Editar
          </button>
          <button class="faq-btn-del" onclick="faqExcluir('${_esc(f.id)}')">
            <i data-lucide="trash-2" style="width:12px;height:12px;"></i>Excluir
          </button>
        </div>
      </div>`
    }).join('')
    if (typeof lucide !== 'undefined') lucide.createIcons({ nodes: [lista] })
  }

  /* ── Filtro em tempo real ─────────────────────────────────── */
  window.faqFiltrar = function(v) {
    _filtroAtual = v || ''
    _renderLista(window._faqCache)
  }

  /* ── Modal: abrir (novo ou editar) ───────────────────────── */
  window.faqAbrirModal = function(id) {
    const modal = _el('faqModal')
    if (!modal) return
    _el('faqModalTitulo').textContent = id ? 'Editar FAQ' : 'Nova FAQ'
    _el('faqModalId').value           = id || ''
    if (id) {
      const faq = window._faqCache.find(f => f.id === id)
      if (faq) {
        _el('faqModalPergunta').value = faq.pergunta
        _el('faqModalResposta').value = faq.resposta
        _el('faqModalKeywords').value = faq.keywords || ''
      }
    } else {
      _el('faqModalPergunta').value = ''
      _el('faqModalResposta').value = ''
      _el('faqModalKeywords').value = ''
    }
    modal.style.display = 'flex'
    setTimeout(() => _el('faqModalPergunta')?.focus(), 80)
  }

  window.faqFecharModal = function() {
    const modal = _el('faqModal')
    if (modal) modal.style.display = 'none'
  }

  /* ── Salvar (criar ou editar) ─────────────────────────────── */
  window.faqSalvar = async function() {
    if (_salvando) return
    const pergunta = (_el('faqModalPergunta')?.value || '').trim()
    const resposta = (_el('faqModalResposta')?.value || '').trim()
    const keywords = (_el('faqModalKeywords')?.value || '').trim()
    const id       = (_el('faqModalId')?.value || '').trim()

    if (!pergunta) { mostrarToast('Digite a pergunta.', 'warn'); return }
    if (!resposta) { mostrarToast('Digite a resposta.', 'warn'); return }

    const faqId     = id || _gerarId()
    const criadoEm  = id
      ? (window._faqCache.find(f => f.id === id)?.criadoEm || new Date().toISOString())
      : new Date().toISOString()
    const novoItem  = { id: faqId, pergunta, resposta, keywords, ativo: true, criadoEm }

    // Atualiza store (via _faqStore) — deduplicação automática
    if (id) {
      // Edição: atualiza item existente ou insere se não encontrado
      if (window._faqStore) {
        window._faqStore.update(id, novoItem)
      } else {
        const idx = (window._faqCache || []).findIndex(f => f.id === id)
        if (idx >= 0) window._faqCache[idx] = novoItem
        else (window._faqCache = window._faqCache || []).push(novoItem)
      }
    } else {
      // Criação: verifica duplicata por pergunta antes de inserir
      const jaExiste = (window._faqStore ? window._faqStore.get() : (window._faqCache || []))
        .some(f => f.pergunta.trim().toLowerCase() === pergunta.trim().toLowerCase())
      if (jaExiste) {
        mostrarToast('Já existe uma FAQ com essa pergunta.', 'warn')
        return
      }
      if (window._faqStore) window._faqStore.add(novoItem)
      else (window._faqCache = window._faqCache || []).push(novoItem)
    }

    const listaAtual = window._faqStore ? window._faqStore.get() : (window._faqCache || [])
    _renderLista(listaAtual)
    if (typeof window.aiFaqRenderChips === 'function') window.aiFaqRenderChips()
    faqFecharModal()

    // Persiste via Apps Script
    if (!WEBAPP_URL || !CONFIG_SHEET_ID) {
      mostrarToast('FAQ salva localmente. Configure o Web App para persistir.', 'warn')
      return
    }
    _salvando = true
    const btn = _el('faqBtnSalvar')
    if (btn) { btn.disabled = true; btn.textContent = 'Salvando...' }
    try {
      const params = new URLSearchParams({
        acao     : 'salvarFaq',
        configId : CONFIG_SHEET_ID,
        id       : faqId,
        pergunta,
        resposta,
        keywords,
        ativo    : 'SIM',
        criadoEm,
      })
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
      mostrarToast({ title: id ? 'FAQ atualizada' : 'FAQ criada', sub: pergunta.slice(0,50) }, 'ok')
    } catch(e) {
      mostrarToast('FAQ salva localmente. Erro ao persistir: ' + e.message, 'warn')
    } finally {
      _salvando = false
      if (btn) { btn.disabled = false; btn.textContent = 'Salvar FAQ' }
    }
  }

  /* ── Excluir FAQ ──────────────────────────────────────────── */
  window.faqExcluir = async function(id) {
    const faq = window._faqCache.find(f => f.id === id)
    if (!faq) return
    const _confirmFn = typeof window._showConfirm === 'function' ? window._showConfirm : null
    const ok = _confirmFn
      ? await _confirmFn(`Excluir a FAQ "${faq.pergunta.slice(0,60)}"?`)
      : confirm(`Excluir FAQ?\n\n"${faq.pergunta}"`)
    if (!ok) return

    if (window._faqStore) window._faqStore.remove(id)
    else window._faqCache = (window._faqCache || []).filter(f => f.id !== id)
    const listaPos = window._faqStore ? window._faqStore.get() : (window._faqCache || [])
    _renderLista(listaPos)
    if (typeof window.aiFaqRenderChips === 'function') window.aiFaqRenderChips()

    if (!WEBAPP_URL || !CONFIG_SHEET_ID) {
      mostrarToast('FAQ removida localmente.', 'ok'); return
    }
    try {
      const params = new URLSearchParams({ acao:'excluirFaq', configId:CONFIG_SHEET_ID, id })
      try {
        const r = await fetch(WEBAPP_URL, {
          method:'POST', mode:'cors',
          headers:{'Content-Type':'application/x-www-form-urlencoded'},
          body: params.toString(),
        })
        if (!r.ok) throw new Error('HTTP ' + r.status)
      } catch(_) {
        await fetch(`${WEBAPP_URL}?${params.toString()}`,{method:'GET',mode:'no-cors',cache:'no-store'})
      }
      mostrarToast('FAQ excluída.', 'ok')
    } catch(e) {
      mostrarToast('FAQ removida localmente. Erro ao persistir: ' + e.message, 'warn')
    }
  }

  /* ── Inicializar aba FAQ_CONFIG remotamente ──────────────── */
  /* Chamada quando a aba não existe ainda.
     Envia as FAQs builtin para o Apps Script criar a aba e
     popular com o conteúdo inicial, depois recarrega a lista. */
  async function _faqInicializarRemoto() {
    // Popula cache local com builtin imediatamente (UX)
    if (!window._faqCache || !window._faqCache.length) {
      const builtin = typeof FAQ_BUILTIN !== 'undefined' ? FAQ_BUILTIN : []
      window._faqCache = builtin.slice()
    }
    _renderLista(window._faqCache)
    if (typeof window.aiFaqRenderChips === 'function') window.aiFaqRenderChips()

    if (!WEBAPP_URL || !CONFIG_SHEET_ID) return

    // Cria a aba via Apps Script (action inicializarFaq)
    try {
      const params = new URLSearchParams({
        acao     : 'inicializarFaq',
        configId : CONFIG_SHEET_ID,
      })
      try {
        const r = await fetch(WEBAPP_URL, {
          method : 'POST', mode: 'cors',
          headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
          body   : params.toString(),
        })
        if (!r.ok) throw new Error('HTTP ' + r.status)
        const json = await r.json().catch(() => ({}))
        if (json.ok) {
          // Aba criada — envia FAQs builtin uma a uma
          for (const faq of window._faqCache) {
            const pFaq = new URLSearchParams({
              acao     : 'salvarFaq',
              configId : CONFIG_SHEET_ID,
              id       : faq.id,
              pergunta : faq.pergunta,
              resposta : faq.resposta,
              keywords : faq.keywords || '',
              ativo    : 'SIM',
              criadoEm : new Date().toISOString(),
            })
            await fetch(WEBAPP_URL, {
              method : 'POST', mode: 'cors',
              headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
              body   : pFaq.toString(),
            }).catch(() => null)
          }
          mostrarToast({
            title: 'Base de FAQs criada',
            sub  : window._faqCache.length + ' perguntas registradas na PCA_CONFIG',
          }, 'ok')
        }
      } catch(_) {
        // Fallback GET no-cors: só cria a aba (sem popular builtin)
        await fetch(`${WEBAPP_URL}?${params.toString()}`, {
          method: 'GET', mode: 'no-cors', cache: 'no-store',
        })
      }
    } catch(e) {
      console.warn('[FAQ] _faqInicializarRemoto:', e.message)
    }
  }

  /* ── Boot: carrega FAQs ao inicializar o sistema ──────────── */
  /* Registrado via hook no bootstrapSistema para garantir que
     CONFIG_SHEET_ID e GS_API_KEY já estejam disponíveis.       */
  ;(function _faqBoot() {
    const _origBootstrap = window.bootstrapSistema
    if (typeof _origBootstrap === 'function' && !window.__faqBootPatched) {
      window.__faqBootPatched = true
      window.bootstrapSistema = async function() {
        const resultado = await _origBootstrap.apply(this, arguments)
        // Carrega FAQs após o boot (cria aba se necessário)
        if (CONFIG_SHEET_ID && GS_API_KEY) {
          window.faqCarregar().catch(e => console.warn('[FAQ boot]', e.message))
        }
        return resultado
      }
    }
  })()

  /* ── Fecha modal ao clicar fora ───────────────────────────── */
  document.addEventListener('click', e => {
    const modal = _el('faqModal')
    if (modal && modal.style.display === 'flex' && e.target === modal)
      faqFecharModal()
  })

})()
/* ── fim MÓDULO FAQ ── */


/* ══════════════════════════════════════════════════════════════
   MÓDULO TUTORIAL INTERATIVO
   Ativa overlay escuro + tooltip contextual ao passar o mouse
   sobre elementos com atributo [data-tutorial].
   Catálogo de tooltips definido em TOOLTIPS abaixo.
══════════════════════════════════════════════════════════════ */
;(function _tutorial() {
  'use strict'

  /* ── Catálogo de tooltips por [data-tutorial] ─────────────── */
  const TOOLTIPS = {
    copilot: {
      titulo: 'PCA Copilot',
      texto : 'Assistente inteligente do PCA. Clique para abrir o chat: faça perguntas sobre os dados, filtre itens, gere resumos e navegue pelo sistema com linguagem natural.',
    },
    menu: {
      titulo: 'Menu de Configurações',
      texto : 'Abre o painel de configurações: Google Sheets, chaves de API, usuários, repartições, aparência, FAQ e muito mais.',
    },
    tabela: {
      titulo: 'Tabela de Itens do PCA',
      texto : 'Lista todos os itens do plano. Clique em qualquer linha para ver detalhes, valores, saldo e dados orçamentários do item.',
    },
    dock: {
      titulo: 'Menu Rápido',
      texto : 'Atalhos para as ações mais usadas: Consultar itens, Gerar PDF, Editar, Adicionar e Excluir. Sempre visível na parte inferior da tela.',
    },
    kpis: {
      titulo: 'Indicadores do PCA',
      texto : 'KPIs com totais, valores e distribuição por secretaria. Use o seletor de repartição no cabeçalho para filtrar todos os indicadores.',
    },
    'dock-tutorial': {
      titulo: 'Tutorial Interativo',
      texto : 'Clique para ativar o modo de orientação. Passe o mouse sobre qualquer elemento da tela para ver uma explicação contextual sobre sua função.',
    },
    faq: {
      titulo: 'Seção FAQ',
      texto : 'Perguntas e respostas frequentes. Clique em qualquer pergunta para ver a resposta completa abaixo.',
    },
    'faq-busca': {
      titulo: 'Busca de FAQs',
      texto : 'Digite palavras-chave para filtrar as perguntas. A busca considera o texto da pergunta, resposta e palavras-chave cadastradas.',
    },
    gsStatus: {
      titulo: 'Status de Sincronização',
      texto : 'Indica se os dados estão sincronizados com o Google Sheets. Clique em Sincronizar para buscar os dados mais recentes da planilha.',
    },
  }

  /* Ordem de navegação sequencial — inclui novos elementos */
  const ORDEM = ['kpis', 'tabela', 'dock-tutorial', 'menu', 'copilot', 'dock', 'faq']

  let _ativo       = false
  let _tooltip     = null
  let _banner      = null
  let _overlay     = null
  let _hoverTarget = null
  let _hideTimer   = null
  let _seqIndex    = 0   // índice atual na navegação sequencial

  const _el = id => document.getElementById(id)

  /* ── Posicionamento inteligente do tooltip ────────────────── */
  function _posicionarTooltip(el) {
    const rect  = el.getBoundingClientRect()
    const tw    = Math.min(290, window.innerWidth - 32)
    const th    = 160  // altura estimada do tooltip
    const gap   = 12   // distância do elemento

    /* Tenta abaixo; se não couber, tenta acima; senão, à direita */
    let top, left

    if (rect.bottom + th + gap < window.innerHeight) {
      // Abaixo do elemento
      top = rect.bottom + gap
    } else if (rect.top - th - gap > 0) {
      // Acima do elemento
      top = rect.top - th - gap
    } else {
      // Alinhado ao topo do elemento
      top = Math.max(12, rect.top)
    }

    // Centraliza horizontalmente, ajusta se sair da tela
    left = rect.left + rect.width / 2 - tw / 2
    left = Math.max(12, Math.min(left, window.innerWidth - tw - 12))

    _tooltip.style.top   = top + 'px'
    _tooltip.style.left  = left + 'px'
    _tooltip.style.width = tw + 'px'
  }

  /* ── Mostrar tooltip ──────────────────────────────────────── */
  function _mostrarTooltip(el) {
    if (!_tooltip || !_ativo) return
    const key  = el.dataset.tutorial
    const info = TOOLTIPS[key]
    if (!info) { _esconderTooltip(); return }

    // Cancela timer de esconder se houver
    if (_hideTimer) { clearTimeout(_hideTimer); _hideTimer = null }

    _el('tutorialTitulo').textContent = info.titulo
    _el('tutorialTexto').textContent  = info.texto
    _posicionarTooltip(el)
    _tooltip.classList.add('visivel')
  }

  /* ── Esconder tooltip (com pequeno delay para evitar flicker) */
  function _esconderTooltip(imediato) {
    if (!_tooltip) return
    if (imediato) {
      _tooltip.classList.remove('visivel')
      return
    }
    _hideTimer = setTimeout(() => {
      _tooltip.classList.remove('visivel')
      _hideTimer = null
    }, 80)
  }

  /* ── Event: mouse entra em elemento ──────────────────────── */
  function _onMouseenter(e) {
    if (!_ativo) return
    /* closest() sobe a árvore DOM até encontrar [data-tutorial]
       — funciona mesmo que o cursor esteja em um filho do elemento */
    const el = e.target.closest('[data-tutorial]')
    if (!el) return
    if (el === _hoverTarget) {
      // Mesmo elemento: cancela esconder se estava pendente
      if (_hideTimer) { clearTimeout(_hideTimer); _hideTimer = null }
      return
    }
    _hoverTarget = el
    _mostrarTooltip(el)
  }

  /* ── Event: mouse sai de elemento ────────────────────────── */
  function _onMouseleave(e) {
    if (!_ativo) return
    const from = e.target.closest('[data-tutorial]')
    if (!from) return
    /* Verifica se o mouse vai para outro [data-tutorial] ou para fora */
    const to = (e.relatedTarget || document.elementFromPoint(e.clientX, e.clientY))
    const toEl = to ? to.closest('[data-tutorial]') : null
    if (toEl && toEl !== from) {
      // Vai para outro elemento — troca diretamente sem esconder
      _hoverTarget = toEl
      _mostrarTooltip(toEl)
    } else if (!toEl) {
      _hoverTarget = null
      _esconderTooltip()
    }
  }

  function _onScroll()  { _esconderTooltip(true); _hoverTarget = null }
  function _onKeydown(e){ if (e.key === 'Escape') window.tutorialEncerrar() }

  /* ── Navegação sequencial: ir para próximo elemento ────────── */
  window.tutorialProximo = function() {
    const chaves = ORDEM.filter(k => document.querySelector(`[data-tutorial="${k}"]`))
    if (!chaves.length) return
    _seqIndex = (_seqIndex + 1) % chaves.length
    const el = document.querySelector(`[data-tutorial="${chaves[_seqIndex]}"]`)
    if (!el) return
    _hoverTarget = el
    _mostrarTooltip(el)
    // Destaca o elemento brevemente
    el.scrollIntoView({ behavior:'smooth', block:'nearest' })
    el.style.outline = '2px solid rgba(124,58,237,.80)'
    setTimeout(() => { el.style.outline = '' }, 1200)
  }

  /* ── Iniciar tutorial ─────────────────────────────────────── */
  window.tutorialIniciar = function() {
    _tooltip = _el('tutorialTooltip')
    _banner  = _el('tutorialBanner')
    _overlay = _el('tutorialOverlay')
    if (!_tooltip || !_banner) return

    // Fecha o painel flutuante para o usuário ver os elementos da interface
    // Usa setTimeout para não conflitar com o evento de clique do botão
    const panel = _el('aiCopilotPanel')
    if (panel?.classList.contains('ai-open')) {
      setTimeout(() => panel.classList.remove('ai-open'), 50)
    }

    _ativo    = true
    _seqIndex = -1
    document.body.classList.add('tutorial-ativo')
    _overlay.classList.add('ativo')
    _banner.classList.add('ativo')

    /* Usa mouseover/mouseout no document para capturar eventos
       que emergem de QUALQUER elemento, incluindo filhos —
       com closest() identificamos qual [data-tutorial] é o alvo */
    document.addEventListener('mouseover', _onMouseenter, true)
    document.addEventListener('mouseout',  _onMouseleave, true)
    window.addEventListener('scroll',      _onScroll,    { passive:true })
    document.addEventListener('keydown',   _onKeydown)

    // Mostra o primeiro elemento após um frame
    setTimeout(window.tutorialProximo, 200)
  }

  /* ── Encerrar tutorial ────────────────────────────────────── */
  window.tutorialEncerrar = function() {
    _ativo = false
    if (_hideTimer) { clearTimeout(_hideTimer); _hideTimer = null }
    _esconderTooltip(true)
    document.body.classList.remove('tutorial-ativo')
    if (_overlay) _overlay.classList.remove('ativo')
    if (_banner)  _banner.classList.remove('ativo')
    document.removeEventListener('mouseover', _onMouseenter, true)
    document.removeEventListener('mouseout',  _onMouseleave, true)
    window.removeEventListener('scroll',      _onScroll)
    document.removeEventListener('keydown',   _onKeydown)
    _hoverTarget = null
    _seqIndex    = -1
  }

})()
/* ── fim TUTORIAL ── */


/* ══════════════════════════════════════════════════════════════
   MÓDULO IA CONFIG
   Gerencia a tabela de IAs na aba IAAPI com nova estrutura:
     COL A: Código (1, 2, 3...)
     COL B: Nome da IA (Gemini, Claude, GPT...)
     COL C: API Key
     COL D: ATIVO (SIM | NÃO)
   Expõe:
     window._iaLista        — array de IAs carregadas
     window.iaConfigCarregar()
     window.iaConfigAdicionarLinha()
     window.iaConfigSalvarLinha(cod)
     window.iaConfigToggleLinha(cod)
     window._iaGetAtivas()  — retorna só as IAs com ATIVO=SIM
     window._copilotMsg(txt)— exibe balão de sistema no chat
══════════════════════════════════════════════════════════════ */
;(function _moduloIaConfig() {
  'use strict'

  /* ── Estado ──────────────────────────────────────────────── */
  window._iaLista = []   // cache: [{cod, nome, key, ativo}, ...]
  let _salvando = {}

  /* ── Helpers ─────────────────────────────────────────────── */
  const _el = id => document.getElementById(id)

  function _setStatus(msg, tipo) {
    const el = _el('iaConfigStatus')
    if (!el) return
    const bgs  = { ok:'#dcfce7', erro:'#fee2e2', info:'#eff6ff', '':'var(--surface2)' }
    const txts = { ok:'#166534', erro:'#991b1b', info:'#1e40af', ''  :'var(--text-muted)' }
    el.style.display    = msg ? 'block' : 'none'
    el.style.background = bgs[tipo]  || bgs['']
    el.style.color      = txts[tipo] || txts['']
    el.textContent      = msg
  }

  /* ── Retorna IAs com ATIVO=SIM ───────────────────────────── */
  window._iaGetAtivas = function() {
    return window._iaLista.filter(ia => ia.ativo)
  }

  /* ── Balão de sistema no chat do Copilot ─────────────────── */
  /* Exibe um "pensamento" do Copilot no botão FAB — sem abrir o painel.
     Mostra uma bolha tooltip pulsante sobre o botão por 3.5s.           */
  /* ── Bolha de pensamento do PCA Copilot ──────────────────── */
  /* Aparece acima do botão FAB, sobre qualquer overlay (z=10001).
     Modo 'loading': dots animados + persiste até _copilotMsgFechar().
     Modo normal:    desaparece após 4s com fade.                    */
  let _copilotMsgTimer = null

  window._copilotMsg = function(txt, modo) {
    // Remove bolha anterior
    const anterior = document.getElementById('copilotThought')
    if (anterior) {
      anterior.style.transition = 'opacity .2s, transform .2s'
      anterior.style.opacity = '0'
      anterior.style.transform = 'scale(.9)'
      setTimeout(() => anterior.remove(), 220)
    }
    if (_copilotMsgTimer) { clearTimeout(_copilotMsgTimer); _copilotMsgTimer = null }

    const isLoading = modo === 'loading'
    const esc = s => String(s).replace(/</g,'&lt;').replace(/>/g,'&gt;')

    const bubble = document.createElement('div')
    bubble.id = 'copilotThought'
    bubble.innerHTML = `
      <div class="copilot-thought-inner">
        <div class="copilot-thought-avatar">
          <i data-lucide="sparkles" style="width:15px;height:15px;color:#fff;"></i>
        </div>
        <div>
          <div class="copilot-thought-text">${esc(txt)}</div>
          ${isLoading ? `<div class="copilot-thought-dots">
            <span></span><span></span><span></span>
          </div>` : ''}
        </div>
      </div>`

    document.body.appendChild(bubble)
    if (typeof lucide !== 'undefined') lucide.createIcons({ nodes: [bubble] })

    // Auto-remover se não for loading
    if (!isLoading) {
      _copilotMsgTimer = setTimeout(() => {
        bubble.style.transition = 'opacity .5s, transform .5s'
        bubble.style.opacity = '0'
        bubble.style.transform = 'scale(.88) translateY(10px)'
        setTimeout(() => { if (bubble.parentNode) bubble.remove() }, 520)
        _copilotMsgTimer = null
      }, 4000)
    }
  }

  /* Remove a bolha imediatamente (usado quando loading termina) */
  window._copilotMsgFechar = function() {
    if (_copilotMsgTimer) { clearTimeout(_copilotMsgTimer); _copilotMsgTimer = null }
    const b = document.getElementById('copilotThought')
    if (!b) return
    b.style.transition = 'opacity .4s, transform .4s'
    b.style.opacity = '0'
    b.style.transform = 'scale(.88) translateY(8px)'
    setTimeout(() => { if (b.parentNode) b.remove() }, 420)
  }

  /* ── Carregar IAs da planilha via Sheets API ─────────────── */
  window.iaConfigCarregar = async function() {
    if (!CONFIG_SHEET_ID || !GS_API_KEY) {
      _renderTabela(_iaListaDefault())
      return
    }
    _setStatus('Carregando IAs...', 'info')
    try {
      const url = `https://sheets.googleapis.com/v4/spreadsheets/${CONFIG_SHEET_ID}/values/IAAPI!A1:D200`
               + `?valueRenderOption=FORMATTED_VALUE&key=${GS_API_KEY}`
      const r = await fetch(url)
      if (!r.ok) {
        if (r.status === 400 || r.status === 404) {
          // Aba não existe — inicializa com defaults
          await _iaInicializarAba()
          return
        }
        throw new Error('HTTP ' + r.status)
      }
      const data = await r.json()
      const rows = (data.values || []).slice(1) // pula cabeçalho
      if (!rows.length) {
        await _iaInicializarAba()
        return
      }

      // Detectar estrutura legada (col A = "CHAVE_ANTHROPIC" ou nome de IA sem número)
      const primeiraColA = String(rows[0]?.[0] || '').trim().toUpperCase()
      const ehLegado = primeiraColA === 'CHAVE_ANTHROPIC' ||
                       primeiraColA === 'ANTHROPIC' ||
                       primeiraColA === 'GEMINI' ||
                       /^[A-Z_]+$/.test(primeiraColA)

      if (ehLegado) {
        await _iaMigrarLegado(rows)
        return
      }

      // Estrutura nova: A=Código, B=Nome, C=Key, D=Ativo
      window._iaLista = rows
        .filter(r => r[0] && r[1])
        .map(r => ({
          cod  : parseInt(r[0]) || 0,
          nome : String(r[1] || '').trim(),
          key  : String(r[2] || '').trim(),
          ativo: String(r[3] || 'SIM').toUpperCase() === 'SIM',
        }))
        .sort((a, b) => a.cod - b.cod)

      _setStatus('', '')
      _renderTabela(window._iaLista)
      _iaAtualizarSeletor()
    } catch(e) {
      _setStatus('Erro ao carregar: ' + e.message, 'erro')
    }
  }

  /* ── Defaults: Claude + Gemini ───────────────────────────── */
  function _iaListaDefault() {
    return [
      { cod:1, nome:'Claude (Anthropic)', key: typeof AI_API_KEY !== 'undefined' ? (AI_API_KEY||'') : '', ativo:true },
      { cod:2, nome:'Google Gemini',      key: typeof AI_GEMINI_KEY !== 'undefined' ? (AI_GEMINI_KEY||'') : '', ativo:true },
    ]
  }

  /* ── Inicializar aba com estrutura nova ──────────────────── */
  async function _iaInicializarAba() {
    window._iaLista = _iaListaDefault()
    _renderTabela(window._iaLista)
    _iaAtualizarSeletor()
    if (!WEBAPP_URL || !CONFIG_SHEET_ID) return

    // Cria a aba via POST cors com await real — elimina race condition
    const params = new URLSearchParams({ acao:'inicializarIaapi', configId:CONFIG_SHEET_ID })
    let abaConfirmada = false
    try {
      const r = await fetch(WEBAPP_URL, {
        method:'POST', mode:'cors',
        headers:{'Content-Type':'application/x-www-form-urlencoded'},
        body: params.toString(),
      })
      if (r.ok) {
        const json = await r.json().catch(() => ({}))
        abaConfirmada = json.ok !== false
      }
    } catch(_) {
      // Fallback: GET no-cors + delay para o servidor processar
      await fetch(`${WEBAPP_URL}?${params.toString()}`,
        { method:'GET', mode:'no-cors', cache:'no-store' }).catch(() => null)
      await new Promise(resolve => setTimeout(resolve, 1200))
      abaConfirmada = true  // fire-and-forget — assume sucesso
    }

    if (abaConfirmada) {
      // Aba criada com sucesso — salva os defaults sequencialmente
      for (const ia of window._iaLista) {
        await _gravarLinhaIa(ia)
      }
      mostrarToast({ title: 'IAAPI inicializada', sub: window._iaLista.length + ' IAs cadastradas' }, 'ok')
    }
  }

  /* ── Migrar estrutura legada → nova ──────────────────────── */
  async function _iaMigrarLegado(rows) {
    // Mapear chaves antigas (vertical: col A=nome, col B=key)
    const map = {}
    rows.forEach(r => {
      const nome = String(r[0]||'').trim().toUpperCase()
      map[nome] = String(r[1]||'').trim()
    })

    window._iaLista = [
      { cod:1, nome:'Claude (Anthropic)', key: map['ANTHROPIC']||'', ativo:true },
      { cod:2, nome:'Google Gemini',      key: map['GEMINI']||'',    ativo:true },
    ]
    // Preservar IA_ATIVO global
    const iaAtivoGlobal = map['IA_ATIVO']
    if (iaAtivoGlobal !== undefined) {
      const val = iaAtivoGlobal !== 'false'
      if (typeof AI_ATIVO !== 'undefined') window.AI_ATIVO = val
      localStorage.setItem('pca-ia-ativo', String(val))
    }

    _renderTabela(window._iaLista)
    _iaAtualizarSeletor()

    // Recria a aba com estrutura nova
    if (!WEBAPP_URL || !CONFIG_SHEET_ID) return
    const params = new URLSearchParams({ acao:'inicializarIaapi', configId:CONFIG_SHEET_ID })
    await fetch(`${WEBAPP_URL}?${params.toString()}`,
      { method:'GET', mode:'no-cors', cache:'no-store' }).catch(() => null)
    await new Promise(r => setTimeout(r, 800))
    for (const ia of window._iaLista) await _gravarLinhaIa(ia)
    _setStatus('Estrutura da IAAPI atualizada.', 'ok')
    setTimeout(() => _setStatus('', ''), 3000)
  }

  /* ── Renderizar tabela ───────────────────────────────────── */
  function _renderTabela(lista) {
    const tbody = _el('iaConfigTbody')
    if (!tbody) return
    if (!lista.length) {
      tbody.innerHTML = '<tr><td colspan="5" style="text-align:center;padding:32px;color:var(--text-muted);font-size:13px;">Nenhuma IA cadastrada. Clique em <strong>Adicionar IA</strong>.</td></tr>'
      return
    }
    tbody.innerHTML = lista.map(ia => _rowHTML(ia)).join('')
    if (typeof lucide !== 'undefined') lucide.createIcons({ nodes: [tbody] })
  }

  function _rowHTML(ia) {
    const cor  = ia.ativo ? '#059669' : '#94a3b8'
    const bg   = ia.ativo ? '#059669' : '#94a3b8'
    const left = ia.ativo ? '21px' : '3px'
    return `<tr id="iaRow-${ia.cod}">
      <td><span class="ia-badge-cod">${ia.cod}</span></td>
      <td>
        <input type="text" class="ia-key-input" id="iaNome-${ia.cod}"
          value="${String(ia.nome).replace(/"/g,'&quot;')}"
          placeholder="Nome da IA" style="">
      </td>
      <td>
        <div style="position:relative;">
          <input type="password" class="ia-key-input" id="iaKey-${ia.cod}"
            value="${ia.key}" placeholder="Chave API...">
          <button onclick="(function(){var i=document.getElementById('iaKey-${ia.cod}');i.type=i.type==='password'?'text':'password'})()"
            style="position:absolute;right:8px;top:50%;transform:translateY(-50%);background:none;border:none;cursor:pointer;color:var(--text-muted);"
            title="Mostrar/ocultar">
            <i data-lucide="eye" style="width:13px;height:13px;"></i>
          </button>
        </div>
      </td>
      <td style="text-align:center;">
        <div style="display:flex;align-items:center;justify-content:center;gap:6px;">
          <button class="ia-toggle-row" id="iaToggleRow-${ia.cod}"
            onclick="iaConfigToggleLinha(${ia.cod})"
            style="background:${bg};"
            title="${ia.ativo ? 'Ativo — clique para desativar' : 'Inativo — clique para ativar'}">
            <span class="ia-toggle-thumb" id="iaThumbRow-${ia.cod}" style="left:${left};"></span>
          </button>
          <span id="iaAtivoLabel-${ia.cod}" style="font-size:11px;font-weight:700;color:${cor};">
            ${ia.ativo ? 'SIM' : 'NÃO'}
          </span>
        </div>
      </td>
      <td style="text-align:center;">
        <div style="display:inline-flex;align-items:center;gap:6px;">
          <button class="ia-save-btn" id="iaSaveBtn-${ia.cod}"
            onclick="iaConfigSalvarLinha(${ia.cod})" title="Salvar alterações">
            <i data-lucide="save" style="width:12px;height:12px;"></i> Salvar
          </button>
          <button class="ia-save-btn" id="iaDelBtn-${ia.cod}"
            onclick="iaConfigExcluirLinha(${ia.cod})"
            style="background:linear-gradient(135deg,#ef4444,#dc2626);"
            title="Excluir esta IA">
            <i data-lucide="trash-2" style="width:12px;height:12px;"></i>
          </button>
        </div>
      </td>
    </tr>`
  }

  /* ── Adicionar nova linha ─────────────────────────────────── */
  window.iaConfigAdicionarLinha = function() {
    const proximo = window._iaLista.length
      ? Math.max(...window._iaLista.map(ia => ia.cod)) + 1
      : 1
    const nova = { cod:proximo, nome:'', key:'', ativo:true }
    window._iaLista.push(nova)
    _renderTabela(window._iaLista)
    setTimeout(() => _el(`iaNome-${proximo}`)?.focus(), 80)
  }

  /* ── Toggle ATIVO de uma linha ───────────────────────────── */
  window.iaConfigToggleLinha = function(cod) {
    const ia = window._iaLista.find(x => x.cod === cod)
    if (!ia) return
    ia.ativo = !ia.ativo
    // Atualiza visual sem re-renderizar toda a tabela
    const cor  = ia.ativo ? '#059669' : '#94a3b8'
    const left = ia.ativo ? '21px' : '3px'
    const btn  = _el(`iaToggleRow-${cod}`)
    const thb  = _el(`iaThumbRow-${cod}`)
    const lbl  = _el(`iaAtivoLabel-${cod}`)
    if (btn) btn.style.background = cor
    if (thb) thb.style.left = left
    if (lbl) { lbl.textContent = ia.ativo ? 'SIM' : 'NÃO'; lbl.style.color = cor }
  }

  /* ── Excluir linha individualmente ──────────────────────── */
  window.iaConfigExcluirLinha = async function(cod) {
    const ia = window._iaLista.find(x => x.cod === cod)
    if (!ia) return
    const nome = ia.nome || `IA ${cod}`
    const ok = await (typeof window._showConfirm === 'function'
      ? window._showConfirm(`Excluir "${nome}"?`)
      : Promise.resolve(confirm(`Excluir "${nome}"?`)))
    if (!ok) return

    // Remove do cache local
    window._iaLista = window._iaLista.filter(x => x.cod !== cod)
    _renderTabela(window._iaLista)
    _iaAtualizarSeletor()
    // Atualiza AI_ATIVO baseado em IAs ativas
    _iaAtualizarToggleGlobal()

    if (!WEBAPP_URL || !CONFIG_SHEET_ID) {
      mostrarToast(`"${nome}" removida localmente.`, 'ok'); return
    }
    try {
      const params = new URLSearchParams({
        acao    : 'excluirLinhaIa',
        configId: CONFIG_SHEET_ID,
        cod     : String(cod),
      })
      try {
        const r = await fetch(WEBAPP_URL, {
          method:'POST', mode:'cors',
          headers:{'Content-Type':'application/x-www-form-urlencoded'},
          body: params.toString(),
        })
        if (!r.ok) throw new Error('HTTP ' + r.status)
      } catch(_) {
        await fetch(`${WEBAPP_URL}?${params.toString()}`,
          { method:'GET', mode:'no-cors', cache:'no-store' })
      }
      mostrarToast(`IA "${nome}" excluída da PCA_CONFIG.`, 'ok')
    } catch(e) {
      mostrarToast('Erro ao excluir: ' + e.message, 'warn')
    }
  }

  /* ── Atualiza AI_ATIVO global conforme IAs ativas ────────── */
  function _iaAtualizarToggleGlobal() {
    const temAtiva = window._iaLista.some(ia => ia.ativo && ia.key)
    if (typeof window.AI_ATIVO !== 'undefined') window.AI_ATIVO = temAtiva
    localStorage.setItem('pca-ia-ativo', String(temAtiva))
    if (typeof window._iaAplicarEstado === 'function') window._iaAplicarEstado()
  }

  /* ── Salvar linha individualmente ────────────────────────── */
  window.iaConfigSalvarLinha = async function(cod) {
    if (_salvando[cod]) return
    const ia = window._iaLista.find(x => x.cod === cod)
    if (!ia) return
    // Lê valores atuais dos campos
    const nomeInput = _el(`iaNome-${cod}`)?.value.trim() || ia.nome
    const keyInput  = _el(`iaKey-${cod}`)?.value.trim()  || ia.key
    ia.nome = nomeInput
    ia.key  = keyInput
    // Atualiza variáveis globais compatíveis
    _iaAtualizarGlobais(ia)
    _iaAtualizarSeletor()
    _iaAtualizarToggleGlobal()

    _salvando[cod] = true
    const btn = _el(`iaSaveBtn-${cod}`)
    const lblOrig = btn ? btn.innerHTML : ''
    if (btn) {
      btn.disabled = true
      btn.innerHTML = '<i data-lucide="loader-2" style="width:12px;height:12px;animation:spin .7s linear infinite;display:inline-block;vertical-align:middle;"></i><span style="margin-left:5px;">Salvando...</span>'
      if (typeof lucide !== 'undefined') lucide.createIcons({ nodes: [btn] })
    }
    try {
      await _gravarLinhaIa(ia)
      if (WEBAPP_URL && CONFIG_SHEET_ID) {
        mostrarToast({ title: `IA ${ia.cod} gravada na PCA_CONFIG`, sub: ia.nome || '' }, 'ok')
        // Feedback visual rápido no botão
        if (btn) {
          btn.innerHTML = '<i data-lucide="check" style="width:12px;height:12px;color:#10b981;"></i><span style="margin-left:4px;color:#10b981;">Salvo</span>'
          if (typeof lucide !== 'undefined') lucide.createIcons({ nodes: [btn] })
          setTimeout(() => {
            if (btn) {
              btn.innerHTML = '<i data-lucide="save" style="width:12px;height:12px;"></i> Salvar'
              if (typeof lucide !== 'undefined') lucide.createIcons({ nodes: [btn] })
            }
          }, 2000)
        }
      } else {
        mostrarToast(`"${ia.nome}" salvo localmente. Web App não configurado — dados não persistem na planilha.`, 'warn')
        if (btn) {
          btn.innerHTML = '<i data-lucide="save" style="width:12px;height:12px;"></i> Salvar'
          if (typeof lucide !== 'undefined') lucide.createIcons({ nodes: [btn] })
        }
      }
    } catch(e) {
      mostrarToast('Erro ao salvar IA: ' + e.message, 'warn')
      if (btn) {
        btn.innerHTML = '<i data-lucide="alert-circle" style="width:12px;height:12px;color:#ef4444;"></i><span style="margin-left:4px;color:#ef4444;">Erro</span>'
        if (typeof lucide !== 'undefined') lucide.createIcons({ nodes: [btn] })
        setTimeout(() => {
          if (btn) {
            btn.innerHTML = '<i data-lucide="save" style="width:12px;height:12px;"></i> Salvar'
            if (typeof lucide !== 'undefined') lucide.createIcons({ nodes: [btn] })
          }
        }, 3000)
      }
    } finally {
      _salvando[cod] = false
      if (btn) btn.disabled = false
    }
  }

  /* ── Gravar linha no Apps Script ─────────────────────────── */
  async function _gravarLinhaIa(ia) {
    // Guard: só grava se o Web App estiver configurado
    if (!WEBAPP_URL || !CONFIG_SHEET_ID) {
      console.warn('[iaConfig] _gravarLinhaIa: WEBAPP_URL ou CONFIG_SHEET_ID ausente — gravação ignorada')
      return
    }
    const params = new URLSearchParams({
      acao    : 'salvarLinhaIa',
      configId: CONFIG_SHEET_ID,
      cod     : String(ia.cod),
      nome    : ia.nome,
      key     : ia.key,
      ativo   : ia.ativo ? 'SIM' : 'NÃO',
    })
    try {
      // Tentativa 1: POST cors — lê resposta
      const r = await fetch(WEBAPP_URL, {
        method:'POST', mode:'cors',
        headers:{'Content-Type':'application/x-www-form-urlencoded'},
        body: params.toString(),
      })
      if (!r.ok) throw new Error('HTTP ' + r.status)
      const json = await r.json().catch(() => ({}))
      if (json.ok === false) throw new Error(json.erro || 'Apps Script retornou erro')
      console.info('[iaConfig] gravado cod=' + ia.cod + ' nome=' + ia.nome)
    } catch(e) {
      // Tentativa 2: GET no-cors (fire-and-forget)
      console.warn('[iaConfig] POST falhou, usando GET no-cors:', e.message)
      await fetch(`${WEBAPP_URL}?${params.toString()}`,
        { method:'GET', mode:'no-cors', cache:'no-store' })
    }
  }

  /* ── Atualizar variáveis globais legadas ─────────────────── */
  function _iaAtualizarGlobais(ia) {
    const n = ia.nome.toUpperCase()
    if (n.includes('CLAUDE') || n.includes('ANTHROPIC')) {
      if (ia.key) { window.AI_API_KEY = ia.key; localStorage.setItem('pca-ai-key', ia.key) }
    } else if (n.includes('GEMINI') || n.includes('GOOGLE')) {
      if (ia.key) { window.AI_GEMINI_KEY = ia.key; localStorage.setItem('pca-gemini-key', ia.key) }
    }
  }

  /* ── Atualizar chips de seleção de IA no painel flutuante ── */
  window._iaAtualizarSeletor = function() {
    const sel = _el('aiIaSelector')
    // Atualiza AI_ATIVO baseado nas IAs com ATIVO=SIM e key preenchida
    const ativas = window._iaGetAtivas()
    const temIaAtiva = ativas.some(ia => ia.key && ia.key.trim())
    if (typeof window.AI_ATIVO !== 'undefined') window.AI_ATIVO = temIaAtiva
    localStorage.setItem('pca-ia-ativo', String(temIaAtiva))
    // Sincroniza a zona IA na UI
    if (typeof window._iaAplicarEstado === 'function') window._iaAplicarEstado()
    if (!sel) return
    if (!ativas.length) { sel.style.display = 'none'; return }
    sel.style.display = 'flex'

    // IA ativa atual (compatibilidade com sistema legado)
    const provAtual = typeof AI_PROVIDER !== 'undefined' ? AI_PROVIDER : 'anthropic'
    const iaAtualCod = ativas.find(ia => {
      const n = ia.nome.toUpperCase()
      return provAtual === 'gemini'
        ? (n.includes('GEMINI') || n.includes('GOOGLE'))
        : (n.includes('CLAUDE') || n.includes('ANTHROPIC'))
    })?.cod || ativas[0]?.cod

    sel.innerHTML = ativas.map(ia =>
      `<button class="ai-ia-chip${ia.cod === iaAtualCod ? ' ativa' : ''}"
        onclick="_iaSelecionarChip(${ia.cod})"
        title="${String(ia.nome).replace(/"/g,'&quot;')}">
        <span class="ai-ia-chip-dot"></span>
        ${String(ia.nome).replace(/</g,'&lt;')}
      </button>`
    ).join('')


  }

  /* ── Selecionar IA pelo chip ─────────────────────────────── */
  window._iaSelecionarChip = function(cod) {
    const ia = window._iaLista.find(x => x.cod === cod)
    if (!ia) return
    // Atualiza visual
    document.querySelectorAll('.ai-ia-chip').forEach(c => c.classList.remove('ativa'))
    const btn = document.querySelector(`.ai-ia-chip[onclick="_iaSelecionarChip(${cod})"]`)
    if (btn) btn.classList.add('ativa')
    // Atualiza provedor ativo
    const n = ia.nome.toUpperCase()
    const novoProv = (n.includes('GEMINI') || n.includes('GOOGLE')) ? 'gemini' : 'anthropic'
    window.AI_PROVIDER = novoProv
    localStorage.setItem('pca-ai-provider', novoProv)
    if (ia.key) {
      if (novoProv === 'gemini') {
        window.AI_GEMINI_KEY = ia.key; localStorage.setItem('pca-gemini-key', ia.key)
      } else {
        window.AI_API_KEY = ia.key; localStorage.setItem('pca-ai-key', ia.key)
      }
    }
    _cfgIaSalvarProvedor && _cfgIaSalvarProvedor(novoProv)
  }

  /* _iaRenderFaqChipsNoChat: removido — usa #aiFaqList unificado */

  /* ── FAQ responder no chat IA (vai para aiMessages) ─────── */
  window.aiFaqResponderNoChat = function(btn) {
    const pergunta = btn.textContent.trim()
    const resposta = btn.dataset.resposta || ''
    if (!resposta) return
    btn.style.opacity = '.4'; btn.disabled = true

    const msgs = _el('aiMessages')
    if (!msgs) return
    const esc = s => String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/\n/g,'<br>')
    const div = document.createElement('div')
    div.style.cssText = 'display:flex;flex-direction:column;gap:8px;padding:0 4px;animation:aiMsgIn .28s cubic-bezier(.22,1,.36,1) both;'
    div.innerHTML = `
      <div style="display:flex;justify-content:flex-end;">
        <div class="ai-msg-bubble" style="background:linear-gradient(135deg,#4361ee,#6f42c1);color:#fff;border-bottom-right-radius:5px;max-width:88%;padding:9px 13px;border-radius:14px;font-size:12.5px;line-height:1.5;">${esc(pergunta)}</div>
      </div>
      <div style="display:flex;gap:8px;align-items:flex-start;">
        <div class="ai-msg-icon">
          <i data-lucide="sparkles" style="width:13px;height:13px;color:#fff;"></i>
        </div>
        <div class="ai-msg-bubble" style="background:var(--lg-bg-sm);border:1px solid var(--lg-border-dim);color:var(--text);border-bottom-left-radius:5px;max-width:88%;padding:10px 14px;border-radius:14px;font-size:12.5px;line-height:1.6;">${esc(resposta)}</div>
      </div>`
    msgs.appendChild(div)
    msgs.scrollTop = msgs.scrollHeight
    if (typeof lucide !== 'undefined') lucide.createIcons({ nodes: [div] })
  }

  /* ── Hook: carregar ao abrir seção IA Copilot ───────────── */
  ;(function _iaCfgBoot() {
    const origCfg = window.cfgMostrarSecao
    if (typeof origCfg === 'function' && !window.__iaCfgPatched) {
      window.__iaCfgPatched = true
      window.cfgMostrarSecao = function(id) {
        origCfg(id)
        if (id === 'ia-copilot') iaConfigCarregar()
      }
    }
    // Carrega IAs no boot após bootstrapSistema
    const origBoot = window.bootstrapSistema
    if (typeof origBoot === 'function' && !window.__iaBootPatched2) {
      window.__iaBootPatched2 = true
      window.bootstrapSistema = async function() {
        const r = await origBoot.apply(this, arguments)
        if (CONFIG_SHEET_ID && GS_API_KEY) {
          iaConfigCarregar().catch(() => null)
        }
        return r
      }
    }
  })()

})()
/* ── fim MÓDULO IA CONFIG ── */


/* ══════════════════════════════════════════════════════════════
   MÓDULO: BUSCA INTELIGENTE DE ITENS NO FAQ
   Integra os dados do PCA (array `dados`) com o motor de busca FAQ.
   Quando o usuário digita no campo de busca do painel FAQ, o sistema
   consulta também os itens PCA e exibe resultados contextuais.
   Expõe:
     window._faqBuscarPorItem(query) → { faqs, itens } | null
     window._faqRenderResultadosItem(query) → void
══════════════════════════════════════════════════════════════ */
;(function _moduloBuscaItemFaq() {
  'use strict'

  /* ── Normalização ────────────────────────────────────────── */
  function _n(s) {
    return String(s || '').toLowerCase()
      .normalize('NFD').replace(/[\u0300-\u036f]/g, '')  // remove acentos
      .replace(/[^a-z0-9\s]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim()
  }

  /* ── Busca itens PCA pelo nome do produto ────────────────── */
  function _buscarItensPCA(query) {
    const q = _n(query)
    if (!q || q.length < 3) return []
    const arr = typeof dados !== 'undefined' && Array.isArray(dados) ? dados : []
    if (!arr.length) return []

    const qToks = q.split(' ').filter(w => w.length > 2)
    return arr
      .map(item => {
        const produto = _n(String(item['produto'] || item['PRODUTO'] ||
                                  item['descricao'] || item['item'] || ''))
        if (!produto) return null
        // Score: número de tokens da query que aparecem no produto
        const hits = qToks.filter(t => produto.includes(t)).length
        if (hits === 0) return null
        return { item, score: hits / qToks.length }
      })
      .filter(Boolean)
      .sort((a, b) => b.score - a.score)
      .slice(0, 5)  // máximo 5 itens relacionados
      .map(r => r.item)
  }

  /* ── Busca FAQs relacionadas ao query ────────────────────── */
  function _buscarFaqsRelacionadas(query) {
    if (!window._faqBuscarResposta) return null
    return window._faqBuscarResposta(query)
  }

  /* ── API pública: busca combinada item + FAQ ─────────────── */
  window._faqBuscarPorItem = function(query) {
    if (!query || query.trim().length < 2) return null
    const itens = _buscarItensPCA(query)
    const faqMatch = _buscarFaqsRelacionadas(query)
    if (!itens.length && !faqMatch) return null
    return { itens, faqMatch }
  }

  /* ── Renderiza resultados de item no painel FAQ ──────────── */
  window._faqRenderResultadosItem = function(query) {
    const container = document.getElementById('aiFaqList')
    if (!container) return

    const resultado = window._faqBuscarPorItem(query)
    if (!resultado) {
      // Sem match de item — comportamento padrão (chips FAQ)
      if (typeof window.aiFaqRenderChips === 'function') window.aiFaqRenderChips(query)
      return
    }

    const { itens, faqMatch } = resultado
    let html = ''

    // Bloco de itens PCA encontrados
    if (itens.length) {
      const esc = s => String(s || '').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      const fmt = v => {
        const n = parseFloat(String(v || '0').replace(/[^\d,.-]/g, '').replace(',', '.')) || 0
        return 'R$ ' + n.toLocaleString('pt-BR', { minimumFractionDigits:2, maximumFractionDigits:2 })
      }
      html += `<div style="font-size:10px;font-weight:700;color:#7c3aed;text-transform:uppercase;letter-spacing:.05em;margin:4px 0 5px;padding:0 2px;">
        <i data-lucide="package" style="width:10px;height:10px;vertical-align:middle;"></i>
        Itens PCA encontrados
      </div>`
      html += itens.map(item => {
        const prod  = esc(item['produto'] || item['PRODUTO'] || item['descricao'] || 'Item')
        const local = esc(item['local'] || item['LOCAL'] || item['secretaria'] || '')
        const valor = fmt(typeof getValor === 'function' ? getValor(item) : item['valor'] || 0)
        return `<div style="padding:7px 10px;background:rgba(124,58,237,.06);border:1px solid rgba(124,58,237,.15);border-radius:9px;font-size:11.5px;margin-bottom:4px;">
          <div style="font-weight:700;color:var(--text);margin-bottom:2px;">${prod}</div>
          <div style="color:var(--text-muted);display:flex;gap:8px;flex-wrap:wrap;">
            ${local ? `<span>${local}</span>` : ''}
            <span style="color:#7c3aed;font-weight:600;">${valor}</span>
          </div>
        </div>`
      }).join('')
    }

    // FAQ relevante relacionada
    if (faqMatch && faqMatch.faq) {
      const esc = s => String(s || '').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      html += `<div style="font-size:10px;font-weight:700;color:#ea580c;text-transform:uppercase;letter-spacing:.05em;margin:8px 0 5px;padding:0 2px;">
        <i data-lucide="help-circle" style="width:10px;height:10px;vertical-align:middle;"></i>
        Dúvida relacionada
      </div>`
      html += `<button class="ai-faq-chip" onclick="aiFaqResponder(this)"
        data-faq-id="${esc(faqMatch.faq.id)}"
        title="${esc(faqMatch.faq.pergunta)}"
        style="border-color:rgba(234,88,12,.25);background:rgba(234,88,12,.06);">
        ${esc(faqMatch.faq.pergunta)}
      </button>`
    }

    if (html) {
      container.innerHTML = html
      if (typeof lucide !== 'undefined') lucide.createIcons({ nodes: [container] })
    } else {
      if (typeof window.aiFaqRenderChips === 'function') window.aiFaqRenderChips(query)
    }
  }

  /* ── Hook: substituir aiFaqFiltrarPainel pela busca inteligente ── */
  const _origFiltrar = window.aiFaqFiltrarPainel
  window.aiFaqFiltrarPainel = function(v) {
    if (!v || v.trim().length < 2) {
      // Input vazio ou muito curto — exibe todos os chips
      if (typeof window.aiFaqRenderChips === 'function') window.aiFaqRenderChips()
      return
    }
    // Tenta busca por item primeiro; se não houver hits, usa busca padrão de FAQ
    const resultado = window._faqBuscarPorItem(v)
    if (resultado && (resultado.itens.length || resultado.faqMatch)) {
      window._faqRenderResultadosItem(v)
    } else {
      if (typeof window.aiFaqRenderChips === 'function') window.aiFaqRenderChips(v)
    }
  }

})()
/* ── fim MÓDULO BUSCA ITEM FAQ ── */
