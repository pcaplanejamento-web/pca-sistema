/** tutorial.js — Tutorial interativo com tooltips
 *  Dependências: nenhuma */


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