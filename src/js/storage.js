/** storage.js — Bootstrap, Sheets API, Apps Script
 *  Dependências: config.js */


      const padrao = {
        id      : _DEFAULTS.pcaAtivoId,
        nome    : "PCA " + _DEFAULTS.pcaAno,
        ano     : _DEFAULTS.pcaAno,
        chave   : "config",
        sheetId : _DEFAULTS.sheetId,
        aba     : _DEFAULTS.pcaAba,
        orc     : _DEFAULTS.pcaOrc,
        driveId : _DRIVE_FOLDER || "",
        apiKey  : GS_API_KEY    || "",
        cor     : "#4361ee",
      }
      _pcaLista = [padrao]
      _pcaSalvar()
      // Marca como ativo no localStorage
      localStorage.setItem(LS_ATIVO, padrao.id)
      }

    // Restaura PCA ativo
    const atvId = localStorage.getItem(LS_ATIVO)
    _pcaAtivo = _pcaLista.find(p => p.id === atvId) || _pcaLista[0]
  }

  function _pcaSalvar() {
    localStorage.setItem(LS_PCAS, JSON.stringify(_pcaLista))
    if (_pcaAtivo) localStorage.setItem(LS_ATIVO, _pcaAtivo.id)
  }

  /* Mescla PCAs vindos da CONFIG com os do localStorage.
     Regra: CONFIG é a fonte de verdade para sheetId/aba/orc.
     PCAs locais que não existem na CONFIG são mantidos (ainda não gravados). */
  /* Sincroniza lista de PCAs da CONFIG com localStorage.
     pcaAtivoId = id do PCA marcado como ativo na planilha (coluna I="sim") */
  window._pcaSincronizarDaConfig = function(listaDaConfig, pcaAtivoId) {
    // Substitui completamente a lista local pela da CONFIG
    // (PCAs locais sem sheetId são descartados — CONFIG é fonte de verdade)
    const novaLista = []

    listaDaConfig.forEach(pcaCfg => {
      // Preserva cor de eventual entrada local com mesmo id/sheetId
      const local = _pcaLista.find(p =>
        p.id      === pcaCfg.id   ||
        p.ano     === pcaCfg.ano  ||
        p.sheetId === pcaCfg.sheetId
      )
      novaLista.push({
        cor         : local?.cor         || "#4361ee",
        // ativoConfig: preserva o valor vindo da CONFIG (fonte de verdade)
        // se ausente na CONFIG, assume "true" por retrocompatibilidade
        ...pcaCfg,
        ativoConfig : pcaCfg.ativoConfig !== undefined
          ? pcaCfg.ativoConfig
          : (local?.ativoConfig !== undefined ? local.ativoConfig : true),
        _fromConfig : true,
      })
    })

    _pcaLista = novaLista

    // Determina PCA ativo para exibição (pode haver vários com inicio=true):
    // 1. pcaAtivoId do bootstrap (mais recente selecionado)
    // 2. Primeiro com INICIO=true
    // 3. localStorage
    // 4. Primeiro da lista
    const atvIdLocal      = localStorage.getItem(LS_ATIVO)
    const ativoPorId      = pcaAtivoId ? _pcaLista.find(p => p.id === pcaAtivoId) : null
    const primeiroInicial = _pcaLista.find(p => p.inicio)
    const ativoPorLocal   = _pcaLista.find(p => p.id === atvIdLocal)
    _pcaAtivo = ativoPorId || primeiroInicial || ativoPorLocal || _pcaLista[0]

    _pcaSalvar()
    _pcaRenderizarLista()
    _pcaAtualizarInfoAtivo()
    _pcaPopularSelects()

    // Global PCA selector atualizado via _pcaPopularSelects()

    // ── CRÍTICO: aplica GS_SHEET_ID / GS_ABAS / GS_ABA_ORC do PCA ativo ──
    if (_pcaAtivo) _pcaAplicarEmMemoria(_pcaAtivo)

    // Atualiza header (dropdown ou texto fixo)
    if (typeof atualizarHeaderPca === "function") atualizarHeaderPca()
  }

  // ── Aplica PCA em memória (GS_SHEET_ID, GS_ABAS, etc.) ───
  function _pcaAplicarEmMemoria(pca) {
    if (!pca) return
    if (pca.sheetId) GS_SHEET_ID = pca.sheetId
    if (pca.aba)     GS_ABAS     = [pca.aba]
    if (pca.orc)     GS_ABA_ORC  = pca.orc
    // Atualiza campos da seção Google Sheets (apenas info — não são mais editados lá)
    const elSheet = document.getElementById("cfgSheetId")
    if (elSheet) elSheet.value = pca.sheetId || ""
    const elAba = document.getElementById("cfgSheetAba")
    if (elAba) elAba.value = pca.aba || "DADOSPCA"
    const elOrc = document.getElementById("cfgSheetOrc")
    if (elOrc) elOrc.value = pca.orc || ""
  }

  // Expõe para uso externo (pcaSalvarModal)
  window._pcaAplicarEmMemoria = _pcaAplicarEmMemoria

  // ── Ativar PCA (troca fonte de dados) ─────────────────────
  function _pcaAtivar(id) {
    const pca = _pcaLista.find(p => p.id === id)
    if (!pca) return
    _pcaAtivo = pca
    localStorage.setItem(LS_ATIVO, id)

    _pcaAplicarEmMemoria(pca)
    _pcaRenderizarLista()
    _pcaAtualizarInfoAtivo()
    _pcaPopularSelects()
    // Global PCA selector atualizado via _pcaPopularSelects()
  }

  // ── Renderizar lista ──────────────────────────────────────
  function _pcaRenderizarLista() {
    const lista = document.getElementById("pcaLista")
    const vazia = document.getElementById("pcaListaVazia")
    if (!lista) return

    lista.innerHTML = ""

    if (_pcaLista.length === 0) {
      if (vazia) vazia.style.display = ""
      return
    }
    if (vazia) vazia.style.display = "none"

    _pcaLista.forEach(pca => {
      const isAtivo = _pcaAtivo && _pcaAtivo.id === pca.id
      const cor = pca.cor || "#4361ee"

      const card = document.createElement("div")
      card.style.cssText = `display:flex;align-items:center;gap:14px;padding:16px 18px;border-radius:14px;border:1.5px solid ${isAtivo ? cor : "var(--border)"};background:${isAtivo ? `rgba(${_hexToRgb(cor)},.06)` : "var(--surface)"};transition:all .2s;`

      card.innerHTML = `
        <div style="width:38px;height:38px;border-radius:10px;background:${cor};display:flex;align-items:center;justify-content:center;flex-shrink:0;font-size:18px;font-weight:800;color:#fff;">
          ${pca.nome.slice(-2)}
        </div>
        <div style="flex:1;min-width:0;">
          <div style="display:flex;align-items:center;gap:8px;margin-bottom:3px;">
            <span style="font-size:14px;font-weight:700;color:var(--text);">${pca.nome}</span>
            ${pca.inicio ? `<span style="font-size:10px;font-weight:700;padding:2px 8px;border-radius:20px;background:#059669;color:#fff;letter-spacing:.5px;">INICIAL</span>` : ""}
            ${isAtivo && !pca.inicio ? `<span style="font-size:10px;font-weight:700;padding:2px 8px;border-radius:20px;background:${cor};color:#fff;letter-spacing:.5px;">ATIVO</span>` : ""}
            ${pca.ativoConfig === false ? `<span style="font-size:10px;font-weight:700;padding:2px 8px;border-radius:20px;background:#6b7280;color:#fff;letter-spacing:.5px;"><i data-lucide="lock" style="width:12px;height:12px;flex-shrink:0;"></i> INATIVO</span>` : ""}
          </div>
          <div style="display:flex;align-items:center;gap:6px;">
            <span style="font-size:11px;color:var(--text-muted);font-family:monospace;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;flex:1;">
              ${pca.sheetId ? pca.sheetId.slice(0,30) + "…" : "Sem planilha configurada"}
            </span>
            <span title="${pca._fromConfig ? 'Sincronizado com PCA_CONFIG' : 'Apenas local — será gravado ao salvar'}"
              style="font-size:10px;padding:1px 7px;border-radius:10px;flex-shrink:0;font-weight:700;
              ${pca._fromConfig
                ? 'background:#dcfce7;color:#166534;border:1px solid #bbf7d0;'
                : 'background:#fef9c3;color:#854d0e;border:1px solid #fde68a;'}">
              ${pca._fromConfig ? '<i data-lucide="check-circle" style="width:14px;height:14px;flex-shrink:0;"></i> CONFIG' : '<i data-lucide="refresh-cw" style="width:13px;height:13px;flex-shrink:0;"></i> Local'}
            </span>
          </div>
          <div style="font-size:11px;color:var(--text-muted);margin-top:2px;">
            ${pca.ano ? `<span style="background:rgba(67,97,238,.1);color:#4361ee;border-radius:4px;padding:1px 6px;font-weight:700;">Ano ${pca.ano}</span>&nbsp;` : ""}
            Aba: <strong>${pca.aba || "DADOSPCA"}</strong>
            &nbsp;|&nbsp; Orc: <strong>${pca.orc || "—"}</strong>
            ${pca.driveId ? `&nbsp;|&nbsp;  <code style="font-size:10px;">${pca.driveId.slice(0,14)}…</code>` : ""}
          </div>
        </div>
        <div style="display:flex;gap:6px;flex-shrink:0;flex-wrap:wrap;">
          <button onclick="pcaToggleAtivoConfig('${pca.id}')"
            title="${pca.ativoConfig !== false ? 'Desativar: PCA não aparecerá nos seletores de edição' : 'Ativar: PCA voltará a aparecer nos seletores'}"
            style="padding:7px 14px;border-radius:8px;font-size:12px;font-weight:700;cursor:pointer;transition:all .15s;white-space:nowrap;
              border:1.5px solid ${pca.ativoConfig !== false ? '#10b981' : '#6b7280'};
              background:${pca.ativoConfig !== false ? 'rgba(16,185,129,.1)' : 'rgba(107,114,128,.1)'};
              color:${pca.ativoConfig !== false ? '#059669' : '#6b7280'};">
            ${pca.ativoConfig !== false ? '<i data-lucide="check-circle" style="width:14px;height:14px;flex-shrink:0;"></i> Ativo' : '<i data-lucide="lock" style="width:12px;height:12px;flex-shrink:0;"></i> Inativo'}
          </button>
          <button onclick="pcaToggleInicial('${pca.id}')"
            title="${pca.inicio ? 'Remover da tela inicial' : 'Adicionar à tela inicial'}"
            style="padding:7px 14px;border-radius:8px;font-size:12px;font-weight:700;cursor:pointer;transition:all .15s;white-space:nowrap;
              border:1.5px solid ${pca.inicio ? '#059669' : 'var(--border)'};
              background:${pca.inicio ? 'rgba(5,150,105,.1)' : 'var(--surface2)'};
              color:${pca.inicio ? '#059669' : 'var(--text-muted)'};">
            ${pca.inicio ? '<i data-lucide="star" style="width:11px;height:11px;flex-shrink:0;"></i> Inicial' : '<i data-lucide="star" style="width:11px;height:11px;flex-shrink:0;"></i> Inicial'}
          </button>
          <button onclick="pcaAbrirModalEditar('${pca.id}')" title="Editar" style="padding:7px 12px;border-radius:8px;border:1.5px solid var(--border);background:var(--surface2);color:var(--text-muted);font-size:14px;cursor:pointer;" onmouseover="this.style.borderColor='#4361ee';this.style.color='#4361ee'" onmouseout="this.style.borderColor='var(--border)';this.style.color='var(--text-muted)'"></button>
          ${_pcaLista.length > 1 ? `<button onclick="pcaExcluir('${pca.id}')" title="Excluir PCA" style="padding:7px 12px;border-radius:8px;border:1.5px solid var(--border);background:var(--surface2);color:var(--text-muted);font-size:14px;cursor:pointer;" onmouseover="this.style.borderColor='#ef4444';this.style.color='#ef4444'" onmouseout="this.style.borderColor='var(--border)';this.style.color='var(--text-muted)'"><i data-lucide="trash-2" style="width:13px;height:13px;flex-shrink:0;"></i></button>` : ""}
        </div>
      `
      lista.appendChild(card)
    })
  }

  function _hexToRgb(hex) {
    const r = parseInt(hex.slice(1,3),16)
    const g = parseInt(hex.slice(3,5),16)
    const b = parseInt(hex.slice(5,7),16)
    return `${r},${g},${b}`
  }

  function _pcaAtualizarInfoAtivo() {
    const box   = document.getElementById("pcaAtivoInfo")
    const lista = document.getElementById("pcaIniciaisLista")
    if (!box) return
    // PCAs inativos (ativoConfig=false) não aparecem como iniciais visíveis
    const iniciais = _pcaLista.filter(p => p.inicio && p.ativoConfig !== false)
    if (iniciais.length === 0) { box.style.display = "none"; return }
    box.style.display = ""
    if (lista) {
      lista.innerHTML = iniciais.map(p => {
        const isAtivo = _pcaAtivo && _pcaAtivo.id === p.id
        const cor = p.cor || "#4361ee"
        return "<span style='display:inline-flex;align-items:center;gap:5px;padding:5px 13px;border-radius:20px;" +
          "font-size:12px;font-weight:700;white-space:nowrap;" +
          "background:" + (isAtivo ? cor : "var(--surface)") + ";" +
          "color:" + (isAtivo ? "#fff" : "var(--text)") + ";" +
          "border:1.5px solid " + (isAtivo ? cor : "var(--border)") + ";'>" +
          "" + p.nome + (isAtivo ? " <span style='font-size:10px;opacity:.75;font-weight:500;'>(ativo)</span>" : "") +
          "</span>"
      }).join("")
    }
    // Atualiza bloco de info CONFIG na seção Google Sheets
    if (typeof _atualizarInfoConfigBlock === "function") _atualizarInfoConfigBlock()
  }

  // ── Popular selects de Editar/Adicionar/Excluir ───────────
  function _pcaPopularSelects() {
    // Apenas PCAs com ativoConfig=true aparecem nos seletores de manipulação
    const pcasAtivos = _pcaLista.filter(p => p.ativoConfig !== false)

    // PCA padrão = maior ano disponível entre os ativos
    const pcaMaisRecente = pcasAtivos.reduce((best, p) => {
      return Number(p.ano) > Number(best?.ano || 0) ? p : best
    }, null)

    // ── Selector global no topo ──────────────────────────────
    const globalSel = document.getElementById("cfgGlobalPcaSelector")
    if (globalSel) {
      const prev = globalSel.value
      const defaultId = (prev && pcasAtivos.find(p => p.id === prev)) ? prev : (pcaMaisRecente?.id || "")
      globalSel.innerHTML = pcasAtivos.map(p =>
        `<option value="${p.id}" ${p.id === defaultId ? "selected" : ""}>${p.nome}</option>`
      ).join("") || '<option value="">Nenhum PCA ativo</option>'
      // Atualiza status ao lado do global selector
      const st = document.getElementById("cfgGlobalPcaStatus")
      const pcaSel = pcasAtivos.find(p => p.id === globalSel.value)
      if (st) st.textContent = pcaSel?.sheetId ? "" + (pcaSel.aba || "DADOSPCA") : ""
    }

    // ── Selects ocultos: sincroniza todos com o valor global ──
    const selectedId = globalSel?.value || pcaMaisRecente?.id || ""
    const optionsHtml = pcasAtivos.map(p =>
      `<option value="${p.id}" ${p.id === selectedId ? "selected" : ""}>${p.nome}</option>`
    ).join("")
    ;["editPcaSelector","addPcaSelector","exclPcaSelector","histPcaSelector","aprovPcaSelector","declPcaSelector"]
      .forEach(id => {
        const s = document.getElementById(id)
        if (s) { s.innerHTML = optionsHtml; s.value = selectedId }
      })
    // aprovPcaSelector usa p.id como value — populado via pcaGetLista() no módulo
    const aprovSel = document.getElementById("aprovPcaSelector")
    if (aprovSel) {
      const prev = aprovSel.value
      aprovSel.innerHTML = pcasAtivos.map(p =>
        `<option value="${p.id}" ${_pcaAtivo && p.id === _pcaAtivo.id ? "selected" : ""}>${p.nome}</option>`
      ).join("")
      if (prev && pcasAtivos.find(p => p.id === prev)) aprovSel.value = prev
    }
    _pcaAtualizarStatusBanners()
  }

  function _pcaAtualizarStatusBanners() {
    // Atualiza apenas o status do seletor global no topo
    const globalSel = document.getElementById("cfgGlobalPcaSelector")
    const globalSt  = document.getElementById("cfgGlobalPcaStatus")
    if (globalSel && globalSt) {
      const pca = _pcaLista.find(p => p.id === globalSel.value)
      if (pca?.ativoConfig === false) {
        globalSt.innerHTML = '<span style="color:#6b7280;">Inativo</span>'
      } else {
        globalSt.innerHTML = pca?.sheetId
          ? `<span style="color:#10b981;font-weight:700;">${pca.aba || "DADOSPCA"}</span>`
          : '<span style="color:#f59e0b;">Sem planilha</span>'
      }
    }
  }

  // ── Troca global de PCA (seletor do topo de Configurações) ──
  // Sincroniza todos os selects ocultos e aciona o reload do módulo ativo
  window.cfgGlobalTrocarPca = function() {
    const globalSel = document.getElementById("cfgGlobalPcaSelector")
    if (!globalSel) return
    const selectedId = globalSel.value
    const pcasAtivos = _pcaLista.filter(p => p.ativoConfig !== false)
    const optionsHtml = pcasAtivos.map(p =>
      `<option value="${p.id}" ${p.id === selectedId ? "selected" : ""}>${p.nome}</option>`
    ).join("")
    // Sincroniza todos os selects ocultos
    ;["editPcaSelector","addPcaSelector","exclPcaSelector","histPcaSelector","aprovPcaSelector","declPcaSelector"]
      .forEach(id => {
        const s = document.getElementById(id)
        if (s) { s.innerHTML = optionsHtml; s.value = selectedId }
      })
    // Invalida contextos em cache para forçar recarregamento ao abrir cada aba
    if (window._moduloCtx) {
      window._moduloCtx.editar    = { pca: null, dados: null }
      window._moduloCtx.adicionar = { pca: null, dados: null }
      window._moduloCtx.excluir   = { pca: null, dados: null }
      window._moduloCtx.declaracao = { pca: null, dados: null }
    }
    _pcaAtualizarStatusBanners()

    // Função auxiliar: recarrega um módulo se sua seção estiver visível
    function _recarregarSeAberto(secId, selectorId, statusId, ctxKey, onAberto) {
      const sec = document.getElementById("cfgSec-" + secId)
      if (!sec || sec.style.display === "none") return
      const sel = document.getElementById(selectorId)
      const pca = (typeof pcaGetLista === "function" ? pcaGetLista().filter(p => p.ativoConfig !== false) : [])
        .find(p => p.id === (sel?.value || ""))
      if (!pca) return
      const st = document.getElementById(statusId)
      if (st) st.textContent = "Carregando..."
      carregarDadosDoPca(pca).then(dadosPca => {
        window._moduloCtx[ctxKey] = { pca, dados: dadosPca }
        if (st) st.textContent = (pca.aba || "DADOSPCA") + " — " + dadosPca.length + " itens"
        if (typeof onAberto === "function") onAberto()
      }).catch(e => {
        if (st) st.textContent = "Erro: " + e.message
        mostrarToast("Erro ao recarregar: " + e.message, "erro")
      })
    }

    // Se Editar Itens estiver aberto, recarrega com o novo PCA
    _recarregarSeAberto("editar-itens", "editPcaSelector", "editPcaStatus", "editar", () => {
      if (typeof window._editOnOpen === "function") window._editOnOpen()
    })
    // Se Excluir Itens estiver aberto, recarrega com o novo PCA
    _recarregarSeAberto("excluir-itens", "exclPcaSelector", "exclPcaStatus", "excluir", () => {
      if (typeof window._exclOnOpen === "function") window._exclOnOpen()
    })
    // Se a aba histórico estiver aberta, recarrega imediatamente
    const secHist = document.getElementById("cfgSec-historico")
    if (secHist && secHist.style.display !== "none") {
      if (typeof window.histCarregar === "function") window.histCarregar()
    }
    // Se aprovação estiver aberta, recarrega
    const secAprov = document.getElementById("cfgSec-aprovacao")
    if (secAprov && secAprov.style.display !== "none") {
      if (typeof window.aprovCarregar === "function") window.aprovCarregar()
    }
  }

    // ══════════════════════════════════════════════════════════
  //  FILTRO GLOBAL DE REPARTIÇÃO
  //  Popula o <select> do topo com os dados da aba REPARTICOES.
  //  Quando uma repartição é selecionada (≠ "Geral"), os campos
  //  LOCAL / SECRETARIA das abas Editar, Adicionar e Excluir
  //  ficam travados com o código da repartição.
  // ══════════════════════════════════════════════════════════

  // Estado: null = Geral; { codigo, nome } = repartição selecionada
  window._reptFiltroAtivo = null

  // Popula o selector com a lista atual (chamado após reptCarregar)
  window.cfgPopularReptSelector = function() {
    const sel = document.getElementById("cfgGlobalReptSelector")
    if (!sel) return
    const lista = (typeof window.reptGetLista === "function") ? window.reptGetLista() : []
    // Preserva seleção atual se ainda existir na lista
    const prev = sel.value
    sel.innerHTML = '<option value="">Geral</option>'
    lista.forEach(r => {
      if (!r.codigo && !r.nome) return
      const label = r.codigo ? `${r.codigo} — ${r.nome}` : r.nome
      const op = document.createElement("option")
      op.value       = r.codigo   // chave = código
      op.textContent = label
      sel.appendChild(op)
    })
    // Restaura seleção prévia se ainda válida
    if (prev && [...sel.options].some(o => o.value === prev)) {
      sel.value = prev
    } else {
      sel.value = ""
    }
    // Sincroniza estado
    const codigo = sel.value
    window._reptFiltroAtivo = codigo
      ? (lista.find(r => r.codigo === codigo) || null)
      : null
  }

  // Chamado pelo onchange do selector
  window.cfgGlobalTrocarReparticao = function() {
    const sel    = document.getElementById("cfgGlobalReptSelector")
    const codigo = sel?.value || ""
    const lista  = (typeof window.reptGetLista === "function") ? window.reptGetLista() : []
    window._reptFiltroAtivo = codigo
      ? (lista.find(r => r.codigo === codigo) || null)
      : null

    // Aplica o lock/unlock nos módulos que já têm dados em memória
    _reptAplicarLockEditar()
    _reptAplicarLockAdicionar()
    _reptAplicarLockExcluir()

    // Se Editar ou Excluir estiverem abertos mas ainda sem dados (ctx invalidado),
    // dispara o carregamento para que o filtro de repartição seja aplicado corretamente
    const _dispararSeAberto = (secId, selectorId, statusId, ctxKey, onAberto) => {
      const sec = document.getElementById("cfgSec-" + secId)
      if (!sec || sec.style.display === "none") return
      const ctx = window._moduloCtx?.[ctxKey]
      if (ctx?.dados) return   // já tem dados — lock já foi aplicado acima
      const selPca = document.getElementById(selectorId)
      const pca = (typeof pcaGetLista === "function" ? pcaGetLista().filter(p => p.ativoConfig !== false) : [])
        .find(p => p.id === (selPca?.value || ""))
      if (!pca) return
      const st = document.getElementById(statusId)
      if (st) st.textContent = "Carregando..."
      carregarDadosDoPca(pca).then(dadosPca => {
        window._moduloCtx[ctxKey] = { pca, dados: dadosPca }
        if (st) st.textContent = (pca.aba || "DADOSPCA") + " — " + dadosPca.length + " itens"
        if (typeof onAberto === "function") onAberto()
      }).catch(e => {
        if (st) st.textContent = "Erro: " + e.message
      })
    }

    _dispararSeAberto("editar-itens",  "editPcaSelector", "editPcaStatus", "editar", () => {
      if (typeof window._editOnOpen === "function") window._editOnOpen()
    })
    _dispararSeAberto("excluir-itens", "exclPcaSelector", "exclPcaStatus", "excluir", () => {
      if (typeof window._exclOnOpen === "function") window._exclOnOpen()
    })

    // Re-renderiza histórico sem recarregar (filtra nos dados em memória)
    if (typeof window._histAplicarFiltroReparticao === "function") window._histAplicarFiltroReparticao()
  }

  // ── Helpers internos de lock ────────────────────────────────

  // Gera o badge indicando que o campo está travado
  function _reptLockBadge(codigo, nome) {
    return `<span class="rept-lock-badge"><i data-lucide="lock" style="width:11px;height:11px;"></i>${codigo}${nome ? ' — ' + nome : ''}</span>`
  }

  // Lock no campo editFiltroLocal (filtro de busca do módulo Editar)
  function _reptAplicarLockEditar() {
    // _editPopularFiltros já gerencia lock visual e filtragem por repartição.
    // Este helper apenas re-aciona o fluxo completo quando o filtro global muda.
    if (typeof window._editPopularFiltrosExterno === "function") window._editPopularFiltrosExterno()
    if (typeof window.editFiltrar === "function") window.editFiltrar()
    const _editCont = document.getElementById("editFiltroLocal")?.closest(".filtro-campo-busca") || document.body
    if (window.lucide) lucide.createIcons({ nodes: [_editCont] })
  }

  // Lock no addF-local (select de Adicionar Item) e lote-local
  function _reptAplicarLockAdicionar() {
    const sel     = document.getElementById("addF-local")
    const selLote = document.getElementById("lote-local")
    const wrap    = document.getElementById("addF-local-lock-wrap")
    const filtro  = window._reptFiltroAtivo
    if (!sel) return
    if (filtro) {
      // Substitui opções por apenas o código — o campo exibe somente o código
      sel.innerHTML = `<option value="${filtro.codigo}">${filtro.codigo}</option>`
      sel.value    = filtro.codigo
      sel.disabled = true
      sel.classList.add("rept-locked")
      // Badge lateral: só o código, sem nome
      if (wrap) {
        wrap.innerHTML = `<span class="rept-lock-badge"><i data-lucide="lock" style="width:11px;height:11px;"></i>${filtro.codigo}</span>`
        wrap.style.display = "inline-flex"
        if (window.lucide) lucide.createIcons({ nodes: [wrap] })
      }
      // lote-local: mesma lógica
      if (selLote) {
        selLote.innerHTML = `<option value="${filtro.codigo}">${filtro.codigo}</option>`
        selLote.value = filtro.codigo
        selLote.classList.add("rept-locked")
      }
    } else {
      // Restaura select para modo normal (re-popular será feito por _addPopularDropdowns)
      sel.disabled = false
      sel.classList.remove("rept-locked")
      if (wrap) wrap.style.display = "none"
      if (selLote) selLote.classList.remove("rept-locked")
    }
  }

  // Lock no exclFiltroLocal (filtro de busca do módulo Excluir)
  function _reptAplicarLockExcluir() {
    // _exclPopularFiltros já gerencia lock visual e filtragem por repartição.
    // Este helper apenas re-aciona o fluxo completo quando o filtro global muda.
    if (typeof window._exclPopularFiltrosExterno === "function") window._exclPopularFiltrosExterno()
    if (typeof window.exclFiltrar === "function") window.exclFiltrar()
    const _exclCont = document.getElementById("exclFiltroLocal")?.closest(".filtro-campo-busca") || document.body
    if (window.lucide) lucide.createIcons({ nodes: [_exclCont] })
  }

  // Expõe helpers de lock para os módulos chamarem após popular
  window._reptAplicarLockEditar    = _reptAplicarLockEditar
  window._reptAplicarLockAdicionar = _reptAplicarLockAdicionar
  window._reptAplicarLockExcluir   = _reptAplicarLockExcluir

    // ── Troca de PCA nos módulos (sem recarregar dashboard) ───
  function _pcaTrocarParaModulo(selectorId, statusId) {
    const sel = document.getElementById(selectorId)
    if (!sel) return null
    const pca = _pcaLista.find(p => p.id === sel.value)
    if (!pca) return null
    const st = document.getElementById(statusId)
    if (st) st.textContent = pca.sheetId ? "" + (pca.aba || "DADOSPCA") : "Sem planilha"
    return pca
  }

  // ── Modal ─────────────────────────────────────────────────
  function _abrirModal(pca) {
    const modal = document.getElementById("pcaModal")
    if (!modal) return
    document.getElementById("pcaModalTitulo").textContent = pca ? "Editar PCA" : "Novo PCA"
    document.getElementById("pcaModalId").value      = pca ? pca.id    : ""
    document.getElementById("pcaModalNome").value    = pca ? pca.nome  : ""
    const anoEl = document.getElementById("pcaModalAno")
    if (anoEl) anoEl.value = pca ? (pca.ano || String(pca.nome || "").replace(/\D/g,"") || "") : ""
    // chave é sempre "config" — hidden, não precisa preencher
    document.getElementById("pcaModalSheetId").value = pca ? pca.sheetId : ""
    document.getElementById("pcaModalAba").value     = pca ? (pca.aba    || "DADOSPCA")        : "DADOSPCA"
    document.getElementById("pcaModalOrc").value     = pca ? (pca.orc    || "DADOSORÇAMENTO")  : "DADOSORÇAMENTO"
    const driveEl = document.getElementById("pcaModalDriveId")
    if (driveEl) driveEl.value = pca ? (pca.driveId || "") : ""

    // Checkbox "Definir como ativo"
    const chkAtivo = document.getElementById("pcaModalSetAtivo")
    if (chkAtivo) chkAtivo.checked = pca
      ? !!pca.inicio
      : (_pcaLista.length === 0)

    _pcaCorSelecionada = pca ? (pca.cor || "#4361ee") : "#4361ee"
    document.getElementById("pcaModalCor").value = _pcaCorSelecionada

    document.querySelectorAll("#pcaModalCores button").forEach(btn => {
      btn.style.border = btn.dataset.cor === _pcaCorSelecionada
        ? "3px solid var(--text)"
        : "2px solid transparent"
    })

    const st = document.getElementById("pcaModalStatus")
    if (st) { st.style.display = "none"; st.textContent = "" }

    modal.style.display = "flex"
  }

  // ── API pública (window.*) ────────────────────────────────
  window.pcaAbrirModalCriar  = () => _abrirModal(null)
  window.pcaAbrirModalEditar = (id) => _abrirModal(_pcaLista.find(p => p.id === id))
  window.pcaFecharModal      = () => { document.getElementById("pcaModal").style.display = "none" }

  window.pcaEscolherCor = function(btn, cor) {
    _pcaCorSelecionada = cor
    document.getElementById("pcaModalCor").value = cor
    document.querySelectorAll("#pcaModalCores button").forEach(b => {
      b.style.border = b.dataset.cor === cor ? "3px solid var(--text)" : "2px solid transparent"
    })
  }

  window.pcaSalvarModal = async function() {
    const id      = document.getElementById("pcaModalId").value
    const nome    = document.getElementById("pcaModalNome").value.trim()
    const anoVal  = document.getElementById("pcaModalAno")?.value.trim()
    const ano     = anoVal || nome.replace(/\D/g,"") || String(new Date().getFullYear())
    const sheetId = document.getElementById("pcaModalSheetId").value.trim()
    const aba     = document.getElementById("pcaModalAba").value.trim()     || "DADOSPCA"
    const orc     = document.getElementById("pcaModalOrc").value.trim()     || "DADOSORÇAMENTO"
    const driveId = document.getElementById("pcaModalDriveId")?.value.trim() || ""
    const cor     = document.getElementById("pcaModalCor").value || "#4361ee"

    const st  = document.getElementById("pcaModalStatus")
    const btn = document.getElementById("pcaModalBtnSalvar")

    function _stMsg(msg, tipo) {
      if (!st) return
      const bgMap  = { ok:"#dcfce7", warn:"#fef9c3", error:"#fee2e2", info:"#eff6ff" }
      const corMap = { ok:"#166534", warn:"#854d0e", error:"#991b1b", info:"#1e40af" }
      st.style.display      = "block"
      st.style.background   = bgMap[tipo]  || bgMap.info
      st.style.color        = corMap[tipo] || corMap.info
      st.style.padding      = "9px 13px"
      st.style.borderRadius = "8px"
      st.style.fontSize     = "12px"
      st.style.whiteSpace   = "pre-line"
      st.textContent = msg
    }

    if (!nome)    { _stMsg("Informe o nome do PCA.", "warn");         return }
    if (!ano)     { _stMsg("Informe o ano do PCA (ex: 2026).", "warn"); return }
    if (!sheetId) { _stMsg(" Informe o ID da planilha.", "warn");        return }

    // ── 1. Atualiza lista local imediatamente ────────────────
    let pcaObj
    if (id) {
      const idx = _pcaLista.findIndex(p => p.id === id)
      if (idx !== -1) {
        _pcaLista[idx] = { ..._pcaLista[idx], nome, ano, sheetId, aba, orc, driveId, cor,
                           id: "pca-config-" + ano }
        pcaObj = _pcaLista[idx]
        if (_pcaAtivo && _pcaAtivo.id === id) _pcaAtivo = pcaObj
      }
    } else {
      pcaObj = { id: "pca-config-" + ano, nome, ano, sheetId, aba, orc, driveId, cor, _fromConfig: false }
      // Evita duplicata por ano
      const dupIdx = _pcaLista.findIndex(p => p.ano === ano)
      if (dupIdx !== -1) _pcaLista[dupIdx] = pcaObj
      else _pcaLista.push(pcaObj)
    }

    _pcaSalvar()
    _pcaRenderizarLista()
    _pcaAtualizarInfoAtivo()
    _pcaPopularSelects()

    // Lê checkbox "Exibir na tela inicial"
    const seraInicio = !!(document.getElementById("pcaModalSetAtivo")?.checked)
      || (_pcaLista.length === 1) // único PCA → sempre inicial

    // Propaga flag inicio ao objeto sem tocar nos outros
    const jaTinha = pcaObj.inicio
    pcaObj.inicio = seraInicio

    // Se mudou o estado de inicio, atualiza header e seletor
    if (seraInicio !== jaTinha && typeof atualizarHeaderPca === "function") {
      atualizarHeaderPca()
    }

    // Aplica globais se este é o ativo
    _pcaAplicarEmMemoria(pcaObj)

    // ── 2. Grava na PCA_CONFIG ───────────────────────────────
    if (!CONFIG_SHEET_ID || !WEBAPP_URL) {
      _stMsg("PCA salvo localmente.\nAviso: Configure ID da PCA_CONFIG e URL do Web App para sincronizar.", "warn")
      mostrarToast("PCA salvo localmente.")
      setTimeout(() => window.pcaFecharModal(), 2500)
      return
    }

    if (btn) { btn.disabled = true; btn.textContent = "Gravando..." }
    _stMsg("Gravando na PCA_CONFIG...", "info")

    try {
      const res = await _gravarPcaNaConfig(pcaObj)
      if (res.confirmado) {
        if (res.pcas && res.pcas.length > 0) {
          window._pcaSincronizarDaConfig(res.pcas, _pcaAtivo?.id)
        }
        _stMsg("PCA gravado na planilha PCA_CONFIG!", "ok")
        mostrarToast("PCA salvo na PCA_CONFIG!")
      } else {
        _stMsg("Enviado ao Apps Script.\nAviso: Não foi possível confirmar via releitura.\nVerifique a PCA_CONFIG manualmente.", "warn")
        mostrarToast("Enviado — verifique a planilha.")
      }
    } catch(e) {
      console.error("[PCA] Falha ao gravar PCA na CONFIG:", e)
      _stMsg("Erro: " + e.message + "\n\nPCA salvo localmente.", "error")
      mostrarToast("Falha ao gravar na planilha.", "error")
    } finally {
      if (btn) { btn.disabled = false; btn.textContent = "Salvar PCA" }
    }

    setTimeout(() => window.pcaFecharModal(), 2600)
  }


  // ── Toggle INICIO por PCA (multi-seleção) ───────────────────
  window.pcaToggleInicial = async function(id) {
    const pca = _pcaLista.find(p => p.id === id)
    if (!pca) return

    // Impede remover o único inicial
    const nIniciais = _pcaLista.filter(p => p.inicio).length
    if (pca.inicio && nIniciais <= 1) {
      mostrarToast("Pelo menos um PCA precisa estar na tela inicial.", "warn"); return
    }

    const novoInicio = !pca.inicio
    pca.inicio = novoInicio
    _pcaSalvar()
    _pcaRenderizarLista()
    window._docsJaCarregou = false

    // Atualiza dropdown/texto do header
    if (typeof atualizarHeaderPca === "function") atualizarHeaderPca()

    const label = pca.nome || id
    mostrarToast(novoInicio
      ? "" + label + " adicionado à tela inicial!"
      : "" + label + " removido da tela inicial.", novoInicio ? "success" : "warn")

    // Persiste na PCA_CONFIG
    if (WEBAPP_URL && CONFIG_SHEET_ID) {
      try {
        await _gravarPcaNaConfig(pca)
      } catch(e) {
        console.warn("[PCA] Falha ao gravar INICIO:", e.message)
        mostrarToast("Salvo localmente. Erro na planilha: " + e.message, "warn")
      }
    }
  }

  // ── Toggle ativoConfig (habilita/desabilita para manipulação) ──
  window.pcaToggleAtivoConfig = async function(id) {
    const pca = _pcaLista.find(p => p.id === id)
    if (!pca) return

    const novoAtivo = pca.ativoConfig === false ? true : false

    // Impede desativar o único PCA ativo
    if (!novoAtivo) {
      const nAtivos = _pcaLista.filter(p => p.ativoConfig !== false).length
      if (nAtivos <= 1) {
        mostrarToast("É necessário manter ao menos 1 PCA ativo.", "warn"); return
      }
    }

    pca.ativoConfig = novoAtivo
    _pcaSalvar()
    _pcaRenderizarLista()
    _pcaPopularSelects()

    // Se o PCA ativo foi desativado, troca para o próximo ativo
    if (!novoAtivo && _pcaAtivo && _pcaAtivo.id === id) {
      const proximoAtivo = _pcaLista.find(p => p.ativoConfig !== false && p.id !== id)
      if (proximoAtivo) {
        _pcaAtivar(proximoAtivo.id)
        if (typeof atualizarHeaderPca === "function") atualizarHeaderPca()
      }
    }

    const label = pca.nome || id
    mostrarToast(
      novoAtivo ? "" + label + " ativado para manipulação." : "" + label + " desativado.",
      novoAtivo ? "success" : "warn"
    )

    // Persiste na PCA_CONFIG via Apps Script (ação setarAtivoConfig)
    if (WEBAPP_URL && CONFIG_SHEET_ID) {
      const chave = pca.ano || String(pca.id || "").replace(/[^0-9]/g, "")
      if (chave) {
        try {
          await _enviarParaWebApp({
            acao      : "setarAtivoConfig",
            configId  : CONFIG_SHEET_ID,
            chave,
            ativo     : novoAtivo ? "Sim" : "Não",
          })
        } catch(e) {
          console.warn("[PCA] Falha ao persistir ativoConfig:", e.message)
          mostrarToast("Salvo localmente. Erro na planilha: " + e.message, "warn")
        }
      }
    }
  }

  // ── Ativa PCA para visualização (carrega dados) ───────────
  window.pcaAtivar = async function(id) {
    const pca = _pcaLista.find(p => p.id === id)
    if (!pca) return
    _pcaAtivar(id)
    _pcaSalvar()
    window._docsJaCarregou = false
    if (typeof atualizarHeaderPca === "function") atualizarHeaderPca()
    mostrarToast("Visualizando " + (pca.nome || id) + "…")
    setTimeout(carregarDoSheets, 300)
  }

  window.pcaExcluir = function(id) {
    if (_pcaLista.length <= 1) { mostrarToast("É necessário manter ao menos 1 PCA.", "warn"); return }
    if (!confirm("Excluir este PCA? Os dados da planilha não serão apagados.")) return
    _pcaLista = _pcaLista.filter(p => p.id !== id)
    // Garante ao menos 1 inicial
    if (!_pcaLista.find(p => p.inicio)) _pcaLista[0].inicio = true
    if (_pcaAtivo && _pcaAtivo.id === id) {
      _pcaAtivar((_pcaLista.find(p => p.inicio) || _pcaLista[0]).id)
    }
    _pcaSalvar()
    _pcaRenderizarLista()
    _pcaPopularSelects()
    if (typeof atualizarHeaderPca === "function") atualizarHeaderPca()
    mostrarToast("PCA removido.")
  }

  // Funções de troca de PCA nos módulos de edição
  // ── Contexto isolado por módulo (não afeta GS_SHEET_ID global) ──────
  // Cada módulo mantém sua própria cópia de dados e referência ao PCA
  window._moduloCtx = {
    editar  : { pca: null, dados: null },
    adicionar: { pca: null, dados: null },
    excluir : { pca: null, dados: null },
  }

  // Carrega dados para um módulo sem alterar nada global
  async function _carregarParaModulo(nomeModulo, selectorId, statusId, onCarregado) {
    const pca = _pcaTrocarParaModulo(selectorId, statusId)
    if (!pca) return
    const st = document.getElementById(statusId)
    if (st) st.textContent = "Carregando..."
    mostrarToast("Carregando dados do " + pca.nome + "...", "warn")
    try {
      const dadosPca = await carregarDadosDoPca(pca)
      window._moduloCtx[nomeModulo].pca   = pca
      window._moduloCtx[nomeModulo].dados = dadosPca
      if (st) st.textContent = "" + (pca.aba || "DADOSPCA") + " — " + dadosPca.length + " itens"
      mostrarToast("" + dadosPca.length + " itens do " + pca.nome)
      if (typeof onCarregado === "function") onCarregado(dadosPca)
    } catch(e) {
      if (st) st.textContent = "" + e.message
      mostrarToast("Erro ao carregar " + pca.nome + ": " + e.message, "erro")
    }
  }

  window.editTrocarPca = function() {
    _carregarParaModulo("editar", "editPcaSelector", "editPcaStatus", dadosPca => {
      if (typeof window._editOnOpen === "function") window._editOnOpen()
    })
  }

  window.addTrocarPca = function() {
    _carregarParaModulo("adicionar", "addPcaSelector", "addPcaStatus", dadosPca => {
      if (typeof window._addOnOpen === "function") window._addOnOpen()
    })
  }

  window.exclTrocarPca = function() {
    _carregarParaModulo("excluir", "exclPcaSelector", "exclPcaStatus", dadosPca => {
      if (typeof window._exclOnOpen === "function") window._exclOnOpen()
    })
  }

  // ── Retorna objeto do PCA ativo (para uso externo) ────────
  window.pcaGetAtivo  = () => _pcaAtivo
  window.pcaGetLista  = () => _pcaLista

  // ── Retorna lista de PCAs marcados como iniciais ──────────
  window.pcaListarIniciais = () => _pcaLista.filter(p => p.inicio)

  // ── Troca PCA visível no header (dashboard) ───────────────
  window.trocarPcaDashboard = function(id) {
    const pca = _pcaLista.find(p => p.id === id)
    if (!pca) return
    _pcaAtivar(id)
    carregarDoSheets()
  }

  // ── Popula selects publicamente ───────────────────────────
  window.pcaPopularSelects = _pcaPopularSelects

  // ── Sincronização manual com PCA_CONFIG ──────────────────
  window.pcaSincronizarDaConfigManual = async function() {
    if (!CONFIG_SHEET_ID) {
      mostrarToast("ID da PCA_CONFIG não configurado.", "warn"); return
    }
    mostrarToast("Lendo PCA_CONFIG…", "warn")
    try {
      const { pcas, pcaAtivoId, configGlobal } = await _lerConfigCompleta(CONFIG_SHEET_ID)
      if (pcas.length === 0) {
        mostrarToast("Nenhum PCA encontrado na CONFIG.", "warn"); return
      }
      // Aplica configs universais (apiKey, pastaConfig)
      if (configGlobal) {
        if (configGlobal.apiKey)   GS_API_KEY      = configGlobal.apiKey
        if (configGlobal.configId) CONFIG_SHEET_ID = configGlobal.configId
      }
      window._pcaSincronizarDaConfig(pcas, pcaAtivoId)
      mostrarToast("" + pcas.length + " PCA(s) sincronizados da CONFIG!")
    } catch(e) {
      mostrarToast("Erro ao ler PCA_CONFIG: " + e.message, "error")
    }
  }


  // ── Expõe renderizar para uso externo ─────────────────────
  window.pcaRenderizarLista = _pcaRenderizarLista

  // ── Inicialização (chamada pelo DOMContentLoaded) ─────────
  window._pcaModuloInit = function() {
    _pcaCarregar()
    _pcaRenderizarLista()
    _pcaAtualizarInfoAtivo()
    _pcaPopularSelects()
  }

})()

/* ── Header PCA Selector ─────────────────────────────────────
   Atualiza o dropdown/texto do header com a lista de PCAs iniciais.
   Chamado após bootstrap e após qualquer mudança de INICIO.
   ─────────────────────────────────────────────────────────── */
function atualizarHeaderPca() {
  const iniciais   = typeof pcaListarIniciais === "function" ? pcaListarIniciais() : []
  const selectorEl = document.getElementById("headerPcaSelector")
  const nomeFixoEl = document.getElementById("headerPcaNomeFixo")
  const selectEl   = document.getElementById("headerPcaSelect")
  if (!selectorEl || !nomeFixoEl || !selectEl) return

  const ativo = typeof pcaGetAtivo === "function" ? pcaGetAtivo() : null

  // Helper: nome legível do PCA
  const _nomePca = p => p ? (p.nome || ("PCA " + (p.ano || p.id))) : ""

  if (iniciais.length > 1) {
    // Múltiplos iniciais → mostra dropdown
    selectorEl.style.display = "flex"
    nomeFixoEl.style.display = "none"
    selectEl.innerHTML = iniciais
      .map(p => {
        const sel = ativo && ativo.id === p.id ? " selected" : ""
        return `<option value="${p.id}"${sel}>${_nomePca(p)}</option>`
      })
      .join("")
  } else {
    // 1 ou nenhum → mostra texto fixo
    selectorEl.style.display = "none"
    nomeFixoEl.style.display = ""
    // Só atualiza se tiver nome real — evita piscar com string vazia
    const nome = _nomePca(ativo)
    if (nome) nomeFixoEl.textContent = nome
  }

  // ── Sincroniza logo e texto do menu lateral com o header ──────
  const _menuLogoEl  = document.getElementById("menuLogoImg")
  const _menuBrandEl = document.getElementById("menuBrandText")
  const _headerLogoEl = document.getElementById("headerLogoImg")
  if (_menuLogoEl && _headerLogoEl?.src) _menuLogoEl.src = _headerLogoEl.src
  if (_menuBrandEl) {
    const _ativoRef = typeof pcaGetAtivo === "function" ? pcaGetAtivo() : null
    _menuBrandEl.textContent = _ativoRef?.nome || "PCA"
  }
}

/* Chamada pelo onchange do select */
function trocarPcaHeader(id) {
  if (typeof trocarPcaDashboard === "function") trocarPcaDashboard(id)
  // Atualiza select imediatamente
  const sel = document.getElementById("headerPcaSelect")
  if (sel) sel.value = id
}

document.addEventListener("DOMContentLoaded", async () => {
  // Inicializa ícones Lucide (escopo global — inicialização única)
  if (typeof lucide !== "undefined") lucide.createIcons();

  // ── Banner de carregamento inicial ──────────────────────────
  _progressConfigurar("boot-mode", "Iniciando o Sistema PCA...")
  _pdfProgressAbrir()
  _pdfProgressSet(5, "Preparando ambiente...")

  // ── Limpa cache ao iniciar (sempre puxa dados frescos) ──────
  const _CACHE_PROTEGIDAS = ["pca-theme", "pca-aparencia", "pca-menus", "pca-session"]
  const _cacheBackup = {}
  for (const k of _CACHE_PROTEGIDAS) {
    const v = localStorage.getItem(k); if (v !== null) _cacheBackup[k] = v
  }
  for (const k of Object.keys(localStorage)) {
    if (!_CACHE_PROTEGIDAS.includes(k)) localStorage.removeItem(k)
  }
  for (const [k, v] of Object.entries(_cacheBackup)) localStorage.setItem(k, v)

  _pdfProgressSet(15, "Aplicando configurações visuais...")
  _aparCarregarLocal()
  _pcaModuloInit()

  _pdfProgressSet(30, "Lendo configuração central (PCA_CONFIG)...")
  await bootstrapSistema()

  _pdfProgressSet(55, "Carregando repartições e menus...")
  // Carrega repartições e menus em paralelo — não-bloqueante:
  // erros são silenciosos (módulos têm fallback próprio de status)
  await Promise.allSettled([
    (async () => {
      try {
        if (typeof window.reptCarregar === "function") await window.reptCarregar()
      } catch(_) {}
    })(),
    (async () => {
      try {
        if (typeof window.menCarregar === "function") await window.menCarregar()
      } catch(_) {}
    })(),
  ])

  _pdfProgressSet(60, "Preenchendo campos do sistema...")
  _preencherCamposCfg()
  atualizarHeaderPca()

  _pdfProgressSet(75, "Carregando aparência personalizada...")
  await _carregarAparenciaDoDrive()

  _pdfProgressSet(88, "Carregando dados do PCA...")

  // Chama a impl diretamente para não abrir um segundo overlay por cima
  try {
    await _carregarDoSheetsImpl()
    _pdfProgressSet(100, "Pronto!")
  } finally {
    setTimeout(() => {
      _pdfProgressFechar()
      // pdfProgressFechar já remove os modos e reseta título/ícone
      // Carrega contagem de pendentes para o badge da aba Aprovação
      if (typeof window.aprovCarregarContagem === "function") window.aprovCarregarContagem()
    }, 420)
  }
})
;(function () {
  const s = localStorage.getItem("pca-theme")
  if (s) {
    document.documentElement.setAttribute("data-theme", s)
    if (s === "dark") document.getElementById("btnDark").textContent = " Light"
  }
})()

/* =====================================================
SEÇÃO 5 — KPI CARDS
===================================================== */
/* Referência ao item de maior valor — atualizada a cada renderização */
let _kpiMaiorItem = null

function atualizarKPIs(data) {
  const total  = data.reduce((s, r) => s + getValor(r), 0)
  const itens  = data.length
  const media  = itens > 0 ? total / itens : 0
  const maior  = data.reduce((m, r) => getValor(r) > getValor(m) ? r : m, data[0] || {})

  _kpiMaiorItem = maior  // expõe para o clique do card

  document.getElementById("kpiTotal").textContent    = formatBRL(total)
  document.getElementById("kpiTotalSub").textContent = `em ${itens} itens`
  document.getElementById("kpiItens").textContent    = _fmtNum.format(itens)
  document.getElementById("kpiItensSub").textContent = "itens na seleção"
  document.getElementById("kpiMedia").textContent    = formatBRL(media)
  document.getElementById("kpiMaior").textContent    = formatBRL(getValor(maior))
  document.getElementById("kpiMaiorSub").textContent = norm(maior[COL.PRODUTO]) || "—"
  document.getElementById("kpiMaiorSub").title       = norm(maior[COL.PRODUTO]) || "—"
}

/* Abre o banner de detalhe do item de maior valor ao clicar no KPI */
function kpiAbrirMaiorItem() {
  if (!_kpiMaiorItem || !Object.keys(_kpiMaiorItem).length) {
    mostrarToast("Carregue os dados antes de visualizar o item.", "warn")
    return
  }
  const r         = _kpiMaiorItem
  const valorUnit  = parseFloat(r[COL.VALOR_UNIT])  || 0
  const valorTotal = getValor(r)
  const produto    = norm(r[COL.PRODUTO]) || "—"
  _abrirItemDetalhe(r, valorUnit, valorTotal, produto)
}

/* =====================================================
SEÇÃO 6 — FONTE DE DADOS: GOOGLE SHEETS (API KEY) + UPLOAD
===================================================== */

/* ── Configurações fixas — não precisa preencher nada ── */
/* ── Configurações dinâmicas (podem ser alteradas pelo painel) ── */
/* ── Pasta DADOS (fixa — onde fica o config.json) ── */
/* ══════════════════════════════════════════════════════════════
   CONFIGURAÇÃO DO SISTEMA — PCA Rio Verde 2026
   ─────────────────────────────────────────────────────────────
   Fonte da verdade: planilha PCA_CONFIG no Google Drive
   Aba CONFIG  →  linha 2 contém todos os valores
   Colunas: chave | sheetId | apiKey | aba | orc |
            pastaDocumentos | pastaConfig | atualizadoEm
   ────────────────────────────────────────────────────────────── */

/* ID fixo da pasta DADOS (onde fica a PCA_CONFIG) */
/* ══════════════════════════════════════════════════════════════
   CONFIG MODULE
   ─ Única fonte da verdade para configurações do sistema.
   ─ Leitura: Sheets API pública (API Key, somente leitura)
   ─ Escrita: Apps Script Web App (OAuth2 do proprietário)
   ─ Fallback: localStorage quando offline ou sem Web App
══════════════════════════════════════════════════════════════ */

// ── Constantes imutáveis ──────────────────────────────────────
const PASTA_DADOS_ID = "1zQhYo8ehItY5AeyPWEP9TSU0Pdh8O1aW"
const API_KEY_BOOT   = "AIzaSyBeLQiwqRtvD19jAO6DnYQGqPgoPTGMBe8"

// ── Chaves do localStorage ────────────────────────────────────
const LS = Object.freeze({
  configSheetId : "pca-config-sheet-id",
  webAppUrl     : "pca-webapp-url",
  sheetId       : "cfg-sheet-id",
  apiKey        : "cfg-api-key",
  abas          : "cfg-sheet-abas",
  aba_orc       : "cfg-sheet-orc",
  driveId       : "cfg-drive-id",
  aiKey         : "pca-ai-key",           // Chave API Anthropic — aba IAAPI da PCA_CONFIG
  geminiKey     : "pca-gemini-key",        // Chave API Gemini — aba IAAPI da PCA_CONFIG
  aiProvider    : "pca-ai-provider",       // Provedor ativo: "anthropic" | "gemini"
})

// ── Estado em memória — nunca acessar diretamente fora deste módulo ──
// ── Defaults do projeto Rio Verde 2026 ───────────────────────
// Valores usados quando o localStorage ainda não tem configuração.
// Atualize aqui se recriar as planilhas via setup_pca.gs.
const _DEFAULTS = {
  webAppUrl     : "https://script.google.com/macros/s/AKfycbzBOStBEVRrV2PbhKP6J9qU7RmoYOSNiuzDU_BFNLVHCcnXC5J7n0nKOkqKsKdOOf84NA/exec",
  configSheetId : "1PHxLuiYNFeBy27CT_ILK2nJ4BF1o7ODgx3VudJufbX0",
  sheetId       : "1ZAFFvH2X2KX5716p0eqhQbuMnHU-QQNtVDTSbyreq30",  // PCA 2026
  pcaAno        : "2026",     // ano padrão quando não há seleção salva
  pcaAtivoId    : "pca-config-2026",  // id padrão
  pcaAba        : "DADOSPCA",
  pcaOrc        : "DADOSORÇAMENTO",
}

let CONFIG_SHEET_ID = localStorage.getItem(LS.configSheetId) || _DEFAULTS.configSheetId
let WEBAPP_URL      = localStorage.getItem(LS.webAppUrl)     || _DEFAULTS.webAppUrl
let GS_SHEET_ID     = localStorage.getItem(LS.sheetId)       || _DEFAULTS.sheetId
let GS_API_KEY      = localStorage.getItem(LS.apiKey)        || API_KEY_BOOT
let GS_ABAS         = JSON.parse(localStorage.getItem(LS.abas) || '["DADOSPCA"]')
let GS_ABA_ORC      = localStorage.getItem(LS.aba_orc)       || "DADOSORÇAMENTO"
let _DRIVE_FOLDER   = localStorage.getItem(LS.driveId)       || PASTA_DADOS_ID
let AI_API_KEY      = localStorage.getItem(LS.aiKey)         || ""  // Chave Anthropic — aba IAAPI
let AI_GEMINI_KEY   = localStorage.getItem(LS.geminiKey)     || ""  // Chave Gemini — aba IAAPI
let AI_PROVIDER     = localStorage.getItem(LS.aiProvider)    || "anthropic"  // Provedor ativo
let AI_ATIVO        = localStorage.getItem('pca-ia-ativo') !== 'false'  // toggle — true por padrão
let _SISTEMA_PRONTO = false

// ── Modelo de configuração ────────────────────────────────────
function _buildConfigPayload(overrides = {}) {
  return {
    sheetId  : overrides.sheetId  ?? GS_SHEET_ID,
    apiKey   : overrides.apiKey   ?? GS_API_KEY,
    aba      : overrides.aba      ?? (GS_ABAS[0] || "DADOSPCA"),
    orc      : overrides.orc      ?? GS_ABA_ORC,
    driveId  : overrides.driveId  ?? _DRIVE_FOLDER,
    configId : overrides.configId ?? CONFIG_SHEET_ID,
    webApp   : overrides.webApp   ?? WEBAPP_URL,
  }
}

// ── Persiste no localStorage ──────────────────────────────────
function _persistirLocal(cfg) {
  localStorage.setItem(LS.configSheetId, cfg.configId || "")
  localStorage.setItem(LS.webAppUrl,     cfg.webApp   || "")
  localStorage.setItem(LS.sheetId,       cfg.sheetId  || "")
  localStorage.setItem(LS.apiKey,        cfg.apiKey   || "")
  localStorage.setItem(LS.abas,          JSON.stringify([cfg.aba || "DADOSPCA"]))
  localStorage.setItem(LS.aba_orc,       cfg.orc      || "")
  localStorage.setItem(LS.driveId,       cfg.driveId  || "")
}

// ── Aplica config em memória ──────────────────────────────────
function _aplicarEmMemoria(cfg) {
  if (cfg.sheetId)  GS_SHEET_ID     = cfg.sheetId
  if (cfg.apiKey)   GS_API_KEY      = cfg.apiKey
  if (cfg.aba)      GS_ABAS         = [cfg.aba]
  if (cfg.orc)      GS_ABA_ORC      = cfg.orc
  if (cfg.driveId)  _DRIVE_FOLDER   = cfg.driveId
  if (cfg.configId) CONFIG_SHEET_ID = cfg.configId
  if (cfg.webApp)   WEBAPP_URL      = cfg.webApp
  _SISTEMA_PRONTO = true
  const fd = document.getElementById("driveFolderId"); if (fd) fd.value = _DRIVE_FOLDER
}

// ── Sincroniza campos do painel de configurações ──────────────
function _preencherCamposCfg() {
  const set = (id, v) => { const el = document.getElementById(id); if (el) el.value = v ?? "" }
  set("cfgSheetId",       GS_SHEET_ID)
  set("cfgApiKey",        GS_API_KEY)
  set("cfgSheetAba",      GS_ABAS[0] || "")
  set("cfgSheetOrc",      GS_ABA_ORC)
  set("cfgDriveId",       _DRIVE_FOLDER)
  set("cfgConfigId",      CONFIG_SHEET_ID)
  set("cfgWebAppUrl",     WEBAPP_URL)
  set("cfgAnthropicKey",  AI_API_KEY)   // chave Anthropic — aba IAAPI
  set("cfgGeminiKey",     AI_GEMINI_KEY) // chave Gemini   — aba IAAPI
  const disp = document.getElementById("cfgFileIdDisplay")
  if (disp) disp.textContent = CONFIG_SHEET_ID || "—"
  // Badge: indica se a URL está salva na planilha (não só no localStorage)
  const badge = document.getElementById("webAppStorageBadge")
  if (badge) badge.style.display = WEBAPP_URL ? "inline" : "none"
  // Bloco de info CONFIG — mostra valores lidos da PCA_CONFIG
  _atualizarInfoConfigBlock()
}

function _atualizarInfoConfigBlock() {
  const txt = (id, v) => { const el = document.getElementById(id); if (el) el.textContent = v || "—" }
  const col  = (id, v) => { const el = document.getElementById(id); if (!el) return; el.textContent = v || "—" }
  // Pega o PCA ativo para mostrar as colunas específicas
  const pca = typeof pcaGetAtivo === "function" ? pcaGetAtivo() : null
  col("cfgInfoChave",   pca?.ano         || "—")
  col("cfgInfoSheetId", pca?.sheetId     ? pca.sheetId.slice(0,28) + "…" : (GS_SHEET_ID ? GS_SHEET_ID.slice(0,28) + "…" : "—"))
  col("cfgInfoAbaPca",  pca?.aba         || GS_ABAS[0] || "—")
  col("cfgInfoAbaOrc",  pca?.orc         || GS_ABA_ORC || "—")
  col("cfgInfoDrive",   pca?.driveId     ? pca.driveId.slice(0,24) + "…" : (_DRIVE_FOLDER ? _DRIVE_FOLDER.slice(0,24) + "…" : "—"))
  // INICIO
  const elInicio = document.getElementById("cfgInfoInicio")
  if (elInicio) {
    const sim = pca?.inicio
    elInicio.textContent = sim ? "Sim " : "Não"
    elInicio.style.color = sim ? "#059669" : "var(--text-muted)"
  }
}

// ── Aplica configuração completa (memória + localStorage + UI) ─
function _aplicarConfig(cfg) {
  _aplicarEmMemoria(cfg)
  _persistirLocal(_buildConfigPayload())
  _preencherCamposCfg()
}

/* ─────────────────────────────────────────────────────────────
   BOOTSTRAP — ao carregar a página
   ───────────────────────────────────────────────────────────── */
async function bootstrapSistema() {
  // Se não há configSheetId no localStorage, usa o default
  if (!localStorage.getItem(LS.configSheetId) && _DEFAULTS.configSheetId) {
    CONFIG_SHEET_ID = _DEFAULTS.configSheetId
    localStorage.setItem(LS.configSheetId, _DEFAULTS.configSheetId)
  }
  // Se não há sheetId no localStorage, usa o default (PCA 2026)
  if (!localStorage.getItem(LS.sheetId) && _DEFAULTS.sheetId) {
    GS_SHEET_ID = _DEFAULTS.sheetId
    localStorage.setItem(LS.sheetId, _DEFAULTS.sheetId)
  }
  // PCA ativo determinado por INICIO="Sim" na CONFIG — sem forçar localStorage


  // Passo 1: localizar PCA_CONFIG na pasta DADOS
  if (!CONFIG_SHEET_ID) {
    const id = await _buscarPCAConfigNaPasta()
    if (!id) {
      console.warn("[PCA] PCA_CONFIG não encontrada. GS_SHEET_ID:", GS_SHEET_ID?.slice(0,16) || "(vazio)")
      _SISTEMA_PRONTO = !!GS_SHEET_ID
      return _SISTEMA_PRONTO
    }
    CONFIG_SHEET_ID = id
    localStorage.setItem(LS.configSheetId, id)
  }

  // Passo 2: ler CONFIG completa — todos os PCAs + configs universais
  try {
    const { configGlobal, pcas, pcaAtivoId } = await _lerConfigCompleta(CONFIG_SHEET_ID)

    // 2a. Aplica configs universais
    if (configGlobal) {
      if (configGlobal.apiKey)   GS_API_KEY      = configGlobal.apiKey
      if (configGlobal.configId) CONFIG_SHEET_ID = configGlobal.configId
    }

    // 2b. Lê URL do Apps Script da aba "Apps Script" A1 (fonte de verdade)
    //     Só usa localStorage como fallback se a planilha não tiver
    const urlDaPlanilha = await _lerAppsScriptUrlDaPlanilha(CONFIG_SHEET_ID)
    if (urlDaPlanilha) {
      WEBAPP_URL = urlDaPlanilha
      localStorage.setItem(LS.webAppUrl, urlDaPlanilha)
    } else if (configGlobal?.webApp) {
      WEBAPP_URL = configGlobal.webApp
      localStorage.setItem(LS.webAppUrl, configGlobal.webApp)
    } else {
    }

    // 2c. Lê chaves IA (Anthropic A2, Gemini B2, provedor C2) da aba IAAPI da PCA_CONFIG.
    //     _lerAiKeyDaPlanilha aplica todas as chaves em memória e localStorage internamente.
    //     CORREÇÃO 3: removida a re-atribuição redundante de AI_API_KEY após a chamada —
    //     a função já faz isso corretamente para todos os provedores.
    await _lerAiKeyDaPlanilha(CONFIG_SHEET_ID)

    // 2d. Sincroniza lista de PCAs no módulo de gerenciamento
    if (pcas.length > 0) {
        if (typeof window._pcaSincronizarDaConfig === "function") {
        window._pcaSincronizarDaConfig(pcas, pcaAtivoId)
      }

      // Aplica PCA ativo como fonte de dados do dashboard
      const ativo = pcas.find(p => p.id === pcaAtivoId) || pcas[0]
      if (ativo) {
        const cfgBase = {
          sheetId  : ativo.sheetId,
          apiKey   : ativo.apiKey  || configGlobal?.apiKey || GS_API_KEY,
          aba      : ativo.aba,     // col E "aba" da CONFIG
          orc      : ativo.orc,     // col F "orc" da CONFIG
          driveId  : ativo.driveId, // col G "pastaDocumentos" da CONFIG
          configId : CONFIG_SHEET_ID,
          webApp   : ativo.webApp  || WEBAPP_URL,
        }
        _aplicarConfig(cfgBase)
          }
    } else {
      // Fallback retrocompatível: lê primeira linha da CONFIG
      const cfg = await _lerAbaConfig(CONFIG_SHEET_ID)
      }

    _SISTEMA_PRONTO = true
    return true
  } catch (e) {
    console.error("[PCA] Erro bootstrap:", e.message, e)
    // Mesmo com erro, se há sheetId nos defaults, marca como pronto
    // para permitir carregarDoSheets tentar com os valores atuais
    if (!GS_SHEET_ID) GS_SHEET_ID = _DEFAULTS.sheetId
    _SISTEMA_PRONTO = !!GS_SHEET_ID
    mostrarToast("Erro ao ler PCA_CONFIG: " + e.message + ". Usando configuração local.", "warn")
    return _SISTEMA_PRONTO
  }
}

/* ─────────────────────────────────────────────────────────────
   LEITURA — Sheets API pública (apenas GET, API Key)
   ───────────────────────────────────────────────────────────── */
async function _buscarPCAConfigNaPasta() {
  try {
    const q   = encodeURIComponent(`'${PASTA_DADOS_ID}' in parents and name='PCA_CONFIG' and trashed=false`)
    const url = `https://www.googleapis.com/drive/v3/files?q=${q}&fields=files(id,name)&key=${GS_API_KEY}`
    const r   = await fetch(url)
    const d   = await r.json()
    if (d.error) throw new Error(d.error.message)
    return d.files?.length > 0 ? d.files[0].id : null
  } catch (e) {
    console.warn("[PCA] _buscarPCAConfigNaPasta:", e.message)
    return null
  }
}

/* ─────────────────────────────────────────────────────────────
   _lerAbaConfig — lê todas as linhas da aba CONFIG
   Estrutura real das colunas (sem "chave"):
   A=ano | B=sheetId | C=apiKey | D=aba | E=orc
   F=pastaDocumentos | G=pastaConfig | H=atualizadoEm

   Retorna objeto da primeira linha (ativo) para compatibilidade
   com o resto do sistema. A lista completa fica em _lerTodosPcasConfig().
   ───────────────────────────────────────────────────────────── */
/* Fallback: retorna a linha com INICIO="Sim", ou a primeira linha */
async function _lerAbaConfig(sheetId) {
  const rows = await _lerLinhasConfig(sheetId)
  if (!rows || rows.length < 2) return null
  // Header check: col A deve ser "chave"
  const temHeader = rows[0][0]?.toString().toLowerCase() === "chave"
  const dataRows  = temHeader ? rows.slice(1) : rows
  // Prefere linha com INICIO="Sim", senão usa a primeira
  let rowData = dataRows[0]
  for (const r of dataRows) {
    const o = _rowParaObj(r)
    if (String(o.INICIO ?? "").trim().toLowerCase() === "sim") { rowData = r; break }
  }
  const obj = _rowParaObj(rowData)
  return {
    sheetId  : obj.sheetId          || "",
    apiKey   : obj.apiKey           || "",
    aba      : obj.ABAPCA           || "DADOSPCA",          // col D
    orc      : obj.ABAORCAMENTO     || "DADOSORÇAMENTO",    // col E
    driveId  : obj.pastaDocumentos  || "",                  // col F
    configId : obj.pastaConfig      || sheetId,             // col G
    webApp   : WEBAPP_URL           || "",
  }
}

/* ─────────────────────────────────────────────────────────────
   ESTRUTURA REAL DA PCA_CONFIG (aba CONFIG):
   A=chave | B=sheetId | C=apiKey | D=aba | E=orc
   F=pastaDocumentos | G=pastaConfig | H=atualizadoEm | I=pcaAtivo

   Linha com chave="config" → configurações globais (apiKey, pastas)
   Linha com chave=ano      → dados de um PCA (sheetId, aba, orc)
   Coluna I=pcaAtivo        → "sim" na linha do PCA exibido no dashboard
   ───────────────────────────────────────────────────────────── */

/* Constante com as colunas exatas — mesma ordem do Sheets */
const CFG_COLS = ["chave","sheetId","apiKey","ABAPCA","ABAORCAMENTO","pastaDocumentos","pastaConfig","atualizadoEm","INICIO","ativoConfig"]

/* Lê aba CONFIG (A1:J200) — 10 colunas: chave|sheetId|apiKey|ABAPCA|ABAORCAMENTO|pastaDocumentos|pastaConfig|atualizadoEm|INICIO|ativoConfig */
async function _lerLinhasConfig(sheetId) {
  if (!sheetId) throw new Error("sheetId não informado.")
  const url = `https://sheets.googleapis.com/v4/spreadsheets/${sheetId}/values/CONFIG!A1:J200?valueRenderOption=UNFORMATTED_VALUE&key=${GS_API_KEY}`
  const r   = await fetch(url)
  if (!r.ok) {
    const e = await r.json().catch(() => ({}))
    throw new Error(e?.error?.message || `HTTP ${r.status}`)
  }
  const data = await r.json()
  return data.values || []
}

/* Aba PCAS não existe — stub para compatibilidade */
async function _lerLinhasPcas(sheetId) {
  return []  // Apps Script V3 não usa aba PCAS
}

/* Lê URL do Apps Script da aba "Apps Script" célula A1 via Sheets API pública */
async function _lerAppsScriptUrlDaPlanilha(configSheetId) {
  if (!configSheetId || !GS_API_KEY) return null
  try {
    const url = `https://sheets.googleapis.com/v4/spreadsheets/${configSheetId}/values/Apps%20Script!A1?valueRenderOption=UNFORMATTED_VALUE&key=${GS_API_KEY}`
    const r   = await fetch(url)
    if (!r.ok) return null
    const data = await r.json()
    const val  = data.values?.[0]?.[0]
    return val ? String(val).trim() : null
  } catch(e) {
    console.warn("[PCA] _lerAppsScriptUrlDaPlanilha:", e.message)
    return null
  }
}

/* Lê chaves IA e provedor da aba IAAPI da PCA_CONFIG via Sheets API pública.
   Estrutura: A2=Anthropic | B2=Gemini | C2=provedor ativo
   Silencioso: retorna null se a aba não existir.                           */
/* Lê chaves IA da aba IAAPI da PCA_CONFIG via Sheets API pública.
   Estrutura real da aba: 2 colunas verticais
     Col A = "Nome da IA"    (ex: ANTHROPIC, GEMINI, PROVEDOR_ATIVO)
     Col B = "API Key da IA" (ex: sk-ant-..., AIzaSy..., gemini)
   Silencioso: retorna null se a aba não existir ou estiver vazia.     */
async function _lerAiKeyDaPlanilha(configSheetId) {
  if (!configSheetId || !GS_API_KEY) return null
  try {
    // Lê todas as linhas da aba (até 200) — estrutura vertical Nome | Chave
    const url = `https://sheets.googleapis.com/v4/spreadsheets/${configSheetId}/values/IAAPI!A1:B200`
              + `?valueRenderOption=UNFORMATTED_VALUE&key=${GS_API_KEY}`
    const r = await fetch(url)
    if (!r.ok) {
      // Aba ainda não existe (400/404) — normal na primeira vez.
      // Será criada pelo Apps Script ao salvar a chave pela primeira vez.
      console.info('[PCA] IAAPI: aba não encontrada (HTTP', r.status, ') — salve a chave para criá-la.')
      return null
    }
    const data = await r.json()
    const rows = data.values || []

    // Constrói mapa NOME_MAIÚSCULO → chave (pula linha de cabeçalho)
    const map = {}
    rows.forEach(row => {
      const nome = String(row[0] || '').trim().toUpperCase()
      if (nome && nome !== 'NOME DA IA') map[nome] = String(row[1] || '').trim()
    })

    const keyA  = map['ANTHROPIC']      || null
    const keyG  = map['GEMINI']         || null
    const prov  = map['PROVEDOR_ATIVO'] || null
    const ativo = map['IA_ATIVO']       || null  // 'true' | 'false' | null

    // Só aplica se o valor da planilha for válido — não sobrescreve chave
    // em memória com valor inválido ou vazio vindo da planilha.
    if (keyA && keyA.startsWith('sk-ant-')) {
      AI_API_KEY = keyA
      localStorage.setItem(LS.aiKey, keyA)
    }
    if (keyG && keyG.startsWith('AIzaSy')) {
      AI_GEMINI_KEY = keyG
      localStorage.setItem(LS.geminiKey, keyG)
    }
    if (prov && ['anthropic', 'gemini'].includes(prov)) {
      AI_PROVIDER = prov
      localStorage.setItem(LS.aiProvider, prov)
    }
    if (ativo !== null) {
      AI_ATIVO = ativo !== 'false'
      localStorage.setItem('pca-ia-ativo', String(AI_ATIVO))
      // Aplica imediatamente na UI se o painel já estiver aberto
      if (typeof window._iaAplicarEstado === 'function') window._iaAplicarEstado()
    }

    console.info('[PCA] IAAPI carregada — Anthropic:', keyA ? 'presente' : 'ausente',
                 '| Gemini:', keyG ? 'presente' : 'ausente',
                 '| Provedor:', prov || 'não definido',
                 '| IA Ativo:', AI_ATIVO)
    return keyA || null
  } catch(e) {
    console.warn('[PCA] _lerAiKeyDaPlanilha:', e.message)
    return null
  }
}

/* Converte linha raw (array) em objeto usando CFG_COLS como chave */
function _rowParaObj(row) {
  const obj = {}
  CFG_COLS.forEach((col, i) => { obj[col] = (row[i] ?? "").toString().trim() })
  return obj
}

/* ─────────────────────────────────────────────────────────────
   _lerConfigCompleta — lê aba CONFIG da PCA_CONFIG.

   Estrutura REAL (10 colunas, confirmada na planilha):
   A=chave | B=sheetId | C=apiKey | D=ABAPCA | E=ABAORCAMENTO
   F=pastaDocumentos | G=pastaConfig | H=atualizadoEm | I=INICIO | J=ativoConfig

   - col A "chave"        = ANO do PCA (ex: "2026", "2027") — identificador
   - col D "ABAPCA"       = nome da aba de dados PCA
   - col E "ABAORCAMENTO" = nome da aba orçamentária (sem Ç na chave)
   - col I "INICIO"       = "Sim"/"Não" — qual PCA abre na tela inicial
   - col J "ativoConfig"  = "Sim"/"Não" — se aparece nos seletores de edição
   ───────────────────────────────────────────────────────────── */
async function _lerConfigCompleta(configSheetId) {
  const rows = await _lerLinhasConfig(configSheetId)
  if (!rows || rows.length < 2) return { configGlobal: null, pcas: [], pcaAtivoId: null }

  // Row 0 = headers; col A deve ser "chave"
  const temHeaders = rows[0][0]?.toString().toLowerCase() === "chave"
  const dataRows   = temHeaders ? rows.slice(1) : rows

  let configGlobal = null
  const pcas = []

  for (const row of dataRows) {
    if (!row || row.every(c => !String(c ?? "").trim())) continue
    const obj = _rowParaObj(row)

    // col A "chave" = ANO (identificador único do PCA)
    const chave = String(obj.chave ?? "").trim()
    if (!chave) continue

    // Configs universais extraídas da primeira linha válida
    if (!configGlobal) {
      configGlobal = {
        apiKey   : obj.apiKey      || GS_API_KEY  || "",
        configId : obj.pastaConfig || configSheetId,
        webApp   : WEBAPP_URL || "",   // URL vem da aba 'Apps Script' A1, lida no bootstrap
      }
    }

    // col I "INICIO" = "Sim" → este PCA é o da tela inicial
    const inicio = String(obj.INICIO ?? "").trim().toLowerCase() === "sim"

    // col J "ativoConfig" = "Sim"/"Não" — se ausente, trata como "Sim" (retrocompat.)
    const ativoConfig = String(obj.ativoConfig ?? "Sim").trim().toLowerCase() !== "não"

    const pca = {
      id          : "pca-config-" + chave,
      nome        : "PCA " + chave,
      ano         : chave,             // alias — valor da col A
      sheetId     : obj.sheetId        || "",
      apiKey      : obj.apiKey         || "",
      aba         : obj.ABAPCA         || "DADOSPCA",         // col D
      orc         : obj.ABAORCAMENTO   || "DADOSORÇAMENTO",   // col E
      driveId     : obj.pastaDocumentos || "",                 // col F
      configId    : obj.pastaConfig    || configSheetId,       // col G
      inicio      : inicio,                                    // col I
      ativoConfig : ativoConfig,                               // col J
      _fromConfig : true,
      cor         : "#4361ee",
    }
    pcas.push(pca)
  }

  // Ordena por ano descendente (mais recente primeiro)
  pcas.sort((a, b) => Number(b.ano) - Number(a.ano))

  // PCA ativo = INICIO="Sim" na planilha (fonte de verdade)
  // Fallback: localStorage (seleção prévia do usuário)
  // Fallback final: primeiro da lista
  const atvIdStorage  = localStorage.getItem("pca-ativo-id")
  const pcaInicio     = pcas.find(p => p.inicio)
  const pcaStorage    = pcas.find(p => p.id === atvIdStorage)
  // Prioriza seleção prévia (localStorage); fallback: primeiro inicial; fallback: primeiro
  const pcaAtivoId    = pcaStorage?.id || pcaInicio?.id || pcas[0]?.id || null


  return { configGlobal, pcas, pcaAtivoId }
}

/* Compatibilidade: retorna só a lista de PCAs */
async function _lerTodosPcasConfig(sheetId) {
  const { pcas } = await _lerConfigCompleta(sheetId)
  return pcas
}

/* ─────────────────────────────────────────────────────────────
   ESCRITA — Apps Script Web App (POST, OAuth2 do proprietário)
   A API Key do Google NÃO suporta escrita — é necessário o
   Web App como proxy autenticado.
   ───────────────────────────────────────────────────────────── */
/* ─────────────────────────────────────────────────────────────
   _gravarNaPlanilha — grava via Apps Script Web App
   
   PROBLEMA TÉCNICO: Apps Script retorna redirect 302 antes do
   JSON final. fetch() com redirect:follow falha por CORS no
   redirect. A solução é:
   1. Enviar com mode:"no-cors" (fire-and-forget, sem resposta)
   2. Aguardar 1.5s e reler a PCA_CONFIG para confirmar
   ───────────────────────────────────────────────────────────── */
/* ─────────────────────────────────────────────────────────────
   ESCRITA NA PCA_CONFIG via Apps Script (no-cors + readback)
   
   Ações disponíveis (Apps Script V3):
   - salvarPca      → upsert linha por "ano" (col A) na aba CONFIG
   - criarPlanilhaAno → cria PCA_DADOS_<ANO> e registra na CONFIG
   - editarItem / adicionarItem / excluirItem → CRUD nos dados PCA
   ───────────────────────────────────────────────────────────── */

/* Envia request ao Apps Script (fire-and-forget, no-cors) */
async function _enviarParaWebApp(params) {
  if (!WEBAPP_URL)      throw new Error("URL do Web App não configurada.")
  if (!CONFIG_SHEET_ID) throw new Error("ID da PCA_CONFIG não encontrado.")
  params.configId = params.configId || CONFIG_SHEET_ID
  const qs = new URLSearchParams(params)
  await fetch(`${WEBAPP_URL}?${qs.toString()}`, {
    method: "GET", mode: "no-cors", cache: "no-store",
  })
  // Aguarda Apps Script processar
  await new Promise(res => setTimeout(res, 1800))
}

/* ─────────────────────────────────────────────────────────────
   _gravarPcaNaConfig — upsert de 1 PCA na aba CONFIG.
   
   Apps Script _acaoSalvarPca espera (ordem de novaLinha):
   ano | chave | sheetId | apiKey | aba | orc | pastaDocumentos | pastaConfig
   
   p.ano é OBRIGATÓRIO. p.chave é sempre "config".
   ───────────────────────────────────────────────────────────── */
async function _gravarPcaNaConfig(pca) {
  // col A "chave" = ANO (identificador único)
  const chave = pca.ano
    || String(pca.nome || "").replace(/[^0-9]/g, "")
    || String(pca.id   || "").replace(/[^0-9]/g, "")

  if (!chave) throw new Error("Não foi possível determinar a chave do PCA.")

  await _enviarParaWebApp({
    acao            : "salvarPca",
    configId        : CONFIG_SHEET_ID,
    chave           : chave,              // col A — ANO
    sheetId         : pca.sheetId        || "",
    apiKey          : pca.apiKey         || GS_API_KEY || "",
    ABAPCA          : pca.aba            || "DADOSPCA",       // col D
    ABAORCAMENTO    : pca.orc            || "DADOSORÇAMENTO", // col E
    pastaDocumentos : pca.driveId        || _DRIVE_FOLDER || "",
    pastaConfig     : CONFIG_SHEET_ID,
    INICIO          : pca.inicio         ? "Sim" : "Não",    // col I
    ativoConfig     : pca.ativoConfig !== false ? "Sim" : "Não", // col J
  })

  // Releitura para confirmar
  try {
    const { pcas } = await _lerConfigCompleta(CONFIG_SHEET_ID)
    const confirmado = pcas.some(p => p.ano === chave)
    return { ok: true, confirmado, pcas }
  } catch(_) {
    return { ok: true, confirmado: false, pcas: [] }
  }
}

/* Atualiza configs universais (apiKey, pastaConfig) em todos os PCAs existentes.
   Preserva: chave (ANO), sheetId, aba, orc, pastaDocumentos, INICIO.
   Atualiza apenas: apiKey e pastaConfig (col G). */
async function _gravarNaPlanilha(cfg) {
  if (!WEBAPP_URL || !CONFIG_SHEET_ID) {
    _aplicarConfig(cfg)
    return { ok: true, confirmado: false }
  }
  try {
    const { pcas } = await _lerConfigCompleta(CONFIG_SHEET_ID)
    if (pcas.length === 0) {
      // Nenhum PCA ainda — não cria linha fantasma, apenas aplica em memória
      console.warn("[PCA] _gravarNaPlanilha: nenhum PCA encontrado, nada gravado.")
      return { ok: true, confirmado: false }
    }
    for (const pca of pcas) {
      // chave DEVE ser o ANO do PCA — nunca usar string genérica
      const chave = pca.ano || pca.chave
      if (!chave) continue
      await _enviarParaWebApp({
        acao            : "salvarPca",
        configId        : CONFIG_SHEET_ID,
        chave           : chave,                              // col A — ANO (identificador)
        sheetId         : pca.sheetId   || GS_SHEET_ID || "",
        apiKey          : cfg.apiKey    || GS_API_KEY   || "",
        ABAPCA          : pca.aba       || "DADOSPCA",
        ABAORCAMENTO    : pca.orc       || "DADOSORÇAMENTO",
        pastaDocumentos : pca.driveId   || _DRIVE_FOLDER || "",
        pastaConfig     : CONFIG_SHEET_ID,                    // col G — sempre atualiza
        INICIO          : pca.inicio    ? "Sim" : "Não",
        // webAppUrl agora fica na aba "Apps Script" A1 — não na aba CONFIG
      })
    }
  } catch(e) {
    console.warn("[PCA] _gravarNaPlanilha erro:", e.message)
  }
  return { ok: true, confirmado: true }
}

/* ─────────────────────────────────────────────────────────────
   SALVAR CONFIGURAÇÕES
   1. Valida campos obrigatórios
   2. Aplica em memória + localStorage imediatamente
   3. Grava na PCA_CONFIG via Web App (Apps Script)
   4. Recarrega os dados do Sheets com as novas configurações
   ───────────────────────────────────────────────────────────── */
async function salvarConfiguracoes() {
  // ── 1. Lê campos da UI ────────────────────────────────────
  const campos = {
    // sheetId/aba/orc agora vêm do PCA ativo — lemos dos hidden inputs
    sheetId  : GS_SHEET_ID,
    apiKey   : document.getElementById("cfgApiKey")?.value.trim()    || GS_API_KEY || "",
    aba      : GS_ABAS[0] || "DADOSPCA",
    orc      : GS_ABA_ORC || "",
    driveId  : document.getElementById("cfgDriveId")?.value.trim()   || _DRIVE_FOLDER || "",
    configId : document.getElementById("cfgConfigId")?.value.trim()  || CONFIG_SHEET_ID,
    webApp   : document.getElementById("cfgWebAppUrl")?.value.trim() || WEBAPP_URL,
  }

  // ── 2. Validação ──────────────────────────────────────────
  const erros = []
  if (!campos.apiKey)   erros.push("Chave de API")
  if (erros.length) {
    cfgSetStatus(" Campos obrigatórios: " + erros.join(", "), "warn")
    mostrarToast("Preencha: " + erros.join(", "), "warn")
    return
  }

  // ── 3. Aplica localmente imediato (UX responsiva) ─────────
  _aplicarEmMemoria(campos)
  _persistirLocal(campos)
  _preencherCamposCfg()

  const btn = document.getElementById("btnSalvarCfg")
  if (btn) { btn.disabled = true; btn.textContent = "Salvando..." }

  // ── 4. Verifica pré-condições para gravar na planilha ─────
  if (!campos.configId) {
    cfgSetStatus(" ID da PCA_CONFIG não informado. Configure o campo acima.", "warn")
    mostrarToast("Informe o ID da PCA_CONFIG.", "warn")
    if (btn) { btn.disabled = false; btn.textContent = "Salvar na Planilha PCA_CONFIG" }
    return
  }

  if (!campos.webApp) {
    cfgSetStatus(
      " Salvo localmente. Para gravar na planilha, informe a URL do Web App (Apps Script).\n" +
      "Veja: Implantar → Nova implantação → Aplicativo da Web.",
      "warn"
    )
    mostrarToast("Sem URL do Web App — salvo só localmente.", "warn")
    if (btn) { btn.disabled = false; btn.textContent = "Salvar na Planilha PCA_CONFIG" }
    window._docsJaCarregou = false
    carregarDoSheets()
    return
  }

  // ── 5. Grava URL do Apps Script na aba "Apps Script" A1 + configs globais ──
  cfgSetStatus(" Gravando na planilha PCA_CONFIG...", "info")
  try {
    // 5a. Grava URL na aba "Apps Script" A1 (fonte de verdade)
    if (campos.webApp) {
      const frmUrl = new URLSearchParams({
        acao     : "salvarAppsScriptUrl",
        configId : campos.configId,
        url      : campos.webApp,
        nota     : "Configurado via PCA - Rio Verde"
      })
      await fetch(campos.webApp, {
        method : "POST",
        mode   : "no-cors",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body   : frmUrl.toString()
      })
    }
    // 5b. Grava demais configs (apiKey, pastas) em todos os PCAs
    await _gravarNaPlanilha(campos)
    cfgSetStatus("URL salva na aba 'Apps Script' e configurações atualizadas!", "ok")
    mostrarToast({
      title: "Configurações salvas com sucesso",
      sub  : "URL gravada na aba 'Apps Script' · PCA_CONFIG atualizada"
    }, "ok")
    _atualizarDotWebApp(true)
  } catch (e) {
    console.error("[PCA] Falha ao gravar:", e)
    cfgSetStatus("Não foi possível gravar na PCA_CONFIG. Motivo: " + e.message + " Salvo localmente.", "error")
    mostrarToast({ title:"Erro ao gravar", sub: e.message }, "erro")
    _atualizarDotWebApp(false)
  } finally {
    if (btn) { btn.disabled = false; btn.textContent = "Salvar na Planilha PCA_CONFIG" }
  }

  // ── 6. Recarrega dados ────────────────────────────────────
  window._docsJaCarregou = false
  carregarDoSheets()
}

/* Atualiza o indicador visual de status do Web App */
function _atualizarDotWebApp(ok) {
  const dot = document.getElementById("webAppStatusDot")
  if (!dot) return
  dot.style.background = ok ? "#22c55e" : "#ef4444"
  dot.title = ok ? "Web App conectado" : "Web App com erro"
}

function cfgSetStatus(msg, tipo) {
  const cores = { ok: "#dcfce7", warn: "#fef9c3", error: "#fee2e2", info: "#eff6ff" }
  const textos = { ok: "#166534", warn: "#854d0e", error: "#991b1b", info: "#1e40af" }
  const t = tipo || "info"
  ;["cfgStatusMsg", "cfgStatusMsg2", "cfgStatusMsg3"].forEach(id => {
    const el = document.getElementById(id)
    if (!el) return
    el.textContent = msg
    el.style.display = "block"
    el.style.background = cores[t] || cores.info
    el.style.color = textos[t] || textos.info
    el.style.border = "1px solid " + (textos[t] || textos.info) + "33"
    el.style.whiteSpace = "pre-line"
  })
}

/* Dados orçamentários: { SIGLA -> valorOrcamento } */
let dadosOrcamento  = {}

/* ── Busca uma aba da planilha via API Key (sem login) ── */
async function buscarAba(nomeAba) {
  /* Aspas simples ao redor do nome protegem caracteres especiais (Ç, Ã, etc) */
  const range = encodeURIComponent(`'${nomeAba}'`)
  const url   = `https://sheets.googleapis.com/v4/spreadsheets/${GS_SHEET_ID}/values/${range}?valueRenderOption=UNFORMATTED_VALUE&key=${GS_API_KEY}`
  const resp  = await fetch(url)
  if (!resp.ok) {
    const err = await resp.json().catch(() => ({}))
    throw new Error(err?.error?.message || `HTTP ${resp.status}`)
  }
  const data = await resp.json()
  return data.values || []
}

/* Busca múltiplas abas em paralelo usando batchGet */
async function buscarAbasBatch(nomeAbas) {
  const ranges = nomeAbas.map(a => encodeURIComponent(`'${a}'`)).join("&ranges=")
  const url = `https://sheets.googleapis.com/v4/spreadsheets/${GS_SHEET_ID}/values:batchGet?ranges=${ranges}&valueRenderOption=UNFORMATTED_VALUE&key=${GS_API_KEY}`
  const resp = await fetch(url)
  if (!resp.ok) {
    const err = await resp.json().catch(() => ({}))
    throw new Error(err?.error?.message || `HTTP ${resp.status}`)
  }
  const data = await resp.json()
  return (data.valueRanges || []).map(r => r.values || [])
}

/* ── Versões parametrizadas de busca (usadas pelos módulos de edição) ── */
async function buscarAbaDeSheet(sheetId, nomeAba) {
  const range = encodeURIComponent(`'${nomeAba}'`)
  const url   = `https://sheets.googleapis.com/v4/spreadsheets/${sheetId}/values/${range}?valueRenderOption=UNFORMATTED_VALUE&key=${GS_API_KEY}`
  const resp  = await fetch(url)
  if (!resp.ok) { const err = await resp.json().catch(()=>({})); throw new Error(err?.error?.message || `HTTP ${resp.status}`) }
  return (await resp.json()).values || []
}

/* Carrega dados de um PCA específico sem alterar o estado global.
   Retorna array de objetos igual ao global dados[], ou lança erro. */
async function carregarDadosDoPca(pca) {
  if (!pca?.sheetId) throw new Error("PCA sem sheetId configurado.")
  const aba  = pca.aba || GS_ABAS[0] || "DADOSPCA"
  const rows = await buscarAbaDeSheet(pca.sheetId, aba)
  if (rows.length < 2) return []
  const headers  = rows[0].map(h => norm(String(h)))
  const faltando = COLUNAS_OBRIGATORIAS.filter(c => !headers.includes(c))
  if (faltando.length > 0) throw new Error(`Colunas ausentes na aba "${aba}": ${faltando.join(", ")}`)
  const linhas = []
  rows.slice(1).forEach(row => {
    const obj = {}
    headers.forEach((h, j) => { obj[h] = row[j] !== undefined ? row[j] : "" })
    if (norm(obj[COL.PRODUTO]) || (parseFloat(obj[COL.VALOR_TOTAL]) || 0) > 0) linhas.push(obj)
  })
  return linhas
}

/* ── Carrega e combina todas as abas configuradas ── */
async function _carregarDoSheetsImpl() {
  // ── Guard: sem sheetId ou apiKey não há o que buscar ──────────
  if (!GS_SHEET_ID) {
    mostrarToast("Nenhuma planilha configurada. Acesse Configurações → Google Sheets.", "warn")
    gsSetStatus("erro")
    console.warn("[carregarDoSheets] GS_SHEET_ID vazio — abortando.")
    return
  }
  if (!GS_API_KEY) {
    mostrarToast("API Key não configurada. Acesse Configurações → Google Sheets.", "warn")
    gsSetStatus("erro")
    return
  }


  gsSetStatus("sincronizando")
  _copilotMsg("Sincronizando dados com o Google Sheets...", 'loading')

  try {
    /* ── Busca todas as abas em paralelo com batchGet (1 request só) ── */
    const todasAbas = [...new Set([...GS_ABAS, GS_ABA_ORC])]

    let resultados
    try {
      resultados = await buscarAbasBatch(todasAbas)
    } catch(eBatch) {
      /* Fallback: busca sequencial se batchGet falhar */
      console.warn("batchGet falhou, usando fallback:", eBatch.message)
      resultados = await Promise.all(todasAbas.map(a => buscarAba(a).catch(() => [])))
    }

    const mapaAbas = {}
    todasAbas.forEach((nome, i) => { mapaAbas[nome] = resultados[i] || [] })

    /* ── Processa abas PCA ── */
    let todasLinhas = []
    for (const aba of GS_ABAS) {
      const rows = mapaAbas[aba] || []
      if (rows.length < 2) continue

      const headers  = rows[0].map(h => norm(String(h)))
      const faltando = COLUNAS_OBRIGATORIAS.filter(c => !headers.includes(c))
      if (faltando.length > 0) {
        console.warn(`[carregarDoSheets] Aba "${aba}" ignorada. Headers encontrados:`, headers,
                     "| Faltando:", faltando)
        mostrarToast(`Aba "${aba}" ignorada — colunas ausentes: ${faltando.join(", ")}. Verifique os nomes das colunas na planilha.`, "warn")
        continue
      }

      /* Processa em chunks para não travar a UI em datasets grandes */
      const dataRows = rows.slice(1)
      const CHUNK = 2000
      for (let i = 0; i < dataRows.length; i += CHUNK) {
        const chunk = dataRows.slice(i, i + CHUNK)
        chunk.forEach(row => {
          const obj = {}
          headers.forEach((h, j) => { obj[h] = row[j] !== undefined ? row[j] : "" })
          todasLinhas.push(obj)
        })
        /* Cede controle ao browser a cada chunk para não travar */
        if (i + CHUNK < dataRows.length) await new Promise(r => setTimeout(r, 0))
      }
    }

    if (todasLinhas.length === 0) {
      const abaNomes = GS_ABAS.join(", ")
      mostrarToast(`Nenhum dado encontrado. Verifique se a aba "${abaNomes}" tem dados na planilha ${GS_SHEET_ID.slice(0,10)}…`, "warn")
      console.warn("[carregarDoSheets] todasLinhas vazio.",
        "sheetId:", GS_SHEET_ID, "| abas:", GS_ABAS, "| resultados:", resultados?.map(r => r?.length))
      gsSetStatus("erro"); return
    }

    processarLinhas(todasLinhas)

    /* ── Processa aba orçamentária (já carregada no batch) ── */
    try {
      const rowsOrc = mapaAbas[GS_ABA_ORC] || []
      if (rowsOrc.length >= 2) {
        const headOrc  = rowsOrc[0].map(h => norm(String(h)))
        const colSigla = 3
        const colOrc   = 8

        dadosOrcamento = {}
        rowsOrc.slice(1).forEach(row => {
          const sigla = norm(String(row[colSigla] || ""))
          const raw   = row[colOrc]
          const val   = typeof raw === "number" ? raw :
                        parseFloat(String(raw || "0").replace(/R\$|\s|\./g,"").replace(",",".")) || 0
          if (sigla && sigla.toUpperCase() !== "SIGLA" && sigla !== "") {
            dadosOrcamento[sigla] = (dadosOrcamento[sigla] || 0) + val
          }
        })
        gerarTabelaOrcamento()
      }
    } catch(eOrc) {
      console.warn("Aba orçamentária não carregada:", eOrc.message)
    }

    gsSetStatus("ok")

    const info = document.getElementById("gsSheetInfo")
    if (info) {
      info.style.display = ""
      info.innerHTML = `<i data-lucide="check-circle" style="width:14px;height:14px;flex-shrink:0;"></i> <strong>${dados.length} itens</strong> carregados
        <br><small style="color:var(--text-muted)">Última sync: ${new Date().toLocaleString("pt-BR")}</small>`
    }

    // Atualiza painel do menu lateral
    const menuDetail = document.getElementById("menuSyncDetail")
    if (menuDetail) {
      menuDetail.style.display = ""
      menuDetail.innerHTML = `<i data-lucide="check-circle" style="width:14px;height:14px;flex-shrink:0;"></i> <strong>${dados.length} itens</strong> carregados<br>Última sync: ${new Date().toLocaleString("pt-BR")}`
    }

  } catch(e) {
    const msg = e.message || "Erro desconhecido"
    console.error("[carregarDoSheets] ERRO:", msg, e)
    console.error("Estado: sheetId=", GS_SHEET_ID, "| apiKey=", GS_API_KEY?.slice(0,10), "| abas=", GS_ABAS)
    mostrarToast("Erro ao sincronizar: " + msg + ". Verifique as Configurações.", "error")
    gsSetStatus("erro")
  }
}

/* ═══════════════════════════════════════════════════════════════
   carregarDoSheets — wrapper público com banner de planejamento
   Toda chamada passa por aqui: boot, troca de PCA, sincronizar,
   recarregar do Drive, etc.
   ═══════════════════════════════════════════════════════════════ */
let _carregandoSheets = false  // flag anti-race
async function carregarDoSheets() {
  if (_carregandoSheets) return  // evita execuções simultâneas
  _carregandoSheets = true
  const overlay = document.getElementById("pdfProgressOverlay")

  // Se o overlay já está aberto (ex: "Gerar PDF" em andamento), não sobrepõe
  const jaAberto = overlay && overlay.classList.contains("ativo")
  if (jaAberto) { await _carregarDoSheetsImpl(); _carregandoSheets = false; return }

  // Nome do PCA ativo para mensagens contextuais
  const _pcaNome = (typeof pcaGetAtivo === "function" ? pcaGetAtivo()?.nome : null) || "PCA"

  // Configura banner de planejamento
  _progressConfigurar("boot-mode", "Carregando " + _pcaNome + "...")
  _pdfProgressAbrir()
  _pdfProgressSet(8,  "Verificando configurações...")

  try {
    await new Promise(r => setTimeout(r, 60))
    _pdfProgressSet(22, "Conectando ao Google Sheets...")
    await new Promise(r => setTimeout(r, 80))
    _pdfProgressSet(42, "Lendo planilha " + _pcaNome + "...")
    await _carregarDoSheetsImpl()
    _pdfProgressSet(88, "Processando itens do PCA...")
    await new Promise(r => setTimeout(r, 60))
    _pdfProgressSet(100, "Pronto!")
  } finally {
    _carregandoSheets = false
    setTimeout(() => {
      _pdfProgressFechar()
      // _pdfProgressFechar já limpa o modo e reseta título/ícone
    }, 420)
  }
}

/* ── Atualiza o indicador de status ── */
function gsSetStatus(estado) {
  const status  = document.getElementById("gsStatus")
  const texto   = document.getElementById("gsStatusText")
  const menuDot = document.getElementById("menuSyncDot")
  const menuText= document.getElementById("menuSyncStatusText")
  if (!status || !texto) return
  const cfg = estado === "ok"
    ? { cls: "gs-status conectado",    label: "Sincronizado",    cor: "#10b981" }
    : estado === "sincronizando"
    ? { cls: "gs-status desconectado", label: "Sincronizando...", cor: "#f59e0b" }
    : { cls: "gs-status desconectado", label: "Erro na conexão", cor: "#ef4444" }
  status.className  = cfg.cls
  texto.textContent = cfg.label
  if (menuDot)  menuDot.style.background = cfg.cor
  if (menuText) { menuText.style.color = cfg.cor; menuText.textContent = cfg.label }
}

/* ── Pipeline compartilhado de processamento (usado por upload e Sheets) ── */
function processarLinhas(linhas) {
    if (linhas.length === 0) { mostrarToast("Planilha vazia.", "warn"); return }

  let ignoradas = 0
  dados = linhas.filter(r => {
    if (!norm(r[COL.PRODUTO]) && getValor(r) === 0) { ignoradas++; return false }
    return true
  })

  const banner = document.getElementById("bannerIgnoradas")
  if (ignoradas > 0) {
    banner.style.display = "block"
    banner.innerHTML = `<i data-lucide="alert-triangle" style="width:14px;height:14px;flex-shrink:0;"></i> <strong>${ignoradas} linha(s) ignorada(s)</strong> por estarem sem produto e sem valor.`
  } else { banner.style.display = "none" }

  popularFiltros()
  atualizar()
  aplicarFiltrosTabela()

  // Exibe o toast após o overlay fechar (overlay tem delay de 420ms ao fechar)
  // Se o overlay não estiver ativo, mostra imediatamente
  const _overlayAtivo = document.getElementById("pdfProgressOverlay")?.classList.contains("ativo")
  setTimeout(() => {
    _copilotMsg(`${dados.length} itens carregados com sucesso!`)
  }, _overlayAtivo ? 600 : 0)
}

/* ── Upload Excel (mantido como fallback) ── */
document.getElementById("upload").addEventListener("change", e => {
  const file = e.target.files[0]
  if (!file) return

  const ext = file.name.split(".").pop().toLowerCase()
  if (!["xlsx","xls"].includes(ext)) {
    mostrarToast("Envie um arquivo .xlsx ou .xls", "error")
    e.target.value = ""; return
  }
  if (file.size > 20 * 1024 * 1024) {
    mostrarToast("Arquivo muito grande. Limite: 20 MB", "error")
    e.target.value = ""; return
  }

  const reader = new FileReader()
  reader.onerror = () => mostrarToast("Erro ao ler o arquivo.", "error")
  reader.onload = function(evt) {
    try {
      const wb     = XLSX.read(new Uint8Array(evt.target.result), { type: "array" })
      const sheet  = wb.Sheets[wb.SheetNames[0]]
      const linhas = XLSX.utils.sheet_to_json(sheet, { defval: "" })

      const presentes = Object.keys(linhas[0] || {}).map(k => norm(k))
      const faltando  = COLUNAS_OBRIGATORIAS.filter(c => !presentes.includes(c))
      if (faltando.length > 0) {
        mostrarToast(`Colunas não encontradas: ${faltando.join(", ")}`, "error"); return
      }

      const linhasNorm = linhas.map(r => {
        const n = {}
        Object.entries(r).forEach(([k,v]) => { n[norm(k)] = v })
        return n
      })

      processarLinhas(linhasNorm)
    } catch(err) {
      mostrarToast("Erro ao processar a planilha.", "error"); console.error(err)
    }
  }
  reader.readAsArrayBuffer(file)
})

/* Ao carregar a página mostra as abas configuradas */
window.addEventListener("load", () => {
  iniciarSearchableDropdowns()
  const info = document.getElementById("gsSheetInfo")
  if (info) { info.style.display = ""; info.textContent = "" + GS_ABAS.join(" + ") }
})

/* =====================================================
SEÇÃO 7 — FILTROS GLOBAIS
===================================================== */
function unicos(campo) {
  return [...new Set(dados.map(d => norm(d[campo])))].filter(Boolean).sort()
}

/* ── SearchableDropdown: cria dropdown com busca sobre um <select> oculto ── */

/* Registro global de instâncias — controle de accordion (apenas 1 aberto por vez) */
const _sdRegistry = []

/* Um único listener no document fecha todos os SDs ao clicar fora —
   substitui o padrão anterior de 1 listener por instância.             */
document.addEventListener("click", () => _sdRegistry.forEach(sd => sd._close()))

class SearchableDropdown {
  constructor(wrapperId, selectId, onChange) {
    this.wrap     = document.getElementById(wrapperId)
    this.sel      = document.getElementById(selectId)
    this.onChange = onChange
    this.value    = ""
    this._build()
    _sdRegistry.push(this)
  }

  _build() {
    this.wrap.innerHTML = ""

    this.btn = document.createElement("button")
    this.btn.className = "sd-display"
    this.btn.type = "button"
    this.btn.textContent = "Geral"
    this.wrap.appendChild(this.btn)

    this.panel = document.createElement("div")
    this.panel.className = "sd-panel"

    this.search = document.createElement("input")
    this.search.className = "sd-search"
    this.search.placeholder = "Pesquisar..."
    this.search.autocomplete = "off"

    this.list = document.createElement("div")
    this.list.className = "sd-list"

    this.panel.appendChild(this.search)
    this.panel.appendChild(this.list)
    this.wrap.appendChild(this.panel)

    this.btn.addEventListener("click", e => { e.stopPropagation(); this._toggle() })
    this.search.addEventListener("input", () => this._render(this.search.value))
    /* stopPropagation no panel evita que o listener do document feche ao clicar dentro */
    this.panel.addEventListener("click", e => e.stopPropagation())
  }

  populate(vals, labelTodos = "Geral") {
    this.opts = [{ v: "", t: labelTodos }, ...vals.map(v => ({ v, t: v }))]
    /* Sync hidden select */
    this.sel.innerHTML = this.opts.map(o =>
      `<option value="${o.v}">${o.t}</option>`).join("")
    this._render("")
    this._setDisplay("")
  }

  _render(q) {
    const lq = q.toLowerCase()
    this.list.innerHTML = ""
    this.opts
      .filter(o => o.t.toLowerCase().includes(lq))
      .forEach(o => {
        const d = document.createElement("div")
        d.className = "sd-item" + (o.v === this.value ? " active" : "")
        d.textContent = o.t
        d.addEventListener("click", () => this._select(o.v, o.t))
        this.list.appendChild(d)
      })
  }

  _select(v, t) {
    this.value = v
    this.sel.value = v
    this._setDisplay(t)
    this._close()
    if (this.onChange) this.onChange(v)
  }

  _setDisplay(t) {
    this.btn.textContent = t || (this.opts?.[0]?.t || "Geral")
  }

  reset() { this._select("", this.opts?.[0]?.t || "Geral") }

  _toggle() {
    const estaAberto = this.panel.classList.contains("open")
    /* Fecha todos os outros dropdowns (accordion exclusivo) */
    _sdRegistry.forEach(sd => { if (sd !== this) sd._close() })
    if (estaAberto) {
      this._close()
    } else {
      this.panel.classList.add("open")
      this.search.value = ""
      this._render("")
      this.search.focus()
    }
  }

  _close() { this.panel.classList.remove("open") }
}

/* Instâncias dos dropdowns com busca */
let sdLocal, sdClass, sdDominio, sdPrioridade, sdMes

function iniciarSearchableDropdowns() {
  /* callback: filtra E re-popula os demais filtros com opções disponíveis (interconexão) */
  const comRePopular = () => { aplicarFiltrosTabela(); _rePopularFiltrosConsulta() }

  sdLocal      = new SearchableDropdown("sd-localTabela",      "localTabela",      comRePopular)
  sdClass      = new SearchableDropdown("sd-classTabela",      "classTabela",      comRePopular)
  sdDominio    = new SearchableDropdown("sd-dominioTabela",    "dominioTabela",    comRePopular)
  sdPrioridade = new SearchableDropdown("sd-prioridadeTabela", "prioridadeTabela", comRePopular)
  sdMes        = new SearchableDropdown("sd-mesTabela",        "mesTabela",        comRePopular)

  /* saldoFilter (select nativo) também participa da interconexão */
  document.getElementById("saldoFilter")?.addEventListener("change", () => {
    aplicarFiltrosTabela(); _rePopularFiltrosConsulta()
  })
}

/**
 * _rePopularFiltrosConsulta
 * Re-popula cada filtro da Consulta de Itens com os valores disponíveis
 * considerando as seleções ativas nos outros filtros.
 * Garante que o utilizador só veja opções que realmente existem nos dados filtrados.
 * Os dados originais (dados[]) nunca são alterados.
 */
function _rePopularFiltrosConsulta() {
  /* Lê os valores actuais de cada filtro */
  const sel = {
    local   : document.getElementById("localTabela")?.value      || "",
    classe  : document.getElementById("classTabela")?.value      || "",
    dominio : document.getElementById("dominioTabela")?.value    || "",
    prior   : document.getElementById("prioridadeTabela")?.value || "",
    mes     : document.getElementById("mesTabela")?.value        || "",
    saldo   : document.getElementById("saldoFilter")?.value      || "",
  }

  /**
   * Retorna subconjunto de dados[] aplicando todos os filtros EXCEPTO o indicado.
   * Usado para calcular as opções disponíveis de cada filtro.
   */
  const _base = (excluir) => {
    let base = [...dados]
    if (excluir !== "local"   && sel.local)   base = base.filter(r => norm(r[COL.LOCAL])         === sel.local)
    if (excluir !== "classe"  && sel.classe)  base = base.filter(r => norm(r[COL.CLASSIFICACAO]) === sel.classe)
    if (excluir !== "dominio" && sel.dominio) base = base.filter(r => norm(r[COL.DOMINIO])       === sel.dominio)
    if (excluir !== "prior"   && sel.prior)   base = base.filter(r => normPrioridade(r[COL.PRIORIDADE]) === sel.prior)
    if (excluir !== "mes"     && sel.mes)     base = base.filter(r => normData(r[COL.DATA])      === sel.mes)
    if (excluir !== "saldo") {
      if (sel.saldo === "com")     base = base.filter(r => (parseFloat(r[COL.SALDO_UTIL])||0) > 0)
      if (sel.saldo === "sem")     base = base.filter(r => (parseFloat(r[COL.SALDO_UTIL])||0) === 0)
      if (sel.saldo === "parcial") base = base.filter(r => { const s = parseFloat(r[COL.SALDO_UTIL])||0; return s > 0 && s < getValor(r) })
    }
    return base
  }

  /* Valores únicos de um campo num subconjunto */
  const unicosCampo = (base, campo) =>
    [...new Set(base.map(r => norm(r[campo])))].filter(Boolean).sort()

  /**
   * Actualiza um SearchableDropdown com novos opts, preservando a seleção actual
   * se o valor ainda está disponível, ou limpando caso contrário.
   * Para sdLocal enriquece o label com _localLabel (mantém v = código puro).
   */
  const _atualizar = (sd, novasOpts, labelTodos, isLocal = false) => {
    if (!sd) return
    const valorAtual = sd.value
    /* Re-popula */
    sd.populate(novasOpts, labelTodos)
    /* Se era local, enriquece os labels sem alterar os values */
    if (isLocal) {
      sd.opts = sd.opts.map(o => o.v ? { v: o.v, t: _localLabel(o.v) } : o)
      sd.sel.innerHTML = sd.opts.map(o => `<option value="${o.v}">${o.t}</option>`).join("")
    }
    /* Restaura seleção quando o valor ainda existe */
    if (valorAtual && novasOpts.includes(valorAtual)) {
      sd.value = valorAtual
      sd.sel.value = valorAtual
      const label = isLocal ? _localLabel(valorAtual) : valorAtual
      sd._setDisplay(label)
    }
    sd._render("")
  }

  /* Re-popula cada filtro com o universo restrito pelos demais filtros activos */
  _atualizar(sdLocal,      unicosCampo(_base("local"),   COL.LOCAL),        "Geral", true)
  _atualizar(sdClass,      unicosCampo(_base("classe"),  COL.CLASSIFICACAO), "Geral")
  _atualizar(sdDominio,    unicosCampo(_base("dominio"), COL.DOMINIO),       "Geral")

  /* Prioridade: apenas as que existem no subconjunto */
  const priorDisp = ["ALTA","MÉDIA","BAIXA"].filter(p =>
    _base("prior").some(r => normPrioridade(r[COL.PRIORIDADE]) === p)
  )
  _atualizar(sdPrioridade, priorDisp, "Geral")

  /* Mês/Ano: datas disponíveis no subconjunto */
  const mesesDisp = [...new Set(_base("mes").map(r => normData(r[COL.DATA])))].filter(Boolean).sort()
  _atualizar(sdMes, mesesDisp, "Geral")

  /* Marca visualmente os filtros com seleção ativa */
  const _marcaAtivo = (id, valor) => {
    document.getElementById(id)?.classList.toggle("filtro-ativo", !!valor)
  }
  _marcaAtivo("ci-fi-local",   sel.local)
  _marcaAtivo("ci-fi-class",   sel.classe)
  _marcaAtivo("ci-fi-dominio", sel.dominio)
  _marcaAtivo("ci-fi-prior",   sel.prior)
  _marcaAtivo("ci-fi-mes",     sel.mes)
  _marcaAtivo("ci-fi-saldo",   sel.saldo)
}

/**
 * _localLabel — retorna label enriquecido para exibição de código de local.
 * O value do option permanece sempre o código puro (para filtragem).
 * @param {string} codigo - código do local (ex: "SMPG")
 * @returns {string} "SMPG - SECRETARIA MUNICIPAL DE PLANEJAMENTO E GESTÃO" ou "SMPG"
 */
function _localLabel(codigo) {
  if (!codigo) return codigo
  const lista = (typeof window.reptGetLista === "function") ? window.reptGetLista() : []
  const rept  = lista.find(r =>
    String(r.codigo || "").trim().toUpperCase() === String(codigo).trim().toUpperCase()
  )
  return (rept && rept.nome) ? `${codigo} - ${rept.nome}` : codigo
}

function popularSelect(id, vals, labelTodos = "Todos") {
  const sel = document.getElementById(id)
  if (!sel) return
  sel.innerHTML = `<option value="">${labelTodos}</option>`
  vals.forEach(v => {
    const o = document.createElement("option")
    o.value = v; o.textContent = v; sel.appendChild(o)
  })
}

function popularFiltros() {
  // localFilter — value = código puro; label = "SIGLA - NOME" quando disponível
  const _locaisUnicos = unicos(COL.LOCAL)
  const selLF = document.getElementById("localFilter")
  if (selLF) {
    selLF.innerHTML = `<option value="">Todos</option>`
    _locaisUnicos.forEach(v => {
      const o = document.createElement("option")
      o.value = v
      o.textContent = _localLabel(v)
      selLF.appendChild(o)
    })
  }

  /* Popula dropdowns com busca */
  // sdLocal — opts enriquecidos: v = código puro, t = "SIGLA - NOME"
  if (sdLocal) {
    sdLocal.populate(_locaisUnicos, "Geral")
    sdLocal.opts = sdLocal.opts.map(o => o.v ? { v: o.v, t: _localLabel(o.v) } : o)
    sdLocal._render("")
    sdLocal._setDisplay(sdLocal.value ? _localLabel(sdLocal.value) : (sdLocal.opts[0]?.t || "Geral"))
  }
  sdClass     ?.populate(unicos(COL.CLASSIFICACAO), "Geral")
  sdDominio   ?.populate(unicos(COL.DOMINIO),       "Geral")
  sdPrioridade?.populate(["ALTA","MÉDIA","BAIXA"],  "Geral")
  const meses = [...new Set(dados.map(d => normData(d[COL.DATA])))].filter(Boolean).sort()
  sdMes       ?.populate(meses, "Geral")
}

document.getElementById("localFilter").addEventListener("change", atualizar)

/* =====================================================
SEÇÃO 8 — ATUALIZAÇÃO DO DASHBOARD
===================================================== */
function limparCharts() { charts.forEach(c => c.destroy()); charts = [] }

function atualizar() {
  limparCharts()
  const local = document.getElementById("localFilter").value
  const data  = local ? dados.filter(d => norm(d[COL.LOCAL]) === local) : dados
  atualizarKPIs(data)
  gerarGraficos(data)
  gerarTabelaClassificacao(data)
  gerarTabelaDominio(data)
  gerarTabelaMeses(data)
}

/* =====================================================
SEÇÃO 9 — GRÁFICOS
===================================================== */
function gerarGraficos(data) {
  const classif = {}, dominio = {}, prior = {}, mes = {}, periodico = {}

  data.forEach(r => {
    const v   = getValor(r)
    const cla = norm(r[COL.CLASSIFICACAO]) || "NÃO DEFINIDO"
    const dom = norm(r[COL.DOMINIO])       || "NÃO DEFINIDO"
    const pri = normPrioridade(r[COL.PRIORIDADE]) || "NÃO DEFINIDO"
    const dt  = normData(r[COL.DATA])

    classif[cla] = (classif[cla] || 0) + v
    dominio[dom] = (dominio[dom] || 0) + v
    prior[pri]   = (prior[pri]   || 0) + v

    if (DATAS_PERIODICAS.includes(dt)) {
      periodico[dt] = (periodico[dt] || 0) + v
    } else if (dt) {
      mes[dt] = (mes[dt] || 0) + v
    } else {
      /* Debug: log valores não classificados */
    }
  })

  const mesOrd = Object.entries(mes).sort((a,b) => {
    const [ma,ya] = a[0].split("/").map(Number)
    const [mb,yb] = b[0].split("/").map(Number)
    return ya !== yb ? ya - yb : ma - mb
  })

  /* Ordena periódico: ANUAL, SEMESTRAL, QUADRIMESTRAL */
  const ordemPeriodico = ["ANUAL","SEMESTRAL","QUADRIMESTRAL"]
  const periodicoOrd   = ordemPeriodico
    .filter(k => periodico[k])
    .map(k => [k, periodico[k]])

  const tipBRL  = v   => " " + formatBRL(v)
  const tipBRLy = ctx => tipBRL(ctx.parsed.y)

  /* Plugin: mostra tooltip ao passar o mouse sobre itens da legenda */
  function legendTooltipPlugin(valuesArr) {
    return {
      id: "legendHover",
      afterInit(chart) {
        const legend = chart.legend
        if (!legend) return
        const canvas = chart.canvas
        canvas.addEventListener("mousemove", evt => {
          const rect = canvas.getBoundingClientRect()
          const x = evt.clientX - rect.left
          const y = evt.clientY - rect.top
          const items = legend.legendItems || []
          let found = false
          items.forEach((item, i) => {
            const box = legend.legendHitBoxes?.[i]
            if (!box) return
            if (x >= box.left && x <= box.left + box.width &&
                y >= box.top  && y <= box.top  + box.height) {
              found = true
              const val = valuesArr[item.index !== undefined ? item.index : i]
              if (val !== undefined) {
                canvas.title = `${item.text}: ${formatBRL(val)}`
              }
            }
          })
          if (!found) canvas.title = ""
        })
      }
    }
  }

  /* Opções de legenda com tooltip ao hover para gráficos pie/doughnut */
  function pieOpts(valuesArr, tipFn) {
    return {
      plugins: {
        legend: {
          position: "right",
          labels: { usePointStyle: true, padding: 14 },
          onHover(evt, item, legend) {
            const chart = legend.chart
            const idx   = item.index
            chart.tooltip.setActiveElements([{ datasetIndex: 0, index: idx }], { x: 0, y: 0 })
            chart.update("none")
          },
          onLeave(evt, item, legend) {
            legend.chart.tooltip.setActiveElements([], {})
            legend.chart.update("none")
          }
        },
        tooltip: { callbacks: { label: ctx => tipFn(ctx.parsed) } }
      }
    }
  }

  charts.push(new Chart(classChart, {
    type: "pie",
    data: { labels: Object.keys(classif), datasets: [{ data: Object.values(classif) }] },
    options: pieOpts(Object.values(classif), tipBRL)
  }))

  charts.push(new Chart(dominioChart, {
    type: "doughnut",
    data: { labels: Object.keys(dominio), datasets: [{ data: Object.values(dominio) }] },
    options: pieOpts(Object.values(dominio), tipBRL)
  }))

  charts.push(new Chart(priorChart, {
    type: "bar",
    data: { labels: Object.keys(prior), datasets: [{ data: Object.values(prior), backgroundColor: ["#dc2626","#f59e0b","#16a34a","#64748b"] }] },
    options: { plugins: { legend: { display: false }, tooltip: { callbacks: { label: tipBRLy } } } }
  }))

  charts.push(new Chart(mesChart, {
    type: "bar",
    data: { labels: mesOrd.map(([k])=>k), datasets: [{ data: mesOrd.map(([,v])=>v), backgroundColor: "#2563eb" }] },
    options: { plugins: { legend: { display: false }, tooltip: { callbacks: { label: tipBRLy } } } }
  }))

  charts.push(new Chart(periodicoChart, {
    type: "bar",
    data: {
      labels: periodicoOrd.map(([k])=>k),
      datasets: [{
        data: periodicoOrd.map(([,v])=>v),
        backgroundColor: ["#7c3aed","#0891b2","#059669"]
      }]
    },
    options: {
      plugins: { legend: { display: false }, tooltip: { callbacks: { label: tipBRLy } } },
      scales: { y: { ticks: { callback: v => formatBRL(v) } } }
    }
  }))
}

/* =====================================================
SEÇÃO 9B — TABELA ORÇAMENTÁRIA
===================================================== */
function gerarTabelaOrcamento() {
  const card = document.getElementById("cardOrcamento")
  const tbody = document.querySelector("#tabelaOrcamento tbody")
  const tfoot = document.getElementById("tabelaOrcamentoTotal")

  if (!Object.keys(dadosOrcamento).length) { card.style.display = "none"; return }
  card.style.display = ""

  /* Agrupa contratações por LOCAL (sigla) a partir de dados[] */
  const contratacoesPorLocal = {}
  dados.forEach(r => {
    const sigla = norm(r[COL.LOCAL])
    if (!sigla) return
    if (!contratacoesPorLocal[sigla]) contratacoesPorLocal[sigla] = { count: 0, valor: 0 }
    contratacoesPorLocal[sigla].count++
    contratacoesPorLocal[sigla].valor += getValor(r)
  })

  /* Une as duas fontes: todas as siglas do orçamento */
  const siglas = [...new Set([
    ...Object.keys(dadosOrcamento),
    ...Object.keys(contratacoesPorLocal)