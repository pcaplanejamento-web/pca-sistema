/** chat.js — Configuracao de IAs (IAAPI) + PCA Copilot
 *  Dependências: config.js, storage.js, faq.js */


// --- Modulo IA Config ---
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

// --- PCA Copilot ---

/* ══════════════════════════════════════════════════════════════
   MÓDULO CHART EXPLORER (CEO v2)
   Versão aprimorada com:
   • Cartão de detalhe flutuante ao clicar
   • Modo "Explorar": barras horizontais para todos os valores
   • Animação de offset explode nas fatias
   • Suporte completo a pie, doughnut e bar charts
   • Desktop (hover/click) e mobile (tap)
══════════════════════════════════════════════════════════════ */
;(function() {

  /* ── Estado interno ── */
  var _inst       = null   // Chart.js no modal
  var _fonteId    = null   // canvasId original
  var _ativo      = -1     // índice do elemento selecionado
  var _modo       = 'grafico'  // 'grafico' | 'barras'
  var _cache      = {}     // { labels, valores, cores, total, tipo }
  var _rafId      = null   // requestAnimationFrame para o detail card

  /* ── Helpers ── */
  function _fmt(v) {
    return typeof formatBRL === 'function'
      ? formatBRL(v)
      : v.toLocaleString('pt-BR', { style:'currency', currency:'BRL' })
  }

  function _getChart(canvasId) {
    var cv = document.getElementById(canvasId)
    if (!cv) return null
    if (typeof Chart !== 'undefined' && Chart.getChart) return Chart.getChart(cv)
    if (typeof charts !== 'undefined')
      return charts.find(function(c) { return c.canvas === cv }) || null
    return null
  }

  function _getCores(chart) {
    try {
      var ds = chart.data.datasets[0]
      if (Array.isArray(ds.backgroundColor)) return ds.backgroundColor.slice()
      return (chart.data.labels || []).map(function(_, i) {
        var b = ds.backgroundColor || '#4361ee'
        return Array.isArray(b) ? b[i] : b
      })
    } catch(e) { return [] }
  }

  function _el(id) { return document.getElementById(id) }

  /* ── Abre o modal ── */
  window.ceoAbrir = function(canvasId, titulo) {
    var chartFonte = _getChart(canvasId)
    if (!chartFonte) return

    _fonteId = canvasId
    _ativo   = -1
    _modo    = 'grafico'

    var tipo   = chartFonte.config.type
    var isPie  = ['pie','doughnut'].includes(tipo)
    var labels = (chartFonte.data.labels || []).slice()
    var vals   = ((chartFonte.data.datasets[0] || {}).data || []).slice()
    var cores  = _getCores(chartFonte)
    var total  = vals.reduce(function(s, v) { return s + (v || 0) }, 0)

    _cache = { labels:labels, valores:vals, cores:cores, total:total, tipo:tipo, isPie:isPie }

    /* Header */
    _el('ceoTitle').textContent    = titulo || 'Gráfico'
    _el('ceoSubtitle').textContent = isPie
      ? 'Clique em uma fatia ou item da lista para explorar'
      : 'Clique em uma barra para ver detalhes'
    _el('ceoHeaderIcon').innerHTML =
      '<i data-lucide="' + (isPie ? 'pie-chart' : 'bar-chart-2') + '" style="width:18px;height:18px;"></i>'

    /* Painel lateral: só para pie/doughnut no modo gráfico */
    _el('ceoSlicesPanel').style.display = isPie ? '' : 'none'

    /* Pequenas */
    var nPeq = isPie
      ? vals.filter(function(v) { return total > 0 && (v/total)*100 < 2 }).length
      : 0
    if (nPeq > 0) {
      _el('ceoPequenasBadge').style.display = ''
      _el('ceoPequenasCount').textContent   = nPeq
    } else {
      _el('ceoPequenasBadge').style.display = 'none'
    }

    /* Footer */
    _el('ceoFooterText').textContent =
      labels.length + ' ' + (isPie ? 'categorias' : 'períodos') +
      (nPeq > 0 ? ' · use Explorar para ver as menores' : '')

    /* Botões toolbar */
    _el('ceoBtnGrafico').classList.add('ceo-btn-active')
    _el('ceoBtnBarras').classList.remove('ceo-btn-active')

    /* Abre overlay */
    var overlay = _el('chartExplodeOverlay')
    overlay.classList.add('ceo-open')

    /* Ícones Lucide */
    if (typeof lucide !== 'undefined') {
      lucide.createIcons({ nodes: [_el('ceoHeader'), _el('ceoToolbar')] })
    }

    /* Esconde detail card */
    _esconderDetail()

    /* Constrói gráfico */
    _construirGrafico()

    /* Listeners globais */
    overlay._clickFn = function(e) { if (e.target === overlay) window.ceoFechar() }
    overlay.addEventListener('click', overlay._clickFn)
    overlay._keyFn   = function(e) { if (e.key === 'Escape') window.ceoFechar() }
    document.addEventListener('keydown', overlay._keyFn)
    document.body.style.overflow = 'hidden'
  }

  /* ── Fecha e limpa ── */
  window.ceoFechar = function() {
    var overlay = _el('chartExplodeOverlay')
    overlay.classList.remove('ceo-open')
    if (overlay._clickFn) overlay.removeEventListener('click', overlay._clickFn)
    if (overlay._keyFn)   document.removeEventListener('keydown', overlay._keyFn)
    if (_inst) { _inst.destroy(); _inst = null }
    if (_rafId) { cancelAnimationFrame(_rafId); _rafId = null }
    _el('ceoSlicesList').innerHTML = ''
    _el('ceoBarsWrap').innerHTML   = ''
    _el('ceoBarsWrap').classList.remove('ceo-bars-visible')
    _el('ceoCanvasWrap').style.display = ''
    _el('ceoSlicesPanel').style.display = ''
    _esconderDetail()
    document.body.style.overflow = ''
    _fonteId = null; _ativo = -1; _cache = {}
  }

  /* ── Modo Gráfico ── */
  window.ceoModoGrafico = function() {
    _modo = 'grafico'
    _ativo = -1
    _el('ceoBtnGrafico').classList.add('ceo-btn-active')
    _el('ceoBtnBarras').classList.remove('ceo-btn-active')
    _el('ceoBarsWrap').classList.remove('ceo-bars-visible')
    _el('ceoBarsWrap').innerHTML = ''
    _el('ceoCanvasWrap').style.display = ''
    _el('ceoSlicesPanel').style.display = _cache.isPie ? '' : 'none'
    _esconderDetail()
    if (!_inst) _construirGrafico()
    else { _inst.data.datasets[0].offset = []; _inst.update() }
  }

  /* ── Modo Explorar (barras horizontais) ── */
  window.ceoModoBarras = function() {
    _modo = 'barras'
    _ativo = -1
    _el('ceoBtnGrafico').classList.remove('ceo-btn-active')
    _el('ceoBtnBarras').classList.add('ceo-btn-active')
    _el('ceoCanvasWrap').style.display = 'none'
    _el('ceoSlicesPanel').style.display = 'none'
    _esconderDetail()
    _renderizarBarras()
    _el('ceoBarsWrap').classList.add('ceo-bars-visible')
  }

  /* ── Constrói Chart.js no canvas do modal ── */
  function _construirGrafico() {
    if (_inst) { _inst.destroy(); _inst = null }
    var canvas = _el('ceoCanvas')
    if (!canvas || !Object.keys(_cache).length) return

    var { labels, valores, cores, total, tipo, isPie } = _cache

    /* Dataset */
    var dataset = { data: valores, backgroundColor: cores }
    if (isPie) {
      dataset.hoverOffset  = 22   // fatia empurra para fora no hover
      dataset.offset       = 0    // offset base
      dataset.borderWidth  = 2
      dataset.borderColor  = 'transparent'
    } else {
      dataset.borderRadius   = 5
      dataset.borderSkipped  = false
    }

    /* Callback tooltip */
    var tipLabel = function(ctx) {
      var raw = isPie ? ctx.parsed : ctx.parsed.y
      var pct = total > 0 ? ((raw / total) * 100).toFixed(1) : '0.0'
      return '  ' + _fmt(raw) + '  (' + pct + '%)'
    }

    /* Opções */
    var opts = {
      responsive: true,
      maintainAspectRatio: true,
      animation: { duration: 500, easing: 'easeOutCubic' },
      plugins: {
        legend: { display: false },
        tooltip: {
          callbacks: { label: tipLabel },
          padding: 10,
          cornerRadius: 8
        }
      }
    }

    if (isPie) {
      /* Click: destacar fatia com explosion effect */
      opts.onClick = function(evt, elements) {
        if (!elements.length) { _destacarFatia(-1); return }
        var idx = elements[0].index
        _destacarFatia(_ativo === idx ? -1 : idx)
        /* Posiciona o detail card próximo ao evento */
        var rect = canvas.getBoundingClientRect()
        var wrap = _el('ceoCanvasWrap').getBoundingClientRect()
        _mostrarDetail(idx, evt.x - wrap.left, evt.y - wrap.top)
      }
      opts.onHover = function(evt, elements) {
        evt.native.target.style.cursor = elements.length ? 'pointer' : 'default'
      }
    } else {
      /* Bar: click para detalhe */
      opts.onClick = function(evt, elements) {
        if (!elements.length) { _destacarFatia(-1); _esconderDetail(); return }
        var idx = elements[0].index
        _destacarFatia(_ativo === idx ? -1 : idx)
        var wrap = _el('ceoCanvasWrap').getBoundingClientRect()
        if (_ativo >= 0) _mostrarDetail(idx, evt.x - wrap.left, evt.y - wrap.top)
        else _esconderDetail()
      }
      opts.onHover = function(evt, elements) {
        evt.native.target.style.cursor = elements.length ? 'pointer' : 'default'
      }
      opts.scales = {
        y: {
          ticks: {
            callback: function(v) {
              if (v >= 1e6) return 'R$' + (v/1e6).toFixed(1) + 'M'
              if (v >= 1e3) return 'R$' + (v/1e3).toFixed(0) + 'K'
              return _fmt(v)
            }
          }
        }
      }
    }

    _inst = new Chart(canvas, { type: tipo, data: { labels: labels, datasets: [dataset] }, options: opts })

    /* Renderiza lista lateral */
    if (isPie) _renderizarLateral()
  }

  /* ── Destaca elemento no gráfico (explosion effect) ── */
  function _destacarFatia(idx) {
    _ativo = idx
    if (!_inst) return

    var isPie = _cache.isPie
    var len   = (_cache.labels || []).length

    if (isPie) {
      /* Offset array: fatia ativa fica "explodida" para fora */
      var offsets = []
      for (var i = 0; i < len; i++) {
        offsets.push(i === idx ? 20 : (idx >= 0 ? 2 : 0))
      }
      _inst.data.datasets[0].offset = offsets

      /* Opacidade: demais fatias ficam levemente apagadas */
      if (idx >= 0) {
        _inst.data.datasets[0].backgroundColor = _cache.cores.map(function(c, i) {
          return i === idx ? c : _hexAlpha(c, 0.38)
        })
      } else {
        _inst.data.datasets[0].backgroundColor = _cache.cores.slice()
      }
    } else {
      /* Bar: destaca barra ativa com brilho */
      _inst.data.datasets[0].backgroundColor = _cache.cores.map(function(c, i) {
        return i === idx ? c : _hexAlpha(c, idx >= 0 ? 0.35 : 1)
      })
    }

    _inst.update('active')

    /* Sincroniza lista lateral */
    document.querySelectorAll('.ceo-slice-item').forEach(function(el) {
      var i = parseInt(el.getAttribute('data-idx'), 10)
      el.classList.toggle('ceo-active', i === idx)
      if (i === idx) el.scrollIntoView({ block: 'nearest', behavior: 'smooth' })
    })
    /* Sincroniza barras horizontais */
    document.querySelectorAll('.ceo-bar-track').forEach(function(el) {
      var i = parseInt(el.getAttribute('data-idx'), 10)
      el.classList.toggle('ceo-bar-active', i === idx)
    })
  }

  /* ── Converte cor para rgba com alpha reduzido ── */
  function _hexAlpha(cor, alpha) {
    /* Suporta hex #rrggbb, rgb(), rgba() e nomes de cor */
    try {
      var tmp = document.createElement('div')
      tmp.style.color = cor
      document.body.appendChild(tmp)
      var computed = getComputedStyle(tmp).color
      document.body.removeChild(tmp)
      var m = computed.match(/\d+/g)
      if (m && m.length >= 3) {
        return 'rgba(' + m[0] + ',' + m[1] + ',' + m[2] + ',' + alpha + ')'
      }
    } catch(e) {}
    return cor
  }

  /* ── Exibe o cartão de detalhe flutuante ── */
  function _mostrarDetail(idx, x, y) {
    var { labels, valores, total, cores } = _cache
    var label = labels[idx] || '—'
    var val   = valores[idx] || 0
    var pct   = total > 0 ? ((val/total)*100).toFixed(1) : '0.0'
    var cor   = cores[idx]  || '#4361ee'
    /* Ranking */
    var rank  = valores.slice().sort(function(a,b) { return b-a }).indexOf(val) + 1

    _el('ceoDetailColor').style.background = cor
    _el('ceoDetailName').textContent        = label
    _el('ceoDetailVal').textContent         = _fmt(val)
    _el('ceoDetailPct').textContent         = pct + '%'
    _el('ceoDetailRank').textContent        = rank + 'º de ' + labels.length
    _el('ceoDetailBarFill').style.background = cor
    _el('ceoDetailBarFill').style.width      = pct + '%'

    var card = _el('ceoDetailCard')
    var wrap = _el('ceoCanvasWrap')
    var ww   = wrap.offsetWidth, wh = wrap.offsetHeight
    var cw   = 220, ch = 140

    /* Posiciona o card evitando sair do painel */
    var cx = Math.min(x + 16, ww - cw - 10)
    var cy = Math.min(y - 10, wh - ch - 10)
    cx = Math.max(cx, 10); cy = Math.max(cy, 10)

    card.style.left = cx + 'px'
    card.style.top  = cy + 'px'
    card.classList.add('ceo-detail-visible')
  }

  function _esconderDetail() {
    var card = _el('ceoDetailCard')
    if (card) card.classList.remove('ceo-detail-visible')
  }

  /* ── Renderiza lista lateral de fatias ── */
  function _renderizarLateral() {
    var { labels, valores, cores, total } = _cache
    var lista = _el('ceoSlicesList')
    if (!lista) return

    var itens = labels.map(function(lbl, i) {
      return { idx: i, label: lbl, valor: valores[i] || 0, cor: cores[i] || '#ccc' }
    }).sort(function(a,b) { return b.valor - a.valor })

    lista.innerHTML = itens.map(function(item) {
      var pct  = total > 0 ? ((item.valor/total)*100) : 0
      var peq  = pct < 2
      return '<div class="ceo-slice-item' + (peq ? ' ceo-slice-small' : '') + '" ' +
             'data-idx="' + item.idx + '" ' +
             'onclick="ceoClicarFatia(' + item.idx + ')" ' +
             'title="' + item.label + ': ' + _fmt(item.valor) + ' (' + pct.toFixed(1) + '%)">' +
               '<span class="ceo-slice-dot" style="background:' + item.cor + ';"></span>' +
               '<span class="ceo-slice-info">' +
                 '<div class="ceo-slice-label">' + item.label + '</div>' +
                 '<div class="ceo-slice-val">' + _fmt(item.valor) + '</div>' +
               '</span>' +
               '<span class="ceo-slice-pct">' + pct.toFixed(1) + '%</span>' +
             '</div>'
    }).join('')
  }

  /* ── Renderiza painel de barras horizontais ── */
  function _renderizarBarras() {
    var { labels, valores, cores, total } = _cache
    var wrap = _el('ceoBarsWrap')
    if (!wrap) return

    /* Ordena por valor decrescente */
    var itens = labels.map(function(lbl, i) {
      return { idx: i, label: lbl, valor: valores[i] || 0, cor: cores[i] || '#4361ee' }
    }).sort(function(a,b) { return b.valor - a.valor })

    var maxVal = itens[0] ? itens[0].valor : 1

    wrap.innerHTML = itens.map(function(item, pos) {
      var pct    = total > 0 ? ((item.valor/total)*100).toFixed(1) : '0.0'
      var barPct = maxVal > 0 ? ((item.valor/maxVal)*100).toFixed(2) : '0'
      var delay  = pos * 35  // animação escalonada

      return '<div class="ceo-bar-row" style="animation-delay:' + delay + 'ms">' +
               '<div class="ceo-bar-label" title="' + item.label + '" ' +
                    'onclick="ceoClicarFatia(' + item.idx + ')">' + item.label + '</div>' +
               '<div class="ceo-bar-track" data-idx="' + item.idx + '" ' +
                    'onclick="ceoClicarBarraH(' + item.idx + ',event)">' +
                 '<div class="ceo-bar-fill" style="width:0%;background:' + item.cor + ';" ' +
                      'data-w="' + barPct + '"></div>' +
                 '<span class="ceo-bar-pct-inline">' + pct + '%</span>' +
               '</div>' +
               '<div class="ceo-bar-val">' + _fmt(item.valor) + '</div>' +
             '</div>'
    }).join('')

    /* Anima barras após render (rAF garante que o DOM já pintou) */
    requestAnimationFrame(function() {
      requestAnimationFrame(function() {
        wrap.querySelectorAll('.ceo-bar-fill').forEach(function(el) {
          el.style.width = el.getAttribute('data-w') + '%'
        })
      })
    })
  }

  /* ── Click em barra horizontal ── */
  window.ceoClicarBarraH = function(idx, evt) {
    _destacarFatia(_ativo === idx ? -1 : idx)
    if (_ativo >= 0) {
      var wrap = _el('ceoBarsWrap').getBoundingClientRect()
      _mostrarDetail(idx, evt.clientX - wrap.left, evt.clientY - wrap.top)
    } else {
      _esconderDetail()
    }
  }

  /* ── Click na lista lateral ── */
  window.ceoClicarFatia = function(idx) {
    var novo = _ativo === idx ? -1 : idx
    _destacarFatia(novo)

    /* Se estamos no modo gráfico e é um gráfico de pizza, mostra detail card */
    if (_modo === 'grafico' && _cache.isPie && novo >= 0) {
      /* Obtém coordenadas aproximadas do centro da fatia */
      var canvas = _el('ceoCanvas')
      if (canvas && _inst) {
        var meta = _inst.getDatasetMeta(0)
        if (meta && meta.data && meta.data[novo]) {
          var elem = meta.data[novo]
          var wrap = _el('ceoCanvasWrap').getBoundingClientRect()
          var ex   = elem.x + (elem.outerRadius || 60) * Math.cos(elem.startAngle + (elem.endAngle - elem.startAngle)/2) * 0.6
          var ey   = elem.y + (elem.outerRadius || 60) * Math.sin(elem.startAngle + (elem.endAngle - elem.startAngle)/2) * 0.6
          _mostrarDetail(novo, ex, ey)
        } else {
          _esconderDetail()
        }
      }
    } else if (_modo === 'barras' && novo >= 0) {
      var barEl = document.querySelector('.ceo-bar-track[data-idx="' + novo + '"]')
      if (barEl) {
        var rect = barEl.getBoundingClientRect()
        var wrap = _el('ceoBarsWrap').getBoundingClientRect()
        _mostrarDetail(novo, rect.right - wrap.left + 10, rect.top - wrap.top)
      }
    } else {
      _esconderDetail()
    }
  }

})()
/* ── fim MÓDULO CHART EXPLORER v2 ── */
/* ══════════════════════════════════════════════════════════════
   LIQUID GLASS NAVBAR — comportamento adaptativo ao scroll
   ──────────────────────────────────────────────────────────────
   Arquitetura de performance:
   • passive scroll listener   → nunca bloqueia o compositor
   • requestAnimationFrame     → máximo 1 cálculo por frame 60fps
   • comparação de booleano    → zero DOM por frame sem mudança
   • CSS controla a animação   → GPU-friendly, sem style por frame
   • ResizeObserver            → re-sincroniza --hdr-h em resize
   • --hdr-h no :root          → banner sticky sempre alinhado
══════════════════════════════════════════════════════════════ */
;(function _lgNavbar() {

  var _hdr      = null    /* elemento <header>          */
  var _rafPend  = false   /* RAF pendente               */
  var _compact  = false   /* estado compacto ativo      */
  var THRESHOLD = 24      /* px de scroll para compacto */

  /* Publica a altura real do header como variável CSS global.
     Mantém o banner sticky (.ci-search-banner) sempre alinhado
     independentemente do estado (normal ou compacto).          */
  function _syncHeight() {
    if (!_hdr) return
    var h = _hdr.getBoundingClientRect().height
    document.documentElement.style.setProperty('--hdr-h', Math.round(h) + 'px')
  }

  /* Avalia o scroll e alterna a classe CSS.
     Chamado via requestAnimationFrame — máximo 1x por frame.   */
  function _tick() {
    _rafPend = false
    if (!_hdr) return
    var shouldCompact = window.scrollY > THRESHOLD
    if (shouldCompact === _compact) return   /* nada mudou */
    _compact = shouldCompact
    if (_compact) {
      _hdr.classList.add('hdr-compact')
    } else {
      _hdr.classList.remove('hdr-compact')
    }
    /* Aguarda a transição CSS (320ms) para sincronizar --hdr-h */
    setTimeout(_syncHeight, 340)
  }

  /* Agenda um RAF apenas se ainda não há um pendente.
     Garante no máximo 1 cálculo por frame independente da
     velocidade de scroll do usuário.                           */
  function _onScroll() {
    if (_rafPend) return
    _rafPend = true
    requestAnimationFrame(_tick)
  }

  function _init() {
    _hdr = document.querySelector('header')
    if (!_hdr) return

    /* Valor inicial de --hdr-h */
    _syncHeight()

    /* Re-sincroniza ao rotacionar tela ou mudar zoom do sistema */
    if (typeof ResizeObserver !== 'undefined') {
      new ResizeObserver(_syncHeight).observe(_hdr)
    }

    /* passive:true → scroll nunca bloqueia o thread de composição */
    window.addEventListener('scroll', _onScroll, { passive: true })

    /* Define estado correto se a página já estiver rolada ao abrir */
    _tick()
  }

  /* Aguarda DOM pronto */
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', _init)
  } else {
    _init()
  }

})()
/* ── fim LIQUID GLASS NAVBAR ── */

/* ══════════════════════════════════════════════════════════════
   PCA COPILOT — Assistente de IA com Claude API + tool_use
   ──────────────────────────────────────────────────────────────
   Arquitetura:
   • _aiTools[]          → ferramentas que o Claude pode invocar
   • _aiExecuteTool()    → executa as ferramentas localmente
     (zero latência — dados já estão em dados[] na memória)
   • _aiBuildContext()   → contexto compacto enviado a cada turno
   • aiEnviar()          → orquestra a conversa multi-turn
   • aiTogglePanel()     → abre/fecha o painel Liquid Glass
══════════════════════════════════════════════════════════════ */
;(function _pcaCopilot() {

  /* ── Configuração ──────────────────────────────────────────── */
  const ANTHROPIC_MODEL    = 'claude-sonnet-4-6'
  const ANTHROPIC_ENDPOINT = 'https://api.anthropic.com/v1/messages'
  /* Modelos Gemini em ordem de preferência (API v1beta — março/2026).
     gemini-2.0-flash  : padrão atual, gratuito, disponível na v1beta.
     gemini-2.0-flash-lite: alternativa leve.
     gemini-1.5-flash e gemini-1.5-flash-latest foram descontinuados. */
  const GEMINI_MODELS   = ['gemini-2.0-flash', 'gemini-2.0-flash-lite']
  const GEMINI_BASE     = 'https://generativelanguage.googleapis.com/v1beta/models/'
  // GEMINI_MODEL/ENDPOINT mantidos para compatibilidade com cfgTestarIaKey
  const GEMINI_MODEL    = GEMINI_MODELS[0]
  const GEMINI_ENDPOINT = GEMINI_BASE + GEMINI_MODEL + ':generateContent'

  /* Retorna { prov, key } para a chamada atual.
     CORREÇÃO 5: verificação com .trim() para evitar que strings vazias
     passem pelo operador && e acabem lendo valor desatualizado do localStorage. */
  function _getProviderConfig() {
    // Prioridade 1: _iaLista (sistema novo com múltiplas IAs)
    const lista = typeof window._iaLista !== 'undefined' ? window._iaLista : []
    const ativas = lista.filter(ia => ia.ativo && ia.key && ia.key.trim())
    if (ativas.length) {
      const prov = typeof AI_PROVIDER !== 'undefined' ? AI_PROVIDER : 'anthropic'
      // Tenta match pelo provedor ativo; fallback para primeira ativa
      const match = ativas.find(ia => {
        const n = ia.nome.toUpperCase()
        return prov === 'gemini'
          ? (n.includes('GEMINI') || n.includes('GOOGLE'))
          : (n.includes('CLAUDE') || n.includes('ANTHROPIC'))
      }) || ativas[0]
      return { prov: match.nome.toUpperCase().includes('GEMINI') ? 'gemini' : 'anthropic', key: match.key.trim() }
    }
    // Fallback: variáveis globais legadas
    const prov = ((typeof AI_PROVIDER !== 'undefined' && AI_PROVIDER) ? AI_PROVIDER : null)
      || localStorage.getItem('pca-ai-provider') || 'anthropic'
    const keyMem = prov === 'gemini'
      ? (typeof AI_GEMINI_KEY !== 'undefined' ? AI_GEMINI_KEY : '')
      : (typeof AI_API_KEY    !== 'undefined' ? AI_API_KEY    : '')
    const lsKey = prov === 'gemini' ? 'pca-gemini-key' : 'pca-ai-key'
    const key   = (keyMem && keyMem.trim()) ? keyMem.trim() : (localStorage.getItem(lsKey) || '').trim()
    return { prov, key }
  }

  /* Histórico de conversa (multi-turn) — mantido em memória */
  const _history = []
  let   _busy    = false

  /* ── Ferramentas (tool_use) ────────────────────────────────── */
  const _aiTools = [
    {
      name: 'filtrar_itens',
      description: 'Filtra os itens do PCA por um ou mais critérios e exibe na tabela da tela. Use quando o usuário pedir para ver, listar, buscar ou filtrar itens.',
      input_schema: {
        type: 'object',
        properties: {
          local:         { type: 'string',  description: 'Código da secretaria (ex: SMPG, SEMUS)' },
          classificacao: { type: 'string',  description: 'MATERIAL ou SERVIÇO' },
          prioridade:    { type: 'string',  enum: ['ALTA','MÉDIA','BAIXA'], description: 'Nível de prioridade' },
          dominio:       { type: 'string',  description: 'Domínio de contratação' },
          valor_min:     { type: 'number',  description: 'Valor total mínimo em R$' },
          valor_max:     { type: 'number',  description: 'Valor total máximo em R$' },
          texto:         { type: 'string',  description: 'Texto livre para busca no nome do produto' }
        }
      }
    },
    {
      name: 'resumir_por_campo',
      description: 'Agrupa e totaliza os itens por um campo (secretaria, classificação, domínio, prioridade, mês). Retorna tabela com quantidade e valor.',
      input_schema: {
        type: 'object',
        properties: {
          campo: {
            type: 'string',
            enum: ['LOCAL','CLASSIFICAÇÃO','DOMÍNIO','PRIORIDADE','DATA PARA CONTRATAÇÃO'],
            description: 'Campo pelo qual agrupar'
          },
          limite: { type: 'number', description: 'Máximo de linhas a retornar (padrão: 10)' }
        },
        required: ['campo']
      }
    },
    {
      name: 'buscar_anomalias',
      description: 'Detecta problemas nos dados: itens com saldo maior que valor total, sem produto, sem valor, ou prioridade não definida.',
      input_schema: {
        type: 'object',
        properties: {
          tipo: {
            type: 'string',
            enum: ['saldo_excede','sem_produto','sem_valor','prioridade_indefinida','todos'],
            description: 'Tipo de anomalia a detectar'
          }
        },
        required: ['tipo']
      }
    },
    {
      name: 'navegar',
      description: 'Navega para uma seção específica do sistema.',
      input_schema: {
        type: 'object',
        properties: {
          destino: {
            type: 'string',
            enum: ['indicadores','orcamento','consultaItens','documentos'],
            description: 'Seção de destino'
          }
        },
        required: ['destino']
      }
    },
    {
      name: 'exportar_excel',
      description: 'Exporta os itens atualmente filtrados na tabela para um arquivo Excel.',
      input_schema: { type: 'object', properties: {} }
    },
    {
      name: 'sincronizar',
      description: 'Sincroniza os dados com a planilha Google Sheets.',
      input_schema: { type: 'object', properties: {} }
    }
  ]

  /* ── Executor local das ferramentas ───────────────────────── */
  function _aiExecuteTool(name, input) {
    switch (name) {

      /* ─ filtrar_itens ─────────────────────────────────────── */
      case 'filtrar_itens': {
        let resultado = [...dados]
        if (input.local)         resultado = resultado.filter(r => norm(r[COL.LOCAL]).toUpperCase() === input.local.toUpperCase())
        if (input.classificacao) resultado = resultado.filter(r => norm(r[COL.CLASSIFICACAO]).toUpperCase().includes(input.classificacao.toUpperCase()))
        if (input.prioridade)    resultado = resultado.filter(r => normPrioridade(r[COL.PRIORIDADE]) === input.prioridade)
        if (input.dominio)       resultado = resultado.filter(r => norm(r[COL.DOMINIO]).toUpperCase().includes(input.dominio.toUpperCase()))
        if (input.valor_min)     resultado = resultado.filter(r => getValor(r) >= input.valor_min)
        if (input.valor_max)     resultado = resultado.filter(r => getValor(r) <= input.valor_max)
        if (input.texto)         resultado = resultado.filter(r => norm(r[COL.PRODUTO]).toLowerCase().includes(input.texto.toLowerCase()))

        /* Reflete o filtro na tabela visível.
           dadosFiltrados é `let` global — atribuição direta (não window.xxx)
           para que renderizarPagina() leia o valor correto. */
        dadosFiltrados = resultado   // eslint-disable-line no-undef
        paginaAtual    = 1           // eslint-disable-line no-undef
        if (typeof renderizarPagina === 'function') renderizarPagina()
        if (typeof mudarAba === 'function') mudarAba('dashboard')
        if (typeof scrollToSectionByText === 'function') scrollToSectionByText('Consulta de Itens')

        const soma = resultado.reduce((a, r) => a + getValor(r), 0)
        return {
          total: resultado.length,
          valor_total: formatBRL(soma),
          preview: resultado.slice(0, 5).map(r => ({
            seq:     r[COL.SEQUENCIAL] || '—',
            produto: (norm(r[COL.PRODUTO]) || '').substring(0, 40),
            valor:   formatBRL(getValor(r)),
            local:   norm(r[COL.LOCAL])
          }))
        }
      }

      /* ─ resumir_por_campo ─────────────────────────────────── */
      case 'resumir_por_campo': {
        const grupos = {}
        const fonte  = (typeof dadosFiltrados !== 'undefined' && dadosFiltrados.length) ? dadosFiltrados : dados  // eslint-disable-line no-undef
        fonte.forEach(r => {
          let chave = norm(r[input.campo]) || 'Não definido'
          if (input.campo === 'DATA PARA CONTRATAÇÃO') chave = normData(chave) || 'Não definido'
          if (input.campo === 'PRIORIDADE')            chave = normPrioridade(chave)
          if (!grupos[chave]) grupos[chave] = { qtd: 0, valor: 0 }
          grupos[chave].qtd++
          grupos[chave].valor += getValor(r)
        })
        const limite = input.limite || 10
        const linhas = Object.entries(grupos)
          .sort((a, b) => b[1].valor - a[1].valor)
          .slice(0, limite)
          .map(([k, v]) => ({ grupo: k, itens: v.qtd, valor: formatBRL(v.valor) }))
        const totalGeral = Object.values(grupos).reduce((a, v) => a + v.valor, 0)
        return { campo: input.campo, linhas, total_geral: formatBRL(totalGeral) }
      }

      /* ─ buscar_anomalias ──────────────────────────────────── */
      case 'buscar_anomalias': {
        const resultado = {}

        const verificar = (tipo, fn) => {
          if (input.tipo === tipo || input.tipo === 'todos') {
            resultado[tipo] = dados.filter(fn).slice(0, 10).map(r => ({
              seq:   r[COL.SEQUENCIAL] || '—',
              local: norm(r[COL.LOCAL]),
              item:  (norm(r[COL.PRODUTO]) || '').substring(0, 35)
            }))
          }
        }

        verificar('saldo_excede',       r => (parseFloat(r[COL.SALDO_UTIL]) || 0) > getValor(r) && getValor(r) > 0)
        verificar('sem_produto',         r => !norm(r[COL.PRODUTO]))
        verificar('sem_valor',           r => getValor(r) === 0)
        verificar('prioridade_indefinida',r => !['ALTA','MÉDIA','BAIXA'].includes(normPrioridade(r[COL.PRIORIDADE])))

        return resultado
      }

      /* ─ navegar ───────────────────────────────────────────── */
      case 'navegar': {
        const mapa = {
          indicadores:  () => { mudarAba('dashboard'); scrollToSection('kpiGrid') },
          orcamento:    () => { mudarAba('dashboard'); scrollToSectionByText('Análise Orçamentária') },
          consultaItens:() => { mudarAba('dashboard'); scrollToSectionByText('Consulta de Itens') },
          documentos:   () => mudarAba('documentos'),
        }
        const fn = mapa[input.destino]
        if (fn) { setTimeout(fn, 200); return { ok: true, destino: input.destino } }
        return { ok: false, erro: 'Destino desconhecido' }
      }

      /* ─ exportar_excel ────────────────────────────────────── */
      case 'exportar_excel':
        if (typeof exportarExcel === 'function') exportarExcel()
        return { ok: true }

      /* ─ sincronizar ───────────────────────────────────────── */
      case 'sincronizar':
        if (typeof carregarDoSheets === 'function') carregarDoSheets()
        return { ok: true, mensagem: 'Sincronização iniciada' }

      default:
        return { erro: 'Ferramenta desconhecida: ' + name }
    }
  }

  /* ── Contexto compacto (cabeçalho do system prompt) ────────── */
  function _aiBuildContext() {
    if (!dados || dados.length === 0) return 'Nenhum dado carregado no momento.'

    const locais    = unicos(COL.LOCAL)
    const total     = dados.length
    const soma      = dados.reduce((a, r) => a + getValor(r), 0)
    const altas     = dados.filter(r => normPrioridade(r[COL.PRIORIDADE]) === 'ALTA').length
    const classes   = unicos(COL.CLASSIFICACAO)
    const dominios  = unicos(COL.DOMINIO)

    return `Sistema: PCA - Prefeitura de Rio Verde/GO
Itens carregados: ${total} | Valor total: ${formatBRL(soma)} | Alta prioridade: ${altas}
Secretarias disponíveis: ${locais.join(', ')}
Classificações: ${classes.join(', ')}
Domínios: ${dominios.slice(0, 8).join(', ')}${dominios.length > 8 ? ` (+${dominios.length - 8})` : ''}
Colunas: LOCAL, SEQUENCIAL, CÓDIGO, PRODUTO, UNIDADE DE MEDIDA, CLASSIFICAÇÃO, DOMÍNIO,
QUANTIDADE, VALOR UNITÁRIO, VALOR TOTAL, DATA PARA CONTRATAÇÃO, PRIORIDADE,
ID PROTOCOLO, DFD, SALDO UTILIZADO, QUANTIDADE UTILIZADA, TIPO DE CONTROLE.`
  }

  /* ── Render de resposta: texto + tabelas + chips ───────────── */
  function _aiRenderResposta(texto) {
    /* Preserva quebras de linha como <br> */
    return texto
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/\n/g, '<br>')
      .replace(/\*\*(.*?)\*\*/g, '<strong>$1</strong>')
      .replace(/`(.*?)`/g, '<code style="background:rgba(67,97,238,.1);padding:1px 5px;border-radius:4px;font-size:11px;">$1</code>')
  }

  function _aiRenderTabela(linhas, campos) {
    if (!linhas || linhas.length === 0) return ''
    const cabecalho = campos || Object.keys(linhas[0])
    return `<table class="ai-result-table">
      <thead><tr>${cabecalho.map(h => `<th>${h}</th>`).join('')}</tr></thead>
      <tbody>${linhas.map(r => `<tr>${cabecalho.map(h => `<td>${r[h] ?? '—'}</td>`).join('')}</tr>`).join('')}</tbody>
    </table>`
  }

  /* ── Adicionar mensagem no chat ───────────────────────────── */
  function _aiAddMsg(role, html, showIcon = true) {
    const wrap = document.getElementById('aiMessages')
    if (!wrap) return

    const div = document.createElement('div')
    div.className = `ai-msg ai-msg-${role}`

    if (role === 'assistant' && showIcon) {
      div.innerHTML = `
        <div class="ai-msg-icon">
          <i data-lucide="sparkles" style="width:12px;height:12px;color:#fff;"></i>
        </div>
        <div class="ai-msg-bubble">${html}</div>`
    } else {
      div.innerHTML = `<div class="ai-msg-bubble">${html}</div>`
    }

    wrap.appendChild(div)
    wrap.scrollTop = wrap.scrollHeight
    if (typeof lucide !== 'undefined') lucide.createIcons({ nodes: [div] })
    return div
  }

  /* Indicador de "digitando" */
  let _typingEl = null
  function _aiShowTyping() {
    const wrap = document.getElementById('aiMessages')
    if (!wrap || _typingEl) return
    const div = document.createElement('div')
    div.className = 'ai-msg ai-msg-assistant'
    div.innerHTML = `
      <div class="ai-msg-icon">
        <i data-lucide="sparkles" style="width:12px;height:12px;color:#fff;"></i>
      </div>
      <div class="ai-msg-bubble ai-typing">
        <span></span><span></span><span></span>
      </div>`
    wrap.appendChild(div)
    wrap.scrollTop = wrap.scrollHeight
    if (typeof lucide !== 'undefined') lucide.createIcons({ nodes: [div] })
    _typingEl = div
  }
  function _aiHideTyping() {
    if (_typingEl) { _typingEl.remove(); _typingEl = null }
  }

  /* ── Núcleo: enviar mensagem e processar tool_use ──────────── */
  async function _aiChat(userMsg) {
    if (_busy) return
    _busy = true

    const btn     = document.getElementById('aiCopilotBtn')
    const sendBtn = document.getElementById('aiSendBtn')
    const input   = document.getElementById('aiInput')

    if (btn)     btn.classList.add('ai-loading')
    if (sendBtn) sendBtn.disabled = true
    if (input)   input.disabled  = true

    /* Ocultar sugestões após primeira interação */
    const sugg = document.getElementById('aiSuggestions')
    if (sugg) sugg.style.display = 'none'

    /* Adiciona mensagem do usuário ao histórico e ao chat */
    _history.push({ role: 'user', content: userMsg })
    _aiAddMsg('user', _aiRenderResposta(userMsg), false)
    _aiShowTyping()

    try {
      const { prov, key } = _getProviderConfig()
      if (!key) {
        _aiHideTyping()
        const linkA = 'https://console.anthropic.com'
        const linkG = 'https://aistudio.google.com/app/apikey'
        _aiAddMsg('assistant',
          `<div class="ai-api-notice">
            <strong>Chave de API necessária.</strong><br>
            Acesse <strong>Configurações → IA Copilot</strong> e configure sua chave.<br>
            Anthropic: <a href="${linkA}" target="_blank" rel="noopener">console.anthropic.com</a> (pago) |
            Gemini: <a href="${linkG}" target="_blank" rel="noopener">aistudio.google.com</a> (gratuito)
          </div>`)
        return
      }

      const SYSTEM_PROMPT = `Você é o PCA Copilot, assistente inteligente do sistema de Plano de Contratações Anual (PCA) da Prefeitura de Rio Verde/GO.
Responda SEMPRE em português brasileiro. Seja direto, objetivo e preciso.
Use as ferramentas disponíveis para responder perguntas sobre os dados do PCA.
Ao filtrar ou resumir dados, mostre os resultados na resposta de forma clara.
Quando executar ações no sistema (navegar, filtrar, exportar), confirme o que foi feito.
Nunca invente dados — use apenas as ferramentas para consultar as informações reais.

BASE DE CONHECIMENTO (FAQs cadastradas):
${(function(){
  const r = window._faqBuscarResposta ? window._faqBuscarResposta(userMsg) : null
  if (!r) return '(nenhuma FAQ relevante encontrada)'
  return 'Pergunta relacionada: ' + r.faq.pergunta + '\nResposta: ' + r.faq.resposta + ' [score: ' + r.score.toFixed(2) + ']'
})()}

CONTEXTO ATUAL DO SISTEMA:
${_aiBuildContext()}`

      /* Ferramentas Anthropic → Gemini function_declarations */
      const _geminiTools = [{
        function_declarations: _aiTools.map(t => ({
          name: t.name, description: t.description,
          parameters: t.input_schema || { type: 'object', properties: {} },
        }))
      }]

      /* Histórico Anthropic → Gemini contents */
      function _toGeminiHistory(hist) {
        const out = []
        for (const m of hist) {
          if (m.role === 'user') {
            if (typeof m.content === 'string') {
              out.push({ role: 'user', parts: [{ text: m.content }] })
            } else if (Array.isArray(m.content)) {
              const parts = m.content.filter(b => b.type === 'tool_result')
                .map(b => ({ functionResponse: { name: b.tool_use_id, response: { content: b.content } } }))
              if (parts.length) out.push({ role: 'user', parts })
            }
          } else if (m.role === 'assistant') {
            if (typeof m.content === 'string') {
              out.push({ role: 'model', parts: [{ text: m.content }] })
            } else if (Array.isArray(m.content)) {
              const parts = []
              for (const b of m.content) {
                if (b.type === 'text' && b.text) parts.push({ text: b.text })
                if (b.type === 'tool_use')        parts.push({ functionCall: { name: b.name, args: b.input || {} } })
              }
              if (parts.length) out.push({ role: 'model', parts })
            }
          }
        }
        return out
      }

      /* Helper: exibe texto + tabelas de ferramentas */
      function _exibirBlocos(texto, blocks, toolResults) {
        if (!texto) return
        _aiHideTyping()
        let html = _aiRenderResposta(texto)
        for (const block of blocks) {
          if (block.type !== 'tool_use') continue
          const res = JSON.parse(toolResults.find(t => t.tool_use_id === block.id || t.tool_use_id === block.name)?.content || '{}')
          if (block.name === 'filtrar_itens' && res.preview?.length) {
            html += _aiRenderTabela(res.preview, ['seq','local','produto','valor'])
            html += `<div style="margin-top:8px;">
              <button class="ai-action-chip" onclick="mudarAba('dashboard');scrollToSectionByText('Consulta de Itens')">
                <i data-lucide="external-link" style="width:11px;height:11px;"></i> Ver na tabela
              </button>
              <button class="ai-action-chip" onclick="exportarExcel()">
                <i data-lucide="download" style="width:11px;height:11px;"></i> Exportar Excel
              </button>
            </div>`
          }
          if (block.name === 'resumir_por_campo' && res.linhas?.length) {
            html += _aiRenderTabela(res.linhas, ['grupo','itens','valor'])
          }
        }
        _aiAddMsg('assistant', html)
      }

      /* Loop multi-turn */
      let continuar = true
      while (continuar) {

        if (prov === 'gemini') {
          /* ── Gemini: chamada direta com fallback automático de modelos ── */
          const gBodyBase = {
            system_instruction: { parts: [{ text: SYSTEM_PROMPT }] },
            contents          : _toGeminiHistory(_history),
            tools             : _geminiTools,
            generationConfig  : { maxOutputTokens: 1024 },
          }
          let gData = null
          for (const gMod of GEMINI_MODELS) {
            const gUrl  = `${GEMINI_BASE}${gMod}:generateContent?key=${encodeURIComponent(key)}`
            const gResp = await fetch(gUrl, {
              method: 'POST', headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify(gBodyBase),
            })
            const gJson = await gResp.json().catch(() => ({}))
            if (gResp.ok) { gData = gJson; break }
            const errMsg = gJson.error?.message || ''
            // Tenta o próximo modelo em caso de: quota excedida (429),
            // modelo não encontrado (404/400 "not found") ou indisponível.
            // Só aborta imediatamente para erros de autenticação (401/403).
            const isAuth  = gResp.status === 401 || gResp.status === 403
            const isRetry = !isAuth  // qualquer outro erro → tenta próximo
            if (isAuth) throw new Error(errMsg || 'Gemini HTTP ' + gResp.status)
            // continua para próximo modelo (quota, not found, etc.)
          }
          if (!gData) throw new Error('Quota excedida em todos os modelos Gemini disponíveis. Aguarde o reset diário ou ative o billing no Google Cloud.')
          const gParts  = gData.candidates?.[0]?.content?.parts || []
          const gFinish = gData.candidates?.[0]?.finishReason

          let textoG = ''; const toolResG = []; const assistG = []
          for (const part of gParts) {
            if (part.text)         { textoG += part.text; assistG.push({ type: 'text', text: part.text }) }
            if (part.functionCall) {
              const fc = part.functionCall
              const res = _aiExecuteTool(fc.name, fc.args || {})
              toolResG.push({ type: 'tool_result', tool_use_id: fc.name, content: JSON.stringify(res) })
              assistG.push({ type: 'tool_use', name: fc.name, input: fc.args || {}, id: fc.name })
            }
          }
          _history.push({ role: 'assistant', content: assistG })
          _exibirBlocos(textoG, assistG, toolResG)
          if (toolResG.length > 0 && gFinish !== 'STOP') {
            _history.push({ role: 'user', content: toolResG })
            if (!textoG) _aiShowTyping()
          } else { continuar = false; _aiHideTyping() }

        } else {
          /* ── Anthropic: proxy ou direto ── */
          const aBody = {
            model: ANTHROPIC_MODEL, max_tokens: 1024,
            system: SYSTEM_PROMPT, tools: _aiTools, messages: _history,
          }
          const usarProxy = !!(
            (typeof WEBAPP_URL !== 'undefined' && WEBAPP_URL) &&
            (typeof CONFIG_SHEET_ID !== 'undefined' && CONFIG_SHEET_ID)
          )
          let data
          if (usarProxy) {
            const pb = new URLSearchParams({
              acao: 'aiChat', configId: CONFIG_SHEET_ID, chaveAnthrop: key,
              mensagensJson: JSON.stringify(aBody.messages),
              systemPrompt: aBody.system || '',
              ferramentasJson: JSON.stringify(aBody.tools || []),
              modelo: aBody.model, maxTokens: '1024',
            })
            const pr = await fetch(WEBAPP_URL, {
              method: 'POST', mode: 'cors',
              headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
              body: pb.toString(),
            })
            if (!pr.ok) throw new Error('Proxy HTTP ' + pr.status)
            const pd = await pr.json()
            if (!pd.ok) throw new Error(pd.erro || pd.data?.error?.message || 'Erro no proxy')
            data = pd.data
          } else {
            const ar = await fetch(ANTHROPIC_ENDPOINT, {
              method: 'POST',
              headers: {
                'Content-Type': 'application/json', 'x-api-key': key,
                'anthropic-version': '2023-06-01',
                'anthropic-dangerous-direct-browser-access': 'true',
              },
              body: JSON.stringify(aBody),
            })
            if (!ar.ok) { const e = await ar.json().catch(() => ({})); throw new Error(e?.error?.message || 'HTTP ' + ar.status) }
            data = await ar.json()
          }
          _history.push({ role: 'assistant', content: data.content })
          let textoA = ''; const toolResA = []
          for (const block of data.content) {
            if (block.type === 'text')     textoA += block.text
            if (block.type === 'tool_use') {
              const res = _aiExecuteTool(block.name, block.input || {})
              toolResA.push({ type: 'tool_result', tool_use_id: block.id, content: JSON.stringify(res) })
            }
          }
          _exibirBlocos(textoA, data.content, toolResA)
          if (toolResA.length > 0 && data.stop_reason === 'tool_use') {
            _history.push({ role: 'user', content: toolResA })
            if (!textoA) _aiShowTyping()
          } else { continuar = false; _aiHideTyping() }
        }
      }

    } catch(e) {
      // CORREÇÃO 2: catch que realmente captura erros lançados no while{}
      // O bloco anterior estava dentro do try{} com variáveis 'msg' e 'ehAuth'
      // não declaradas nesse escopo — nunca era alcançado em caso de erro.
      _aiHideTyping()
      const msg    = e.message || 'Erro desconhecido'
      const ehAuth  = e.status === 401 || msg.includes('401') || msg.includes('invalid_api_key') || msg.includes('authentication')
      const ehRede  = msg === 'Failed to fetch' || msg.includes('NetworkError') || msg.includes('network')
      const ehProxy = msg.includes('Proxy') || msg.includes('proxy') || msg.includes('Apps Script')
      const ehQuota = msg.toLowerCase().includes('quota') || msg.toLowerCase().includes('exceeded') || msg.includes('429')
      console.error('[PCA Copilot] erro:', msg)
      _aiAddMsg('assistant',
        `<div class="ai-api-notice">
          <strong>${
            ehAuth  ? 'Chave de API inválida ou sem permissão.' :
            ehQuota ? 'Quota diária esgotada.' :
            ehProxy ? 'Erro no Apps Script (proxy).' :
            ehRede  ? 'Sem conexão com a API.' :
                      'Erro ao conectar.'
          }</strong><br>
          ${
            ehAuth  ? 'Verifique sua chave em <strong>Configurações → IA Copilot</strong>.' :
            ehQuota ? 'Quota diária esgotada. O Gemini gratuito tem limite de 1.500 req/dia. Aguarde o reset (meia-noite PST) ou ative o billing no <a href="https://console.cloud.google.com" target="_blank" style="color:inherit">Google Cloud Console</a>.' :
            ehProxy ? 'Verifique se o Apps Script V18.3 foi reimplantado. Detalhe: ' + _aiRenderResposta(msg) :
            ehRede  ? 'Verifique sua conexão com a internet.' :
                      'Detalhe: ' + _aiRenderResposta(msg)
          }
        </div>`)
    } finally {
      _busy = false
      if (btn)     btn.classList.remove('ai-loading')
      if (sendBtn) sendBtn.disabled = false
      if (input)   { input.disabled = false; input.focus() }
    }
  }

  /* ── API pública ───────────────────────────────────────────── */
  window.aiTogglePanel = function() {
    const panel = document.getElementById('aiCopilotPanel')
    if (!panel) return
    const aberto = panel.classList.contains('ai-open')
    panel.classList.toggle('ai-open', !aberto)
    // Encerra tutorial se painel for fechado com tutorial ativo
    if (aberto && document.body.classList.contains('tutorial-ativo')) {
      if (typeof window.tutorialEncerrar === 'function') window.tutorialEncerrar()
    }

    /* Mensagem de boas-vindas na primeira abertura */
    if (!aberto && typeof AI_ATIVO !== 'undefined' && AI_ATIVO) {
      if (_history.length === 0) {
        const temDados = dados && dados.length > 0
        _aiAddMsg('assistant',
          temDados
            ? `Olá! Sou o <strong>PCA Copilot</strong>. Há <strong>${dados.length} itens</strong> carregados (${formatBRL(dados.reduce((a,r)=>a+getValor(r),0))}).<br>Como posso ajudar?`
            : `Olá! Sou o <strong>PCA Copilot</strong>. Nenhum dado carregado ainda.<br>Sincronize a planilha para começar.`
        )
      }
      setTimeout(() => document.getElementById('aiInput')?.focus(), 300)
    }
  }

  window.aiEnviar = function() {
    const input = document.getElementById('aiInput')
    if (!input) return
    const msg = input.value.trim()
    if (!msg || _busy) return
    input.value = ''
    aiAutoResize(input)
    _aiChat(msg)
  }

  window.aiSendSuggestion = function(texto) {
    if (_busy) return
    _aiChat(texto)
  }

  window.aiHandleKey = function(e) {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault()
      aiEnviar()
    }
  }

  window.aiAutoResize = function(el) {
    el.style.height = 'auto'
    el.style.height = Math.min(el.scrollHeight, 120) + 'px'
  }

  /* Pulsar quando dados estão carregados */
  function _aiBotaoReady() {
    const btn = document.getElementById('aiCopilotBtn')
    if (btn && dados && dados.length > 0) btn.classList.add('ai-ready')
  }

  /* Escuta o evento de dados carregados para ativar o pulso */
  const _origProcessarLinhas = window.processarLinhas
  if (typeof _origProcessarLinhas === 'function') {
    window.processarLinhas = function(linhas) {
      _origProcessarLinhas(linhas)
      _aiBotaoReady()
      const sub = document.getElementById('aiPanelSubtitle')
      if (sub && dados.length) sub.textContent = `${dados.length} itens carregados`
    }
  }

  /* Inicialização: Lucide nos ícones do painel */
  document.addEventListener('DOMContentLoaded', () => {
    const btn = document.getElementById('aiCopilotBtn')
    if (btn && typeof lucide !== 'undefined') lucide.createIcons({ nodes: [btn] })
    _aiBotaoReady()
  })

})()
/* ── fim PCA COPILOT ── */

