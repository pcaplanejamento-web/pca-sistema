/** search.js — Busca inteligente de itens PCA e FAQ
 *  Dependências: config.js, faq.js */


// ── Barra de pesquisa unificada — lógica de chips e tipo ──────────────
;(function _ciSmartSearch() {

  // Mapa: tipo → { campo, placeholder, label }
  // Tipos 'sequencial', 'dfd' e 'protocolo' são de busca pontual (só disparam
  // ao pressionar Enter ou clicar no botão Pesquisar — sem debounce automático).
  var TIPOS = {
    produto:       { campo: 'produto',    ph: 'Pesquisar por nome do produto ou serviço...',      label: 'Produto ou serviço',  pontual: false, apenasNumeros: false },
    sequencial:    { campo: 'sequencial', ph: 'Digite o número do sequencial (ex: 42)...',        label: 'Sequencial',          pontual: true,  apenasNumeros: true  },
    dfd:           { campo: 'dfd',        ph: 'Digite o número do DFD...',                        label: 'DFD',                 pontual: true,  apenasNumeros: true  },
    protocolo:     { campo: 'protocolo',  ph: 'Digite o ID Protocolo (somente números)...',      label: 'ID Protocolo',        pontual: true,  apenasNumeros: true  },
    local:         { campo: 'local',      ph: 'Pesquisar por unidade solicitante (ex: SEMUS)...',  label: 'Unidade solicitante', pontual: false, apenasNumeros: false },
    classificacao: { campo: 'classe',     ph: 'Pesquisar por categoria (Material, Serviço...)...', label: 'Categoria',           pontual: false, apenasNumeros: false },
    dominio:       { campo: 'dominio',    ph: 'Pesquisar por domínio de contratação...',           label: 'Domínio',             pontual: false, apenasNumeros: false },
    prioridade:    { campo: 'prioridade', ph: 'Pesquisar por prioridade (Alta, Média, Baixa)...',  label: 'Prioridade',          pontual: false, apenasNumeros: false },
  }

  var tipoAtivo = 'produto'
  window._ciTipoAtivo = tipoAtivo  // exposto para aplicarFiltrosTabela

  function _inp()       { return document.getElementById('produtoSearch') }
  function _dfdInp()    { return document.getElementById('dfdSearch') }
  function _clearBtn()  { return document.getElementById('produtoSearchClear') }
  function _indicText() { return document.getElementById('ciTipoIndicadorText') }

  // Retorna true se o tipo ativo é pontual (não usa debounce automático)
  function _ehPontual() {
    var conf = TIPOS[tipoAtivo]
    return conf && conf.pontual === true
  }

  // Retorna true se o tipo ativo aceita apenas números
  function _ehNumerico() {
    var conf = TIPOS[tipoAtivo]
    return conf && conf.apenasNumeros === true
  }

  // Sincroniza placeholder, indicador e modo numérico conforme tipo selecionado
  function _syncUI() {
    var conf = TIPOS[tipoAtivo]
    var inp  = _inp()
    if (inp) {
      inp.placeholder = conf.ph
      if (_ehNumerico()) {
        // Modo numérico: teclado numérico em mobile, impede letras
        inp.setAttribute('inputmode', 'numeric')
        inp.setAttribute('pattern', '[0-9]*')
      } else {
        inp.removeAttribute('inputmode')
        inp.removeAttribute('pattern')
      }
    }
    var t = _indicText()
    if (t) t.innerHTML = 'Pesquisando por: <strong>' + conf.label + '</strong>'
  }

  // Aplica o filtro correto no campo correto para o JS existente
  function _aplicar() {
    _patchAplicar()
    aplicarFiltrosTabela()
  }

  // Botão limpar busca principal
  window._ciLimparBusca = function() {
    var inp = _inp()
    var dfd = _dfdInp()
    if (inp) inp.value = ''
    if (dfd) dfd.value = ''
    var btn = _clearBtn()
    if (btn) btn.classList.remove('visivel')
    aplicarFiltrosTabela()
  }

  // Mostra/oculta botão clear conforme digitação
  function _bindClearVisibility() {
    var inp = _inp()
    var btn = _clearBtn()
    if (!inp || !btn) return
    function toggle() { btn.classList.toggle('visivel', inp.value.length > 0) }
    inp.addEventListener('input', toggle)
    inp.addEventListener('keyup', toggle)
  }

  // _bindKeyup — comportamento por tipo:
  //   sequencial/dfd/protocolo : só aceita dígitos; busca ao parar de digitar (blur ou 800ms)
  //   demais         : busca automática com debounce de 300ms
  function _bindKeyup() {
    var inp = _inp()
    if (!inp) return
    var _numTimer = null

    // Bloqueia entrada de não-numéricos quando tipo exige apenas números
    inp.addEventListener('input', function() {
      if (!_ehNumerico()) return
      // Remove qualquer caractere que não seja dígito
      var limpo = inp.value.replace(/[^0-9]/g, '')
      if (limpo !== inp.value) inp.value = limpo
      // Atualiza visibilidade do botão clear
      var btn = _clearBtn()
      if (btn) btn.classList.toggle('visivel', inp.value.length > 0)
      // Dispara busca após 800ms sem digitar (auto-busca para seq/dfd)
      clearTimeout(_numTimer)
      if (inp.value.length > 0) {
        _numTimer = setTimeout(_aplicar, 800)
      } else {
        // Campo vazio: limpa resultado imediatamente
        _aplicar()
      }
    })

    // Enter sempre dispara imediatamente
    inp.addEventListener('keyup', function(e) {
      if (e.key === 'Enter') {
        clearTimeout(_numTimer)
        _aplicar()
        return
      }
      // Para tipos não-numéricos pontuais (protocolo): nada automático
      if (_ehPontual()) return
      // Demais tipos: debounce normal de 300ms
      debounce(_aplicar)
    })

    // Blur: busca ao sair do campo para sequencial/dfd
    inp.addEventListener('blur', function() {
      if (_ehNumerico() && inp.value.trim().length > 0) {
        clearTimeout(_numTimer)
        _aplicar()
      }
    })
  }

  // Clique nos chips — troca o tipo ativo sem apagar o que foi digitado
  function _bindChips() {
    var chips = document.querySelectorAll('#ciTipoChips .ci-tipo-chip')
    chips.forEach(function(chip) {
      chip.addEventListener('click', function() {
        chips.forEach(function(c) {
          c.classList.remove('ativo')
          c.setAttribute('aria-checked', 'false')
        })
        chip.classList.add('ativo')
        chip.setAttribute('aria-checked', 'true')
        tipoAtivo = chip.getAttribute('data-tipo') || 'produto'
        window._ciTipoAtivo = tipoAtivo  // sincroniza com aplicarFiltrosTabela

        // Limpa o campo ao trocar de tipo e reinicia a busca
        var inp = _inp()
        var dfd = _dfdInp()
        if (inp) inp.value = ''
        if (dfd) dfd.value = ''
        var btn = _clearBtn()
        if (btn) btn.classList.remove('visivel')

        _syncUI()
        if (inp) inp.focus()
        aplicarFiltrosTabela()
      })
    })
  }

  // Patch de aplicarFiltrosTabela — roteia o valor do input único
  // para o campo correto (dfdSearch ou produtoSearch) antes de filtrar.
  // A lógica de exclusividade de coluna está no próprio aplicarFiltrosTabela,
  // que lê window._ciTipoAtivo para saber qual coluna usar.
  var _origAplicar = null
  function _patchAplicar() {
    if (_origAplicar) return // já patchado
    if (typeof aplicarFiltrosTabela !== 'function') return
    _origAplicar = aplicarFiltrosTabela

    window.aplicarFiltrosTabela = function() {
      var inp  = _inp()
      var dfd  = _dfdInp()
      var conf = TIPOS[tipoAtivo]

      if (inp && dfd && conf) {
        var val = inp.value.trim()

        if (conf.campo === 'sequencial' || conf.campo === 'dfd' || conf.campo === 'protocolo') {
          // Tipos pontuais: roteia para dfdSearch; produtoSearch fica vazio
          dfd.value = val
          inp.value = ''
          _origAplicar()
          inp.value = val  // restaura para o usuário continuar editando
          dfd.value = ''
          return
        }

        // Demais tipos: usa produtoSearch, limpa dfdSearch
        dfd.value = ''
      }

      _origAplicar()
    }
  }

  // Inicializa após DOM pronto
  function _init() {
    _patchAplicar()
    _syncUI()
    _bindClearVisibility()
    _bindKeyup()
    _bindChips()
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', _init)
  } else {
    _init()
  }

})()

// Atualiza pill contador de resultados
function _atualizarContadorPill(total) {
  const pill = document.getElementById('consultaContadorPill')
  if (!pill) return
  if (total > 0) {
    pill.textContent = total + ' item' + (total !== 1 ? 's' : '')
    pill.style.display = 'inline-flex'
  } else {
    pill.style.display = 'none'
  }
}

// Os eventos de dfdSearch e produtoSearch são gerenciados pelo módulo _ciSmartSearch acima.
// Os selects de filtro continuam funcionando normalmente:
document.getElementById("localTabela").addEventListener("change",     aplicarFiltrosTabela)
document.getElementById("classTabela").addEventListener("change",     aplicarFiltrosTabela)
document.getElementById("dominioTabela").addEventListener("change",   aplicarFiltrosTabela)
document.getElementById("prioridadeTabela").addEventListener("change",aplicarFiltrosTabela)
document.getElementById("mesTabela").addEventListener("change",       aplicarFiltrosTabela)
document.getElementById("valorSort").addEventListener("change",       aplicarFiltrosTabela)
document.getElementById("itensPorPagina").addEventListener("change",  aplicarFiltrosTabela)

/* =====================================================
SEÇÃO 15 — EXPORTAR PNG
===================================================== */
function exportarGrafico(id, nome) {
  const link = document.createElement("a")
  link.download = `grafico-${nome}.png`
  link.href     = document.getElementById(id).toDataURL("image/png")
  link.click()
  mostrarToast(`Gráfico "${nome}" exportado!`)
}

/* =====================================================
SEÇÃO 16 — EXPORTAR EXCEL
===================================================== */
function exportarExcel() {
  if (dadosFiltrados.length === 0) { mostrarToast("Nenhum dado para exportar.", "warn"); return }
  const linhas = dadosFiltrados.map(r => ({
    [COL.LOCAL]:norm(r[COL.LOCAL]), [COL.SEQUENCIAL]:r[COL.SEQUENCIAL]||"",
    [COL.CODIGO]:r[COL.CODIGO]||"", [COL.PRODUTO]:norm(r[COL.PRODUTO]),
    [COL.UNIDADE]:norm(r[COL.UNIDADE]), [COL.CLASSIFICACAO]:norm(r[COL.CLASSIFICACAO]),
    [COL.DOMINIO]:norm(r[COL.DOMINIO]), [COL.QUANTIDADE]:parseFloat(r[COL.QUANTIDADE])||0,
    [COL.VALOR_UNIT]:parseFloat(r[COL.VALOR_UNIT])||0, [COL.VALOR_TOTAL]:getValor(r),
    [COL.DATA]:normData(r[COL.DATA]), [COL.PRIORIDADE]:normPrioridade(r[COL.PRIORIDADE]),
    [COL.ID_PROTO]:r[COL.ID_PROTO]||"", [COL.DFD]:r[COL.DFD]||"",
  }))
  const ws = XLSX.utils.json_to_sheet(linhas)
  const wb = XLSX.utils.book_new()
  XLSX.utils.book_append_sheet(wb, ws, "Itens")
  XLSX.writeFile(wb, "dashboard-pca-exportado.xlsx")
  mostrarToast(`Excel exportado com ${linhas.length} itens!`)
}

/* =====================================================
SEÇÃO 17 — HELPERS DE PDF
===================================================== */

/*
  Cria um canvas TEMPORÁRIO e oculto, renderiza nele um gráfico Chart.js
  com as mesmas configs da tela, captura como PNG e destrói tudo.
  Os canvas visíveis na tela NÃO são tocados.
*/
function graficoParaPNG(type, chartData, chartOptions, largura, altura) {
  return new Promise(resolve => {
    const cv = document.createElement("canvas")
    cv.width  = largura
    cv.height = altura
    cv.style.cssText = "position:fixed;left:-9999px;top:-9999px;visibility:hidden;"
    document.body.appendChild(cv)

    const ch = new Chart(cv, {
      type,
      data: chartData,
      options: { ...chartOptions, animation: false, responsive: false, maintainAspectRatio: false }
    })

    requestAnimationFrame(() => requestAnimationFrame(() => {
      const png = cv.toDataURL("image/png")
      ch.destroy()
      document.body.removeChild(cv)
      resolve(png)
    }))
  })
}

/* ── Cabeçalho institucional de cada página ── */
function pdfCabecalho(doc, titulo, pagina, W, totalPaginas) {
  const H_HDR = 18  // altura do cabeçalho

  // Faixa de fundo — gradiente simulado com dois retângulos
  doc.setFillColor(30, 48, 110)
  doc.rect(0, 0, W * 0.5, H_HDR, "F")
  doc.setFillColor(67, 97, 238)
  doc.rect(W * 0.5, 0, W * 0.5, H_HDR, "F")

  // Linha de destaque inferior
  doc.setFillColor(16, 185, 129)
  doc.rect(0, H_HDR, W, 0.8, "F")

  // Título do relatório
  doc.setFontSize(10); doc.setTextColor(255, 255, 255); doc.setFont("helvetica", "bold")
  doc.text(titulo, 12, 12)

  // Data geração (direita)
  const dataGer = new Date().toLocaleDateString("pt-BR", { day:"2-digit", month:"2-digit", year:"numeric" })
  doc.setFontSize(7.5); doc.setFont("helvetica", "normal"); doc.setTextColor(200, 210, 255)
  doc.text(`Gerado em: ${dataGer}`, W - 12, 8, { align: "right" })

  // Número de página (direita, linha de baixo)
  if (pagina && totalPaginas) {
    doc.setFontSize(7.5); doc.setFont("helvetica", "bold"); doc.setTextColor(200, 210, 255)
    doc.text(`Página ${pagina} de ${totalPaginas}`, W - 12, 15, { align: "right" })
  } else if (pagina > 1) {
    doc.setFontSize(7.5); doc.setFont("helvetica", "bold"); doc.setTextColor(200, 210, 255)
    doc.text(`Página ${pagina}`, W - 12, 15, { align: "right" })
  }
}

/* ── Rodapé institucional de cada página ── */
function pdfRodape(doc, W, H) {
  const Y_ROD = H - 7
  doc.setDrawColor(220, 224, 235)
  doc.setLineWidth(0.3)
  doc.line(12, Y_ROD - 2, W - 12, Y_ROD - 2)
  doc.setFontSize(6.5); doc.setFont("helvetica", "normal"); doc.setTextColor(150, 158, 178)
  doc.text("Sistema PCA — Prefeitura de Rio Verde / GO", 12, Y_ROD + 1.5)
  doc.text("Documento gerado automaticamente. Sujeito a alterações.", W / 2, Y_ROD + 1.5, { align: "center" })
  doc.text(`${new Date().toLocaleDateString("pt-BR")} ${new Date().toLocaleTimeString("pt-BR", { hour:"2-digit", minute:"2-digit" })}`, W - 12, Y_ROD + 1.5, { align: "right" })
}

/* ── Título de seção dentro das páginas ── */
function pdfSecaoTitulo(doc, texto, x, y) {
  doc.setFillColor(245, 247, 252)
  doc.roundedRect(x, y - 4, 160, 7, 1.5, 1.5, "F")
  doc.setDrawColor(200, 210, 240)
  doc.setLineWidth(0.3)
  doc.line(x, y - 4, x + 160, y - 4)
  doc.setFontSize(8); doc.setFont("helvetica", "bold"); doc.setTextColor(30, 48, 110)
  doc.text(texto, x + 4, y)
}

/* =====================================================
SEÇÃO 17 — CONSTRUIR PDF COMPLETO (async)
===================================================== */
async function construirPDF(dataSet, titulo, onProgress) {
  /* onProgress(pct, msg) — callback opcional para atualizar o banner */
  const _prog = (typeof onProgress === "function") ? onProgress : () => {}
  const _yield = () => new Promise(r => setTimeout(r, 0))
  const { jsPDF } = window.jspdf
  const W = 297, H = 210
  const MARGIN = 12     // margem lateral uniforme
  const Y_START = 22    // Y após cabeçalho
  const Y_FOOT  = H - 9 // Y antes do rodapé

  /* ── Agregações ── */
  const classif = {}, dominio = {}, prior = {}, mes = {}
  let totalGeral = 0

  dataSet.forEach(r => {
    const v   = getValor(r)
    const cla = norm(r[COL.CLASSIFICACAO]) || "NÃO DEFINIDO"
    const dom = norm(r[COL.DOMINIO])       || "NÃO DEFINIDO"
    const pri = normPrioridade(r[COL.PRIORIDADE]) || "NÃO DEFINIDO"
    const dt  = normData(r[COL.DATA])
    classif[cla] = (classif[cla] || 0) + v
    dominio[dom] = (dominio[dom] || 0) + v
    prior[pri]   = (prior[pri]   || 0) + v
    if (!DATAS_PERIODICAS.includes(dt) && dt) mes[dt] = (mes[dt] || 0) + v
    totalGeral += v
  })

  const mesOrd = Object.entries(mes).sort((a, b) => {
    const pa = /^\d{2}\/\d{4}$/.test(a[0]), pb = /^\d{2}\/\d{4}$/.test(b[0])
    if (pa && pb) {
      const [ma,ya] = a[0].split("/").map(Number)
      const [mb,yb] = b[0].split("/").map(Number)
      return ya !== yb ? ya - yb : ma - mb
    }
    return pa ? -1 : pb ? 1 : 0
  })

  /* ── Configurações ── */
  const _cfg   = getPdfCfg()
  const _cgraf = _cfg.graficos || {}
  const _ctbl  = _cfg.tabelas  || {}
  const _ccol  = _cfg.colunas  || {}
  const _corP  = _cgraf.corPrincipal || "#4361ee"

  /* ── Gráficos: dimensões generosas para qualidade ── */
  // Canvas 1200×560 garante resolução alta sem distorcer a proporção 1200/560 ≈ 2.14
  const GRAF_CX = 1200, GRAF_CY = 560
  const GRAF_BIG_W  = (W - MARGIN * 2) * 0.58   // gráfico largo (classif)
  const GRAF_SML_W  = W - MARGIN * 2 - GRAF_BIG_W - 4 // gráfico menor ao lado
  const GRAF_H_TOP  = Math.round(GRAF_BIG_W * (GRAF_CY / GRAF_CX)) // mantém proporção

  const GRAF_HALF_W = (W - MARGIN * 2) / 2 - 2
  const GRAF_H_BOT  = Math.round(GRAF_HALF_W * (GRAF_CY / GRAF_CX))

  const _grafPromises = []
  if (_cgraf.classificacao ?? true)
    _grafPromises.push(graficoParaPNG("pie",
      { labels: Object.keys(classif), datasets: [{ data: Object.values(classif) }] },
      { plugins: { legend: { position:"right", labels:{ font:{ size:13 }, padding:16 } } } },
      GRAF_CX, GRAF_CY))
  else _grafPromises.push(Promise.resolve(null))

  if (_cgraf.dominio ?? true)
    _grafPromises.push(graficoParaPNG("doughnut",
      { labels: Object.keys(dominio), datasets: [{ data: Object.values(dominio) }] },
      { plugins: { legend: { position:"right", labels:{ font:{ size:13 }, padding:14 } } } },
      GRAF_CX, GRAF_CY))
  else _grafPromises.push(Promise.resolve(null))

  if (_cgraf.prioridade ?? true)
    _grafPromises.push(graficoParaPNG("bar",
      { labels: Object.keys(prior),
        datasets: [{ data: Object.values(prior), backgroundColor: ["#dc2626","#f59e0b","#16a34a","#64748b"],
                     borderRadius: 4, borderSkipped: false }] },
      { plugins: { legend: { display:false } }, scales: { y: { grid: { color:"#e2e8f0" } } } },
      GRAF_CX, GRAF_CY))
  else _grafPromises.push(Promise.resolve(null))

  if (_cgraf.cronograma ?? true)
    _grafPromises.push(graficoParaPNG("bar",
      { labels: mesOrd.map(([k]) => k),
        datasets: [{ data: mesOrd.map(([,v]) => v), backgroundColor: _corP,
                     borderRadius: 4, borderSkipped: false }] },
      { plugins: { legend: { display:false } }, scales: { y: { grid: { color:"#e2e8f0" } } } },
      GRAF_CX, GRAF_CY))
  else _grafPromises.push(Promise.resolve(null))

  const [imgClass, imgDom, imgPrior, imgMes] = await Promise.all(_grafPromises)
  _prog(30, "Graficos renderizados...")
  await _yield()

  /* ══════════════════════════════════════════════════════════════════
     Estimativa de total de páginas (aproximada, para o rodapé)
  ══════════════════════════════════════════════════════════════════ */
  const _estimarPaginas = () => {
    let p = 1 // página 1 = KPIs
    // 1 página por gráfico ativo
    if (_cgraf.classificacao ?? true) p++
    if (_cgraf.dominio       ?? true) p++
    if (_cgraf.prioridade    ?? true) p++
    if (_cgraf.cronograma    ?? true) p++
    p += 1   // tabelas analíticas (pelo menos 1 página)
    // listagem: ~22 linhas por página no landscape com fonte 6.5
    p += Math.ceil(dataSet.length / 22)
    return p
  }
  const totalPags = _estimarPaginas()

  /* ══════════════════════════════════════════════════
     Estimativa final de páginas:
     1 (KPIs) + N gráficos ativos + tabelas analíticas + listagem
  ══════════════════════════════════════════════════ */
  // Conta gráficos ativos para ajustar estimativa
  const _grafsAtivos = [imgClass, imgDom, imgPrior, imgMes].filter(Boolean).length

  /* ══════════════════════════════════════════════════
     PÁGINA 1 — KPIs e indicadores-chave
  ══════════════════════════════════════════════════ */
  const doc = new jsPDF({ orientation:"landscape", unit:"mm", format:"a4" })
  let _pagAtual = 1
  pdfCabecalho(doc, titulo + " — Indicadores", _pagAtual, W, totalPags)
  pdfRodape(doc, W, H)

  /* KPIs — quatro cartões na faixa central da página */
  const media = dataSet.length > 0 ? totalGeral / dataSet.length : 0
  const maior = dataSet.reduce((m, r) => getValor(r) > getValor(m) ? r : m, dataSet[0] || {})
  if (_ctbl.tblKpis ?? true) {
    const kpis = [
      { label:"Total Investido", value: formatBRL(totalGeral),                  cor:[30,48,110],  bg:[235,240,255] },
      { label:"Qtd. de Itens",   value: dataSet.length.toLocaleString("pt-BR"), cor:[5,150,105],  bg:[230,255,245] },
      { label:"Ticket Medio",    value: formatBRL(media),                        cor:[180,83,9],   bg:[255,245,225] },
      { label:"Maior Item",      value: formatBRL(getValor(maior)),              cor:[109,40,217], bg:[245,235,255] },
    ]
    const kpiW = (W - MARGIN * 2) / 4
    const kpiH = 24, kpiY = Y_START + 8
    kpis.forEach((k, i) => {
      const x = MARGIN + i * kpiW
      doc.setFillColor(...k.bg)
      doc.roundedRect(x, kpiY, kpiW - 4, kpiH, 3, 3, "F")
      doc.setFillColor(...k.cor)
      doc.roundedRect(x, kpiY, 3, kpiH, 1.5, 1.5, "F")
      doc.setFontSize(6.5); doc.setTextColor(...k.cor); doc.setFont("helvetica","bold")
      doc.text(k.label.toUpperCase(), x + 7, kpiY + 7)
      doc.setFontSize(13); doc.setTextColor(15,22,40); doc.setFont("helvetica","bold")
      doc.text(k.value, x + 7, kpiY + 19)
    })

    // Legenda complementar abaixo dos KPIs
    const kpiLegY = kpiY + kpiH + 10
    doc.setFontSize(7.5); doc.setFont("helvetica","normal"); doc.setTextColor(100,110,130)
    doc.text("Filtro aplicado: " + (titulo.split("—").slice(1).join("—").trim() || "Todas as secretarias"), MARGIN, kpiLegY)
    doc.text("Data de geracao: " + new Date().toLocaleDateString("pt-BR", { weekday:"long", day:"2-digit", month:"long", year:"numeric" }), W - MARGIN, kpiLegY, { align:"right" })
  }

  _prog(40, "Indicadores-chave montados...")
  await _yield()

  /* ══════════════════════════════════════════════════
     PÁGINAS 2–5 — Um gráfico por página (paisagem completa)
  ══════════════════════════════════════════════════ */
  // Dimensões do gráfico ocupando toda a área útil da página
  const GIMG_W = W - MARGIN * 2        // 297 - 24 = 273mm
  const GIMG_H = H - Y_START - 14      // 210 - 22 - 14 = 174mm (margem rodapé)

  const _grafConfig = [
    { img: imgClass, titulo: "CLASSIFICACAO DOS ITENS — Distribuicao por Valor",    ativo: _cgraf.classificacao ?? true },
    { img: imgDom,   titulo: "DOMINIO DE CONTRATACAO — Distribuicao por Valor",     ativo: _cgraf.dominio ?? true       },
    { img: imgPrior, titulo: "GRAU DE PRIORIDADE — Distribuicao por Valor",         ativo: _cgraf.prioridade ?? true    },
    { img: imgMes,   titulo: "CRONOGRAMA MENSAL — Distribuicao por Valor",          ativo: _cgraf.cronograma ?? true    },
  ]

  let _grafIdx = 0
  for (const gc of _grafConfig) {
    if (!gc.ativo || !gc.img) continue
    _grafIdx++
    _prog(40 + _grafIdx * 8, `Inserindo grafico ${_grafIdx}...`)
    await _yield()
    doc.addPage(); _pagAtual++
    pdfCabecalho(doc, titulo + " — Graficos", _pagAtual, W, totalPags)
    pdfRodape(doc, W, H)
    // Título da seção
    pdfSecaoTitulo(doc, gc.titulo, MARGIN, Y_START)
    // Gráfico ocupa toda a largura útil com proporção preservada (canvas 1200×560 → ~2.14:1)
    const imgAspect = 1200 / 560
    const imgH = Math.min(GIMG_H, GIMG_W / imgAspect)
    const imgY = Y_START + 7
    // Centraliza verticalmente na área disponível
    doc.addImage(gc.img, "PNG", MARGIN, imgY, GIMG_W, imgH, undefined, "NONE")
  }

  /* ══════════════════════════════════════════════════
     Tabelas analíticas — páginas seguintes
  ══════════════════════════════════════════════════ */
  doc.addPage(); _pagAtual++
  pdfCabecalho(doc, titulo + " — Resumo Analitico", _pagAtual, W, totalPags)
  pdfRodape(doc, W, H)

  let y = Y_START
  let paginaAnalitica = _pagAtual

  const _novaSecaoAnalitica = (label) => {
    if (y > Y_FOOT - 40) {
      doc.addPage(); paginaAnalitica++
      pdfCabecalho(doc, titulo + " — Resumo Analitico", paginaAnalitica, W, totalPags)
      pdfRodape(doc, W, H)
      y = Y_START
    }
    pdfSecaoTitulo(doc, label, MARGIN, y)
    y += 4
  }

  if (_ctbl.tblClassif ?? true) {
    _novaSecaoAnalitica("CLASSIFICACAO DE CONTRATACOES")
    doc.autoTable({
      startY: y,
      head: [["N.", "Classificacao", "Contratacoes", "Valor Total", "% do Total"]],
      body: Object.entries(classif).sort((a,b)=>b[1]-a[1]).map(([cla,v],i)=>[
        String(i+1), cla,
        String((dataSet.filter(r=>(norm(r[COL.CLASSIFICACAO])||"NAO DEFINIDO")===cla)).length),
        formatBRL(v),
        totalGeral > 0 ? ((v/totalGeral)*100).toFixed(2)+"%" : "—"
      ]),
      foot: [["", "TOTAL", String(dataSet.length), formatBRL(totalGeral), "100%"]],
      styles:      { fontSize:7.5, cellPadding:2.5, font:"helvetica", lineColor:[220,225,235], lineWidth:0.2 },
      headStyles:  { fillColor:[30,48,110], textColor:255, fontStyle:"bold", halign:"left" },
      footStyles:  { fillColor:[240,244,252], textColor:[30,48,110], fontStyle:"bold" },
      alternateRowStyles: { fillColor:[248,250,255] },
      margin:      { left:MARGIN, right:MARGIN },
      didParseCell: d => {
        if (d.section==="body" && d.column.index >= 2) d.cell.styles.halign = "right"
        if (d.section==="foot" && d.column.index >= 2) d.cell.styles.halign = "right"
      }
    })
    y = doc.lastAutoTable.finalY + 8
  }

  if (_ctbl.tblDominio ?? true) {
    _novaSecaoAnalitica("CONTRATACOES POR DOMINIO")
    doc.autoTable({
      startY: y,
      head: [["Dominio", "Contratacoes", "Valor Total", "% do Total"]],
      body: Object.entries(dominio).sort((a,b)=>b[1]-a[1]).map(([dom,v])=>[
        dom,
        String((dataSet.filter(r=>(norm(r[COL.DOMINIO])||"NAO DEFINIDO")===dom)).length),
        formatBRL(v),
        totalGeral > 0 ? ((v/totalGeral)*100).toFixed(2)+"%" : "—"
      ]),
      styles:      { fontSize:7.5, cellPadding:2.5, font:"helvetica", lineColor:[220,225,235], lineWidth:0.2 },
      headStyles:  { fillColor:[5,150,105], textColor:255, fontStyle:"bold" },
      alternateRowStyles: { fillColor:[245,255,250] },
      margin:      { left:MARGIN, right:MARGIN },
      didParseCell: d => {
        if (d.section==="body" && d.column.index >= 1) d.cell.styles.halign = "right"
      }
    })
    y = doc.lastAutoTable.finalY + 8
  }

  if (_ctbl.tblMeses ?? true) {
    _novaSecaoAnalitica("CONTRATACOES POR PERIODO")
    const mapaQtdMes = {}
    dataSet.forEach(r => {
      const dt = normData(r[COL.DATA])
      mapaQtdMes[dt] = (mapaQtdMes[dt] || 0) + 1
    })
    const rowsMes = [
      ...Object.entries(mes),
      ...( dataSet.filter(r=>normData(r[COL.DATA])==="ANUAL").length
        ? [["ANUAL", dataSet.filter(r=>normData(r[COL.DATA])==="ANUAL").reduce((s,r)=>s+getValor(r),0)]]
        : [] )
    ].filter(([k])=>k).sort((a,b)=>{
      const pa=/^\d{2}\/\d{4}$/.test(a[0]),pb=/^\d{2}\/\d{4}$/.test(b[0])
      if(pa&&pb){const[ma,ya]=a[0].split("/").map(Number),[mb,yb]=b[0].split("/").map(Number);return ya!==yb?ya-yb:ma-mb}
      return pa?-1:pb?1:0
    })
    doc.autoTable({
      startY: y,
      head: [["Periodo", "Contratacoes", "Valor Total", "% do Total"]],
      body: rowsMes.map(([dt,v]) => [
        dt, String(mapaQtdMes[dt]||0), formatBRL(v),
        totalGeral > 0 ? ((v/totalGeral)*100).toFixed(2)+"%" : "—"
      ]),
      styles:      { fontSize:7.5, cellPadding:2.5, font:"helvetica", lineColor:[220,225,235], lineWidth:0.2 },
      headStyles:  { fillColor:[180,83,9], textColor:255, fontStyle:"bold" },
      alternateRowStyles: { fillColor:[255,250,240] },
      margin:      { left:MARGIN, right:MARGIN },
      didParseCell: d => {
        if (d.section==="body" && d.column.index >= 1) d.cell.styles.halign = "right"
      }
    })
    y = doc.lastAutoTable.finalY + 8
  }

  _prog(75, "Tabelas analiticas concluidas...")
  await _yield()

  /* ══════════════════════════════════════════════════
     PÁGINAS 3+ — Listagem completa de itens
  ══════════════════════════════════════════════════ */
  doc.addPage()
  let paginaItens = paginaAnalitica + 1
  pdfCabecalho(doc, titulo + " — Listagem de Itens", paginaItens, W, totalPags)
  pdfRodape(doc, W, H)

  /* Definição de colunas */
  const _colDefs = [
    ["local",      "LOCAL",         r => norm(r[COL.LOCAL]),                            18, "left"  ],
    ["seq",        "SEQ.",          r => String(r[COL.SEQUENCIAL] || ""),               10, "center"],
    ["codigo",     "CODIGO",        r => String(r[COL.CODIGO] || ""),                   14, "center"],
    ["produto",    "PRODUTO",       r => norm(r[COL.PRODUTO]),                          44, "left"  ],
    ["unidade",    "UN.",           r => norm(r[COL.UNIDADE]),                           8, "center"],
    ["classif",    "CLASSIFICACAO", r => norm(r[COL.CLASSIFICACAO]),                    30, "left"  ],
    ["dominio2",   "DOMINIO",       r => norm(r[COL.DOMINIO]),                          18, "center"],
    ["qtd",        "QTD",           r => String(r[COL.QUANTIDADE] || ""),                8, "center"],
    ["vlUnit",     "VL. UNIT.",     r => formatBRL(parseFloat(r[COL.VALOR_UNIT]) || 0), 22, "right" ],
    ["vlTotal",    "VL. TOTAL",     r => formatBRL(getValor(r)),                        24, "right" ],
    ["data",       "DATA",          r => normData(r[COL.DATA]),                         14, "center"],
    ["prioridade", "PRIORIDADE",    r => normPrioridade(r[COL.PRIORIDADE]),             16, "center"],
    ["protocolo",  "PROTOCOLO",     r => String(r[COL.ID_PROTO] || ""),                14, "center"],
    ["dfd",        "DFD",           r => String(r[COL.DFD] || ""),                     14, "center"],
  ]
  const _colAtivas = _colDefs.filter(([k]) => _ccol[k] ?? (k !== "protocolo" && k !== "dfd"))
  const _totalW    = _colAtivas.reduce((s,[,,,w]) => s + w, 0)
  const _wDisp     = W - MARGIN * 2  // 297 - 24 = 273mm
  const _scale     = _wDisp / _totalW
  const _colStyles = {}
  _colAtivas.forEach(([,,,w,h], i) => {
    _colStyles[i] = { cellWidth: Math.floor(w * _scale), halign: h }
  })

  _prog(82, "Montando listagem de itens...")
  await _yield()

  doc.autoTable({
    startY:        Y_START,
    head:          [_colAtivas.map(([,label]) => label)],
    body:          dataSet.map(r => _colAtivas.map(([,,fn]) => fn(r))),
    foot:          [_colAtivas.map(([,label]) => {
      if (label === "VL. TOTAL") return formatBRL(totalGeral)
      if (label === "VL. UNIT.") return "TOTAL"
      return ""
    })],
    styles:        { fontSize:6.5, cellPadding:1.8, overflow:"ellipsize",
                     font:"helvetica", lineColor:[225,230,240], lineWidth:0.15 },
    headStyles:    { fillColor:[30,48,110], textColor:255, fontStyle:"bold",
                     fontSize:6, cellPadding:2 },
    footStyles:    { fillColor:[232,238,252], textColor:[30,48,110], fontStyle:"bold" },
    alternateRowStyles: { fillColor:[248,250,255] },
    columnStyles:  _colStyles,
    margin:        { left:MARGIN, right:MARGIN, bottom:12 },
    showHead:      "everyPage",   // repete cabeçalho em todas as páginas
    showFoot:      "lastPage",    // rodapé de tabela só na última
    didDrawPage:   (data) => {
      if (data.pageNumber > 1) {
        paginaItens++
        pdfCabecalho(doc, titulo + " — Listagem de Itens", paginaItens, W, totalPags)
        pdfRodape(doc, W, H)
      }
    }
  })

  _prog(97, "Finalizando documento...")
  await _yield()
  return doc
}

/* =====================================================
SEÇÃO 17B — PDF GERAL — PLANO DE CONTRATAÇÕES ANUAL
Gera documento fiel ao modelo oficial (capa, expediente,
sumário, apresentação com tabela, objetivos, detalhamento)
===================================================== */

function numExtenso(v) {
  /* Converte valor BRL para extenso simplificado */
  const n = Math.round(v)
  if (n === 0) return "zero reais"
  const bi = Math.floor(n / 1e9), mi = Math.floor((n % 1e9) / 1e6)
  const mi2 = Math.floor((n % 1e6) / 1e3), uni = n % 1e3
  const cents = Math.round((v - Math.floor(v)) * 100)
  let s = ""
  if (bi) s += bi + (bi === 1 ? " bilhão" : " bilhões") + " "
  if (mi) s += mi + (mi === 1 ? " milhão" : " milhões") + " "
  if (mi2) s += mi2 + " mil "
  if (uni) s += uni + " "
  s = s.trim() + " reais"
  if (cents) s += " e " + cents + " centavos"
  return s.charAt(0).toUpperCase() + s.slice(1)
}

/* ══════════════════════════════════════════════════════════════
   MÓDULO DE PROGRESSO — componente único reutilizado por todos os
   banners (boot, sync, exportar PDF, gerar relatório).
   ══════════════════════════════════════════════════════════════ */

/**
 * Configura e abre o banner de progresso.
 * @param {string} modo    - "boot-mode" | "pdf-mode" | "report-mode" | ""
 * @param {string} titulo  - Título exibido no banner
 */
function _progressConfigurar(modo, titulo) {
  const overlay = document.getElementById("pdfProgressOverlay")
  const icon    = document.getElementById("pdfProgressIcon")
  const titleEl = document.getElementById("pdfProgressTitle")

  // Remove todos os modos anteriores antes de aplicar o novo
  if (overlay) overlay.classList.remove("boot-mode", "pdf-mode", "report-mode")
  if (modo && overlay) overlay.classList.add(modo)

  // Ícone de fallback por modo (só visível quando não há animação SVG)
  const _icones = { "boot-mode": "", "pdf-mode": "", "report-mode": "" }
  if (icon) icon.textContent = _icones[modo] || ''   // ícone gerenciado pelo CSS de cada modo
  if (titleEl && titulo) titleEl.textContent = titulo
}

function _pdfProgressAbrir() {
  document.getElementById("pdfProgressOverlay").classList.add("ativo")
  _pdfProgressSet(0, "Iniciando...")
}

function _pdfProgressFechar() {
  document.getElementById("pdfProgressOverlay").classList.remove("ativo")
  // Reseta para estado neutro após fechar
  setTimeout(() => {
    const overlay = document.getElementById("pdfProgressOverlay")
    if (overlay) overlay.classList.remove("boot-mode", "pdf-mode", "report-mode")
    const icon  = document.getElementById("pdfProgressIcon")
    const title = document.getElementById("pdfProgressTitle")
    if (icon)  icon.innerHTML  = '<i data-lucide="file-text" style="width:16px;height:16px;flex-shrink:0;"></i>'
    if (title) title.textContent = "Gerando PDF Oficial..."
    _pdfProgressSet(0, "")
  }, 300)
}

/**
 * Atualiza barra de progresso, porcentagem e mensagem de etapa.
 * A barra faz transição CSS suave (0.45s); a % fica verde ao atingir 100.
 * @param {number} pct   - Porcentagem (0–100)
 * @param {string} step  - Mensagem de etapa (opcional)
 */
function _pdfProgressSet(pct, step) {
  const bar  = document.getElementById("pdfProgressBar")
  const pctEl = document.getElementById("pdfProgressPct")
  const val  = Math.min(100, Math.max(0, Math.round(pct)))

  if (bar)   bar.style.width     = val + "%"
  if (pctEl) pctEl.textContent   = val + "%"
  if (pctEl) pctEl.classList.toggle("completo", val >= 100)
  if (step)  {
    const stepEl = document.getElementById("pdfProgressStep")
    if (stepEl) stepEl.textContent = step
  }
}


/* ── Reinicia a animação PDF para cada exportação ────────────── */
function _pdfAnimReiniciar() {
  const anim = document.getElementById("pdfAnim")
  if (!anim) return
  // Clona e substitui para reiniciar todas as animations CSS
  const clone = anim.cloneNode(true)
  anim.parentNode.replaceChild(clone, anim)
}

async function exportarPDF() {
  if (dados.length === 0) { mostrarToast("Carregue uma planilha antes de exportar.", "warn"); return }
  // Ativa modo PDF — mostra animação de geração
  _progressConfigurar("pdf-mode", "Gerando PDF Oficial...")
  _pdfAnimReiniciar()
  _pdfProgressAbrir()
  _pdfProgressSet(2, "Carregando configurações do Drive...")

  /* ── Sincroniza configs do PCA_PDF_CONFIG antes de gerar ── */
  try {
    if (PDF_CFG_SHEET_ID) {
      const cfgDrive = await _lerPdfCfgDaSheet(PDF_CFG_SHEET_ID)
      if (cfgDrive) {
        pdfCfg = { ...JSON.parse(JSON.stringify(PDF_CFG_DEFAULTS)), ...cfgDrive }
        localStorage.setItem(LS_PDF_CFG, JSON.stringify(pdfCfg))
      }
    } else {
      const id = await _buscarPdfCfgNaPasta()
      if (id) {
        PDF_CFG_SHEET_ID = id
        localStorage.setItem(LS_PDF_CFG_SHEET_ID, id)
        const cfgDrive = await _lerPdfCfgDaSheet(id)
        if (cfgDrive) {
          pdfCfg = { ...JSON.parse(JSON.stringify(PDF_CFG_DEFAULTS)), ...cfgDrive }
          localStorage.setItem(LS_PDF_CFG, JSON.stringify(pdfCfg))
        }
      }
    }
  } catch(eCfg) {
    console.warn("[PDF] Usando config local — falha ao ler Drive:", eCfg.message)
  }

  try {
    const { jsPDF } = window.jspdf
    await new Promise(r=>setTimeout(r,50))
    _pdfProgressSet(5, "Criando documento...")
    const doc = new jsPDF({ orientation:"portrait", unit:"mm", format:"a4" })
    const W = 210, H = 297
    const ML = 20, MR = 20, MT = 25  /* margens */
    const TW = W - ML - MR

    /* ── Cores institucionais ── */
    const AZUL  = [0, 82, 154]
    const CINZA = [90, 90, 90]
    const ESCURO= [30, 30, 30]
    const BRANCO= [255,255,255]

    /* ══════════════════════════════════════════════════
       CAPA
    ══════════════════════════════════════════════════ */
    /* Faixa azul superior */
    doc.setFillColor(...AZUL)
    doc.rect(0, 0, W, 55, "F")

    /* Logo — usando texto estilizado se logo não disponível */
    doc.setTextColor(...BRANCO)
    doc.setFont("helvetica","bold")
    doc.setFontSize(11)
    doc.text("PREFEITURA MUNICIPAL DE " + (getPdfCfg().municipio || "RIO VERDE").toUpperCase(), W/2, 20, { align:"center" })
    doc.setFontSize(8); doc.setFont("helvetica","normal")
    doc.text(getPdfCfg().estado || "Estado de Goiás", W/2, 27, { align:"center" })

    /* Linha decorativa */
    doc.setDrawColor(255,200,0); doc.setLineWidth(1)
    doc.line(ML, 36, W - MR, 36)

    doc.setFont("helvetica","bold"); doc.setFontSize(9)
    doc.text((getPdfCfg().secretaria || "SECRETARIA MUNICIPAL DE PLANEJAMENTO E GESTÃO").toUpperCase(), W/2, 44, { align:"center" })
    doc.setFont("helvetica","normal"); doc.setFontSize(7)
    doc.text(getPdfCfg().setor || "Setor de Planejamento e Contratações", W/2, 50, { align:"center" })

    /* Título central */
    doc.setTextColor(...AZUL)
    doc.setFont("helvetica","bold"); doc.setFontSize(22)
    doc.text("PLANO DE CONTRATAÇÕES", W/2, 110, { align:"center" })
    doc.setFontSize(26)
    doc.text("ANUAL", W/2, 125, { align:"center" })

    /* Linha separadora */
    doc.setDrawColor(...AZUL); doc.setLineWidth(0.5)
    doc.line(ML + 30, 133, W - MR - 30, 133)

    /* Ano */
    doc.setTextColor(...AZUL); doc.setFontSize(32); doc.setFont("helvetica","bold")
    doc.text(getPdfCfg().ano || "2026", W/2, 152, { align:"center" })

    /* Subtítulo */
    doc.setFontSize(10); doc.setFont("helvetica","normal"); doc.setTextColor(...CINZA)
    doc.text(getPdfCfg().baseLegal || "Lei Federal nº 14.133/2021 | Decreto Municipal nº 3.160/2025", W/2, 162, { align:"center" })

    /* Faixa azul inferior */
    doc.setFillColor(...AZUL)
    doc.rect(0, H - 40, W, 40, "F")
    doc.setTextColor(...BRANCO); doc.setFont("helvetica","bold"); doc.setFontSize(9)
    doc.text("Rio Verde — Goiás", W/2, H - 24, { align:"center" })
    doc.setFont("helvetica","normal"); doc.setFontSize(8)
    doc.text("Exercício 2026", W/2, H - 15, { align:"center" })

    _pdfProgressSet(15, "Capa finalizada...")
    await new Promise(r=>setTimeout(r,0))

    /* ══════════════════════════════════════════════════
       PÁG 2 — EXPEDIENTE (Gestores)
    ══════════════════════════════════════════════════ */
    doc.addPage()
    _pcaCabFolha(doc, W, H, AZUL)

    doc.setFillColor(...AZUL); doc.rect(ML, MT, TW, 10, "F")
    doc.setTextColor(...BRANCO); doc.setFont("helvetica","bold"); doc.setFontSize(10)
    doc.text("EXPEDIENTE", ML + TW/2, MT + 6.5, { align:"center" })

    let y = MT + 16
    // Gestores configuráveis
    const _gestoresRaw = getPdfCfg().gestores || ""
    const gestores = _gestoresRaw.split("\n").map(l => l.trim()).filter(Boolean).map(l => {
      const [nome, ...cargo] = l.split("|").map(s => s.trim()); return [nome, cargo.join("|")]
    })
    gestores.forEach(([nome, cargo], i) => {
      if (y > H - 20) { doc.addPage(); _pcaCabFolha(doc, W, H, AZUL); y = MT }
      if (i % 2 === 0) { doc.setFillColor(248,249,252); doc.rect(ML, y - 3, TW, 10, "F") }
      doc.setFont("helvetica","bold"); doc.setFontSize(9); doc.setTextColor(...ESCURO)
      doc.text(nome, ML + 4, y + 3)
      doc.setFont("helvetica","normal"); doc.setFontSize(8); doc.setTextColor(...CINZA)
      doc.text(cargo, ML + 4, y + 8)
      y += 13
    })

    _pdfProgressSet(28, "Expediente concluído...")
    await new Promise(r=>setTimeout(r,0))

    /* ══════════════════════════════════════════════════
       PÁG 3 — APRESENTAÇÃO + TABELA DE CLASSIFICAÇÕES
    ══════════════════════════════════════════════════ */
    /* ── Dados compartilhados entre Apresentação, Nota Financeira e Objetivos ── */
    const classif = {}, totalGeral_ref = { v: 0 }
    const qtdPorClass = {}
    dados.forEach(r => {
      const v   = getValor(r)
      const cla = norm(r[COL.CLASSIFICACAO]) || "NÃO DEFINIDO"
      classif[cla]     = (classif[cla] || 0) + v
      qtdPorClass[cla] = (qtdPorClass[cla] || 0) + 1
      totalGeral_ref.v += v
    })
    const totalGeral = totalGeral_ref.v
    const totalItens = dados.length
    const classifOrd = Object.entries(classif).sort((a,b) => b[1]-a[1])
    const _cfgTxt = getPdfCfg().textos || {}
    const _cfgAno = getPdfCfg().ano || "2026"

    if (getPdfCfg().secoes?.apresentacao ?? true) {
    doc.addPage()
    _pcaCabFolha(doc, W, H, AZUL)

    doc.setFillColor(...AZUL); doc.rect(ML, MT, TW, 10, "F")
    doc.setTextColor(...BRANCO); doc.setFont("helvetica","bold"); doc.setFontSize(10)
    doc.text("1  APRESENTAÇÃO", ML + 4, MT + 6.5)

    y = MT + 16
    const texto1 = _cfgTxt.p1 || `A Prefeitura Municipal de Rio Verde, conforme o que dispõe a Lei Federal nº 14.133, de 01 de abril de 2021, e o Decreto Municipal nº 3.160/2025, que regulamenta o Plano de Contratações Anual (PCA) no âmbito do município, torna público o presente Plano a ser executado no exercício de 2026.`
    const texto2 = (_cfgTxt.p2 || "O documento reúne {TOTAL_CLASSES} classes de objetos, de interesse da administração municipal, englobando as novas contratações, cuja execução está prevista até o encerramento do exercício de {ANO}.").replace("{TOTAL_CLASSES}", classifOrd.length).replace("{ANO}", _cfgAno)
    const texto3 = _cfgTxt.p3 || `As contratações aqui relacionadas abrangem uma ampla gama de demandas, compreendendo: aquisição de materiais de consumo, contratação de serviços comuns junto a pessoas físicas e jurídicas, serviços técnicos especializados (incluindo assessorias e consultorias técnicas e jurídicas), soluções em tecnologia da informação, aquisição de bens destinados à distribuição gratuita, bem como obras e serviços de engenharia, entre outras modalidades.`
    const texto4 = _cfgTxt.p4 || `Dessa forma, o Plano de Contratações Anual de Rio Verde representa um instrumento de planejamento estratégico que visa garantir maior eficiência, transparência e racionalidade na aplicação dos recursos públicos, conforme detalhamento das despesas apresentadas a seguir.`

    ;[texto1, texto2, texto3, texto4].forEach(t => {
      const lines = doc.splitTextToSize(t, TW)
      doc.setFont("helvetica","normal"); doc.setFontSize(9); doc.setTextColor(...ESCURO)
      doc.text(lines, ML, y)
      y += lines.length * 5 + 4
    })

    y += 4
    /* Tabela de Classificações */
    doc.autoTable({
      startY: y,
      head: [["N°","Classificação","Qtd.","Valor Total","% Total"]],
      body: classifOrd.map(([cla,v], i) => [
        i+1,
        cla,
        (qtdPorClass[cla]||0).toLocaleString("pt-BR"),
        formatBRL(v),
        totalGeral > 0 ? ((v/totalGeral)*100).toFixed(2)+"%" : "—"
      ]),
      foot: [["","TOTAL", totalItens.toLocaleString("pt-BR"), formatBRL(totalGeral), "100,00%"]],
      styles:     { fontSize: 8, cellPadding: 2.5, overflow:"linebreak" },
      headStyles: { fillColor: AZUL, textColor: 255, fontStyle:"bold" },
      footStyles: { fillColor: [232,242,255], textColor: AZUL, fontStyle:"bold" },
      columnStyles: {
        0: { cellWidth: 10, halign:"center" },
        1: { overflow: "linebreak" },
        2: { cellWidth: 22, halign:"right" },
        3: { cellWidth: 42, halign:"right" },
        4: { cellWidth: 22, halign:"right" },
      },
      margin: { left: ML, right: MR },
      tableWidth: TW,
      didParseCell: d => {
        if (d.section==="foot") {
          d.cell.styles.fontStyle = "bold"
          d.cell.styles.fillColor = [232,242,255]
        }
      },
      didDrawPage: () => { _pcaCabFolha(doc, W, H, AZUL) }
    })

    } // fim if apresentacao
    _pdfProgressSet(45, "Apresentação e classificações...")
    await new Promise(r=>setTimeout(r,0))

    /* ══════════════════════════════════════════════════
       PÁG NOTA FINANCEIRA — texto narrativo principal
    ══════════════════════════════════════════════════ */
    if (getPdfCfg().secoes?.notaFinanceira ?? true) {
    doc.addPage()
    _pcaCabFolha(doc, W, H, AZUL)

    doc.setFillColor(...AZUL); doc.rect(ML, MT, TW, 10, "F")
    doc.setTextColor(...BRANCO); doc.setFont("helvetica","bold"); doc.setFontSize(10)
    doc.text("1.2  NOTA DE CONSOLIDAÇÃO FINANCEIRA DO PCA", ML + 4, MT + 6.5)

    y = MT + 16
    const introNota = `Conforme demonstrado nas informações apresentadas, o Plano de Contratações Anual (PCA) do Município de Rio Verde totaliza ${formatBRL(totalGeral)} (${numExtenso(totalGeral)}).`
    const linesIntro = doc.splitTextToSize(introNota, TW)
    doc.setFont("helvetica","normal"); doc.setFontSize(9); doc.setTextColor(...ESCURO)
    doc.text(linesIntro, ML, y); y += linesIntro.length * 5 + 6
    doc.setFont("helvetica","bold"); doc.text("Deste total:", ML, y); y += 7

    /* Bullets narrativos — todas as classificações */
    classifOrd.forEach(([cla,v]) => {
      const pct = ((v/totalGeral)*100).toFixed(2)
      const bullet = `•  ${formatBRL(v)} (${pct}%) — ${cla}`
      const lines = doc.splitTextToSize(bullet, TW - 8)
      if (y + lines.length * 5.5 > H - 20) {
        doc.addPage(); _pcaCabFolha(doc, W, H, AZUL); y = MT + 6
      }
      doc.setFont("helvetica","normal"); doc.setFontSize(9); doc.setTextColor(...ESCURO)
      doc.text(lines, ML + 4, y); y += lines.length * 5.5 + 1.5
    })

    } // fim if notaFinanceira
    _pdfProgressSet(60, "Nota financeira...")
    await new Promise(r=>setTimeout(r,0))

    /* ══════════════════════════════════════════════════
       PÁG OBJETIVOS
    ══════════════════════════════════════════════════ */
    if (getPdfCfg().secoes?.objetivos ?? true) {
    doc.addPage()
    _pcaCabFolha(doc, W, H, AZUL)

    doc.setFillColor(...AZUL); doc.rect(ML, MT, TW, 10, "F")
    doc.setTextColor(...BRANCO); doc.setFont("helvetica","bold"); doc.setFontSize(10)
    doc.text("2  OBJETIVOS", ML + 4, MT + 6.5)

    y = MT + 16
    const objTexto = (_cfgTxt.objIntro || `A elaboração do Plano de Contratações Anual (PCA) tem por finalidade consolidar e organizar as demandas que a Prefeitura Municipal de Rio Verde e as unidades da administração direta e indireta pretendem contratar no exercício de 2026, em conformidade com o disposto no art. 18 da Lei Federal nº 14.133/2021 e regulamentado pelo Decreto Municipal nº 3.160, de 12 de agosto de 2025.`)
    const linesObj = doc.splitTextToSize(objTexto, TW)
    doc.setFont("helvetica","normal"); doc.setFontSize(9); doc.setTextColor(...ESCURO)
    doc.text(linesObj, ML, y); y += linesObj.length * 5 + 6

    const objetivos = [
      "Racionalizar as contratações das unidades administrativas sob sua competência, por meio da promoção de contratações centralizadas e compartilhadas, garantindo economia de escala, padronização de bens e serviços e redução de custos operacionais e processuais;",
      "Assegurar o alinhamento das contratações com o planejamento estratégico municipal e com os instrumentos de governança e planejamento, como o PPA, a LDO e a LOA;",
      "Subsidiar a elaboração das leis orçamentárias, permitindo maior previsibilidade e controle das despesas públicas;",
      "Prevenir o fracionamento indevido de despesas, assegurando o cumprimento dos princípios da economicidade e da eficiência;",
      "Sinalizar antecipadamente ao mercado fornecedor as intenções de contratação do Município, ampliando o diálogo competitivo e incentivando a participação de potenciais fornecedores;",
      "Promover a gestão de riscos associada às contratações previstas, contribuindo para a mitigação de eventuais falhas no planejamento e na execução dos contratos.",
    ]

    objetivos.forEach((obj, i) => {
      const lines = doc.splitTextToSize(`${i+1}. ${obj}`, TW - 6)
      if (y + lines.length*5 > H - 25) { doc.addPage(); _pcaCabFolha(doc, W, H, AZUL); y = MT }
      doc.setFont("helvetica","normal"); doc.setFontSize(9); doc.setTextColor(...ESCURO)
      doc.text(lines, ML + 6, y); y += lines.length * 5 + 4
    })

    } // fim if objetivos
    _pdfProgressSet(72, "Objetivos...")
    await new Promise(r=>setTimeout(r,0))

    /* ══════════════════════════════════════════════════
       DETALHAMENTO — landscape — inserido no mesmo doc
       Técnica: gerar doc2 landscape separado, depois
       mesclar via pdf-lib em arquivo único final.
    ══════════════════════════════════════════════════ */
    let doc2 = null
    if (getPdfCfg().secoes?.detalhamento ?? true) {
    _pdfProgressSet(75, "Gerando detalhamento (landscape)...")
    await new Promise(r => setTimeout(r, 0))

    doc2 = new jsPDF({ orientation:"landscape", unit:"mm", format:"a4" })
    const W2   = doc2.internal.pageSize.getWidth()    /* 297mm */
    const H2   = doc2.internal.pageSize.getHeight()   /* 210mm */
    const ML2  = 15, MR2 = 15
    const TW2  = W2 - ML2 - MR2                       /* 267mm */

    /* Cabeçalho da primeira página landscape */
    _pcaCabFolha(doc2, W2, H2, AZUL)
    doc2.setFillColor(...AZUL)
    doc2.rect(0, MT - 2, W2, 13, "F")
    doc2.setTextColor(...BRANCO)
    doc2.setFont("helvetica","bold")
    doc2.setFontSize(11)
    doc2.text("3  DETALHAMENTO DE DEMANDA", W2 / 2, MT + 5.5, { align:"center" })

    /* Dados completos — colunas filtradas por config */
    const _det_colDefs = [
      ["local",      "LOCAL",                r => norm(r[COL.LOCAL]),                             5, "center"],
      ["seq",        "SEQUENCIAL",           r => r[COL.SEQUENCIAL] || "",                        4, "center"],
      ["codigo",     "CÓDIGO",               r => r[COL.CODIGO]     || "",                        6, "center"],
      ["produto",    "PRODUTO",              r => norm(r[COL.PRODUTO]),                          18, "left"  ],
      ["unidade",    "UNIDADE DE MEDIDA",    r => norm(r[COL.UNIDADE]),                           5, "center"],
      ["classif",    "CLASSIFICAÇÃO",        r => norm(r[COL.CLASSIFICACAO]),                    13, "center"],
      ["dominio2",   "DOMÍNIO",              r => norm(r[COL.DOMINIO]),                           7, "center"],
      ["qtd",        "QUANTIDADE",           r => r[COL.QUANTIDADE] || "",                        4, "center"],
      ["vlUnit",     "VALOR UNITÁRIO",       r => formatBRL(parseFloat(r[COL.VALOR_UNIT]) || 0),  8, "right" ],
      ["vlTotal",    "VALOR TOTAL",          r => formatBRL(getValor(r)),                         9, "right" ],
      ["data",       "DATA PARA CONTRATAÇÃO",r => normData(r[COL.DATA]),                          6, "center"],
      ["prioridade", "PRIORIDADE",           r => normPrioridade(r[COL.PRIORIDADE]),              6, "center"],
      ["protocolo",  "PROTOCOLO",            r => r[COL.ID_PROTO] || "",                          5, "center"],
      ["dfd",        "DFD",                  r => r[COL.DFD]      || "",                          5, "center"],
    ]
    const _cfg2     = getPdfCfg()
    const _ccol2    = _cfg2.colunas || {}
    const _detAtiv  = _det_colDefs.filter(([k]) => _ccol2[k] ?? (k !== "protocolo" && k !== "dfd"))
    const _pwSum    = _detAtiv.reduce((s,[,,,w]) => s + w, 0)
    const _cw2      = _detAtiv.map(([,,,w]) => Math.floor(w / _pwSum * TW2))
    _cw2[_cw2.length-1] += TW2 - _cw2.reduce((s,v)=>s+v, 0) /* ajuste último */

    const allRows   = dados.map(r => _detAtiv.map(([,,fn]) => fn(r)))
    const colConfig2 = Object.fromEntries(_detAtiv.map(([k,label,fn,w,h], i) => [i, {
      cellWidth: _cw2[i], halign: h, valign: "middle",
      overflow: (label === "PRODUTO" || label === "CLASSIFICAÇÃO") ? "linebreak" : "ellipsize"
    }]))

    const CHUNK       = 400
    const totalChunks = Math.ceil(allRows.length / CHUNK)
    let   startY2     = MT + 14
    let   isFirst2    = true

    for (let ci = 0; ci < totalChunks; ci++) {
      const slice  = allRows.slice(ci * CHUNK, (ci + 1) * CHUNK)
      const isLast = ci === totalChunks - 1
      const pct    = 75 + ((ci + 1) / totalChunks) * 18
      _pdfProgressSet(pct, `Detalhamento ${Math.min((ci+1)*CHUNK, allRows.length)} / ${allRows.length} itens...`)

      doc2.autoTable({
        startY:   startY2,
        head: isFirst2 ? [_detAtiv.map(([,label]) => label)] : undefined,
        body:     slice,
        foot:     isLast ? [_detAtiv.map(([k,label]) => label==="VALOR TOTAL" ? formatBRL(totalGeral) : label==="VALOR UNITÁRIO" ? "TOTAL" : "")] : undefined,
        showHead: isFirst2 ? "firstPage" : "never",
        showFoot: isLast   ? "lastPage"  : "never",
        styles:      { fontSize: 7, cellPadding: 2, overflow:"linebreak", valign:"middle" },
        headStyles:  { fillColor:[15,22,40], textColor:255, fontStyle:"bold",
                       fontSize:6.5, halign:"center", valign:"middle" },
        footStyles:  { fillColor:[232,242,255], textColor:AZUL, fontStyle:"bold", valign:"middle" },
        columnStyles: colConfig2,
        tableWidth:   TW2,
        margin:       { left: ML2, right: MR2 },
        didDrawPage:  (d) => { if (d.pageNumber > 1) _pcaCabFolha(doc2, W2, H2, AZUL) }
      })

      startY2  = doc2.lastAutoTable.finalY
      isFirst2 = false
      await new Promise(r => setTimeout(r, 0))
    }

    /* ── Numera páginas do doc2 ── */
    const totalPgs2 = doc2.internal.getNumberOfPages()
    for (let p = 1; p <= totalPgs2; p++) {
      doc2.setPage(p)
      doc2.setFont("helvetica","normal"); doc2.setFontSize(7); doc2.setTextColor(...CINZA)
      doc2.text(`Detalhamento — Pág. ${p}/${totalPgs2}`, W2 - MR2, H2 - 5, { align:"right" })
      doc2.text("Plano de Contratações Anual — Rio Verde/GO — 2026", ML2, H2 - 5)
      if (p % 20 === 0) await new Promise(r => setTimeout(r, 0))
    }

    _pdfProgressSet(94, "Numerando páginas da apresentação...")
    await new Promise(r => setTimeout(r, 0))

    /* ── Numera páginas do doc portrait ── */
    const totalPgsP = doc.internal.getNumberOfPages()
    for (let p = 1; p <= totalPgsP; p++) {
      doc.setPage(p)
      if (p === 1) continue
      doc.setFont("helvetica","normal"); doc.setFontSize(7); doc.setTextColor(...CINZA)
      doc.text(`Página ${p} de ${totalPgsP}`, W - MR, H - 6, { align:"right" })
      doc.text("Plano de Contratações Anual — Rio Verde/GO — 2026", ML, H - 6)
      if (p % 20 === 0) await new Promise(r => setTimeout(r, 0))
    }

    } // fim if detalhamento

    _pdfProgressSet(96, "Mesclando documentos em arquivo único...")
    await new Promise(r => setTimeout(r, 0))

    /* ── Mescla portrait + landscape em PDF único via pdf-lib ── */
    const { PDFDocument } = window.PDFLib
    const bytes1   = doc.output("arraybuffer")
    const pdfFinal = await PDFDocument.create()

    const pdf1 = await PDFDocument.load(bytes1)

    /* Copia todas as páginas do doc portrait */
    const pages1 = await pdfFinal.copyPages(pdf1, pdf1.getPageIndices())
    pages1.forEach(p => pdfFinal.addPage(p))
    await new Promise(r => setTimeout(r, 0))

    /* Copia páginas do detalhamento landscape (se gerado) */
    if (doc2) {
      const bytes2 = doc2.output("arraybuffer")
      const pdf2   = await PDFDocument.load(bytes2)
      const pages2 = await pdfFinal.copyPages(pdf2, pdf2.getPageIndices())
      pages2.forEach(p => pdfFinal.addPage(p))
      await new Promise(r => setTimeout(r, 0))
    }

    _pdfProgressSet(99, "Salvando PDF final...")
    await new Promise(r => setTimeout(r, 200))

    const finalBytes = await pdfFinal.save()
    const blob       = new Blob([finalBytes], { type:"application/pdf" })
    const url        = URL.createObjectURL(blob)
    const a          = document.createElement("a")
    a.href           = url
    a.download       = (getPdfCfg().nomeArquivo || "pca-rio-verde-2026.pdf")
    a.click()
    URL.revokeObjectURL(url)

    _pdfProgressSet(100, "Concluído!")
    await new Promise(r => setTimeout(r, 400))
    _pdfProgressFechar()
    mostrarToast("PDF completo exportado: Apresentação + Detalhamento de Demanda!")

  } catch(e) {
    mostrarToast("Erro ao gerar PDF.", "error"); console.error(e)
  } finally {
    _pdfProgressFechar()
    // _pdfProgressFechar já remove o modo pdf-mode e reseta o estado
  }
}

/* Cabeçalho padrão de cada folha interna */
function _pcaCabFolha(doc, W, H, AZUL) {
  doc.setFillColor(...AZUL); doc.rect(0, 0, W, 12, "F")
  doc.setTextColor(255,255,255); doc.setFont("helvetica","bold"); doc.setFontSize(7)
  doc.text("PREFEITURA MUNICIPAL DE RIO VERDE — PLANO DE CONTRATAÇÕES ANUAL 2026", W/2, 8, { align:"center" })
  doc.setDrawColor(255,200,0); doc.setLineWidth(0.5)
  doc.line(0, 12, W, 12)
}

/* =====================================================
SEÇÃO 18 — PDF POR LOCAL (modal + geração)
===================================================== */
function abrirModalPdfLocal() {
  if (dados.length === 0) { mostrarToast("Carregue uma planilha antes.", "warn"); return }

  const sel = document.getElementById("selectSecretaria")
  const locais = unicos(COL.LOCAL).sort()

  /* Reconstrói opções com sigla + nome completo (igual ao Filtrar por Local) */
  sel.innerHTML = `<option value="__todos__">Todas as secretarias</option>`
  locais.forEach(l => {
    const opt = document.createElement("option")
    opt.value = l
    opt.textContent = (typeof _localLabel === "function") ? _localLabel(l) : l
    sel.appendChild(opt)
  })

  document.getElementById("modalPdfLocal").classList.add("aberto")
}

function fecharModalPdfLocal() {
  document.getElementById("modalPdfLocal").classList.remove("aberto")
}

/* Gera relatório da secretaria selecionada (ou todas) */
async function gerarPdfPorLocal() {
  const sel   = document.getElementById("selectSecretaria")
  const valor = sel.value

  let dataSet, titulo, nomeArq
  if (valor === "__todos__") {
    dataSet = dados
    titulo  = "PCA - RIO VERDE — Todas as Secretarias"
    nomeArq = "pca-rio-verde-todas.pdf"
  } else {
    dataSet = dados.filter(r => norm(r[COL.LOCAL]) === valor)
    titulo  = `PCA - RIO VERDE — ${valor}`
    nomeArq = `pca-rio-verde-${valor.replace(/\s+/g, "-")}.pdf`
  }

  if (dataSet.length === 0) { mostrarToast("Nenhum item encontrado para esta secretaria.", "warn"); return }

  fecharModalPdfLocal()

  // ── Ativa banner de progresso com animação de relatório ──────────
  _progressConfigurar("report-mode", "Gerando Relatório...")
  // Reinicia animação do relatório clonando o nó (reset CSS animations)
  const reportAnim = document.getElementById("reportAnim")
  if (reportAnim) {
    const clone = reportAnim.cloneNode(true)
    reportAnim.parentNode.replaceChild(clone, reportAnim)
    if (window.lucide) lucide.createIcons({ nodes: [clone] })
  }
  _pdfProgressAbrir()
  _pdfProgressSet(5, "Preparando dados...")

  try {
    // Yield imediato para o banner renderizar antes de qualquer processamento
    await new Promise(r => setTimeout(r, 0))
    _pdfProgressSet(8, `Organizando ${dataSet.length} itens...`)
    await new Promise(r => setTimeout(r, 0))

    _pdfProgressSet(15, "Iniciando construção do documento...")
    await new Promise(r => setTimeout(r, 0))

    // Passa callback de progresso para construirPDF distribuir atualizações internamente
    const doc = await construirPDF(dataSet, titulo, (pct, msg) => {
      // construirPDF reporta 30–97%; mapeamos para 15–97% do banner
      _pdfProgressSet(15 + (pct * 0.82), msg)
    })

    _pdfProgressSet(98, "Salvando arquivo...")
    await new Promise(r => setTimeout(r, 0))
    doc.save(nomeArq)

    _pdfProgressSet(100, "Relatório gerado com sucesso!")
    await new Promise(r => setTimeout(r, 600))
    _pdfProgressFechar()
    mostrarToast("Relatório gerado com sucesso!")
  } catch(e) {
    _pdfProgressFechar()
    mostrarToast("Erro ao gerar relatório.", "erro")
    console.error(e)
  }
}

/* Fechar modal ao clicar fora */
document.getElementById("modalPdfLocal").addEventListener("click", e => {
  if (e.target === document.getElementById("modalPdfLocal")) fecharModalPdfLocal()
})

/* ══════════════════════════════════════════════════════════════
   MÓDULO EDITAR ITENS
   Busca, edita e salva itens no Google Sheets via Web App
   ══════════════════════════════════════════════════════════════ */
;(function() {
  const PG = 50  // itens por página
  let _itens = []   // cópia local de dados com índice de linha
  let _filtrados = []
  let _pagAtual = 0
  let _editIdx = null  // índice em _itens do item sendo editado

  /* Chamado ao abrir a seção */
  window._editOnOpen = function() {
    // Usa os dados do contexto do módulo (PCA selecionado), não o global
    const dadosModulo = window._moduloCtx?.editar?.dados || dados
    _itens = dadosModulo.map((r, i) => ({ ...r, __localIdx: i }))
    _editPopularFiltros()
    _editFiltrarInterno()
    _editRenderizar()
    _selIniciarBotoes()
  }

  let _ordemAsc = true    // true = crescente
  let _filtroErro = null  // null | 'semDfd' | 'semProto' | ...
  /* ══════════════════════════════════════════
     MÓDULO DE SELEÇÃO MÚLTIPLA
     - Set de __localIdx como fonte da verdade
     - Delegação de eventos (sem onclick inline)
     - Seleção por faixa de sequencial
  ══════════════════════════════════════════ */
  const _selecionados = new Set()  // __localIdx dos itens selecionados

  /* Atualiza o estado visual de uma linha específica, sem re-render global */
  function _selAtualizarLinha(localIdx) {
    const sel = _selecionados.has(localIdx)
    const tr  = document.getElementById(`edit-row-${localIdx}`)
    if (!tr) return
    const cb = tr.querySelector('.edit-row-cb')
    if (cb) cb.checked = sel
    tr.style.background = sel ? '#4361ee12' : ''
  }

  /* Sincroniza o checkbox do cabeçalho com o estado da página atual */
  function _selSyncCheckAll() {
    const ca = document.getElementById('editCheckAll')
    if (!ca) return
    const pagina = _filtrados.slice(_pagAtual * PG, (_pagAtual + 1) * PG)
    if (pagina.length === 0) { ca.checked = false; ca.indeterminate = false; return }
    const totalSel = pagina.filter(r => _selecionados.has(r.__localIdx)).length
    ca.checked       = totalSel === pagina.length
    ca.indeterminate = totalSel > 0 && totalSel < pagina.length
  }

  /* Atualiza a barra flutuante */
  function _selAtualizarBar() {
    const n   = _selecionados.size
    const bar = document.getElementById('editSelBar')
    const ct  = document.getElementById('editSelContador')
    if (bar) bar.style.display = n > 0 ? 'block' : 'none'
    if (ct)  ct.textContent = `${n.toLocaleString('pt-BR')} item${n !== 1 ? 's' : ''} selecionado${n !== 1 ? 's' : ''}`
  }

  /* Toggle de um item individual */
  function _selToggle(localIdx) {
    if (_selecionados.has(localIdx)) _selecionados.delete(localIdx)
    else _selecionados.add(localIdx)
    _selAtualizarLinha(localIdx)
    _selAtualizarBar()
    _selSyncCheckAll()
  }

  /* ── Delegação de eventos: escuta cliques no tbody ── */
  function _selIniciarDelegacao() {
    const tbody = document.getElementById('editTbody')
    if (!tbody || tbody.dataset.selDelegado) return
    tbody.dataset.selDelegado = '1'
    tbody.addEventListener('change', e => {
      const cb = e.target.closest('.edit-row-cb')
      if (!cb) return
      const idx = parseInt(cb.dataset.idx, 10)
      if (!isNaN(idx)) {
        // Sincroniza Set com o estado real do checkbox
        if (cb.checked) _selecionados.add(idx)
        else _selecionados.delete(idx)
        _selAtualizarLinha(idx)
        _selAtualizarBar()
        _selSyncCheckAll()
      }
    })
  }

  /* Exposto para o thead checkbox */
  window.editSelecionarTodos = function(checked) {
    const pagina = _filtrados.slice(_pagAtual * PG, (_pagAtual + 1) * PG)
    pagina.forEach(r => {
      if (checked) _selecionados.add(r.__localIdx)
      else _selecionados.delete(r.__localIdx)
    })
    _selAtualizarBar()
    _editRenderizar()
  }

  window.editDesmarcarTodos = function() {
    _selecionados.clear()
    _selAtualizarBar()
    _editRenderizar()
    const ca = document.getElementById('editCheckAll')
    if (ca) { ca.checked = false; ca.indeterminate = false }
  }

  /* ── Seleção por faixa de sequencial ── */
  function _selPorFaixa(seqDe, seqAte) {
    if (isNaN(seqDe) || isNaN(seqAte) || seqDe > seqAte) {
      mostrarToast('Faixa inválida. Verifique os valores.', 'warn'); return
    }
    let adicionados = 0
    _itens.forEach(r => {
      const seq = parseFloat(r[COL.SEQUENCIAL]) || 0
      if (seq >= seqDe && seq <= seqAte) {
        _selecionados.add(r.__localIdx)
        adicionados++
      }
    })
    _selAtualizarBar()
    _editRenderizar()
    mostrarToast(`${adicionados} itens adicionados à seleção (Seq. ${seqDe}–${seqAte})`)
  }

  /* ── Configura listeners dos botões da barra flutuante ── */
  function _selIniciarBotoes() {
    document.getElementById('editLoteAbrirBtn')?.addEventListener('click', () => editLoteAbrir())
    document.getElementById('editDesmarcarBtn')?.addEventListener('click', () => editDesmarcarTodos())
    document.getElementById('editFaixaBtn')?.addEventListener('click', () => {
      const de  = parseInt(document.getElementById('editFaixaDe')?.value, 10)
      const ate = parseInt(document.getElementById('editFaixaAte')?.value, 10)
      _selPorFaixa(de, ate)
      document.getElementById('editFaixaDe').value  = ''
      document.getElementById('editFaixaAte').value = ''
    })
    // Enter nos inputs de faixa também dispara
    ;['editFaixaDe', 'editFaixaAte'].forEach(id => {
      document.getElementById(id)?.addEventListener('keydown', e => {
        if (e.key === 'Enter') document.getElementById('editFaixaBtn')?.click()
      })
    })
  }

  /* ── Edição em lote ── */
  window.editLoteAbrir = function() {
    if (_selecionados.size === 0) return
    const modal = document.getElementById("editLoteModal")
    const sub   = document.getElementById("editLoteSubtitle")
    if (sub) sub.textContent = `Preencha apenas os campos que deseja alterar em ${_selecionados.size} itens selecionados`
    // Popula dropdowns do modal com valores únicos dos dados
    const classifs = [...new Set(dados.map(r => norm(r[COL.CLASSIFICACAO])))].filter(Boolean).sort()
    const dominios = [...new Set(dados.map(r => norm(r[COL.DOMINIO])))].filter(Boolean).sort()
    const locais   = [...new Set(dados.map(r => norm(r[COL.LOCAL])))].filter(Boolean).sort()
    document.getElementById("lote-classif").innerHTML  = `<option value="">— selecione —</option>` + classifs.map(v => `<option>${v}</option>`).join("")
    document.getElementById("lote-dominio").innerHTML  = `<option value="">— selecione —</option>` + dominios.map(v => `<option>${v}</option>`).join("")
    document.getElementById("lote-local").innerHTML    = `<option value="">— selecione —</option>` + locais.map(v => `<option value="${v}">${_localLabel(v)}</option>`).join("")
    // Reseta toggles
    ;["classif","dominio","prioridade","data","local","unidade","tipoControle","saldo","qtdeUtil","dtAtualizacao"].forEach(k => {
      const ck = document.getElementById(`lote-ck-${k}`)
      if (ck) { ck.checked = false; editLoteToggle(k) }
    })
    const prog = document.getElementById("editLoteProgresso")
    if (prog) prog.style.display = "none"
    modal.style.display = "flex"
  }

  window.editLoteFechar = function() {
    document.getElementById("editLoteModal").style.display = "none"
  }

  /* Formatação do campo saldo no modal de lote */
  window._loteSaldoFoco = function(el) {
    const raw = el.value.replace(/R\$\s*/g, '').replace(/\./g, '').replace(',', '.').trim()
    const num = parseFloat(raw) || 0
    el.value = num > 0 ? String(num).replace('.', ',') : ''
  }
  window._loteSaldoBlur = function(el) {
    const raw = el.value.replace(/R\$\s*/g, '').trim()
    let num = 0
    if (/^[\d.]+,\d{1,2}$/.test(raw)) num = parseFloat(raw.replace(/\./g,'').replace(',','.')) || 0
    else num = parseFloat(raw.replace(/[^0-9.]/g,'')) || 0
    el.value = num > 0 ? num.toLocaleString('pt-BR', {style:'currency', currency:'BRL'}) : ''
  }
  function _loteGetSaldo() {
    const raw = (document.getElementById('lote-saldo')?.value || '').replace(/R\$\s*/g,'').trim()
    if (/^[\d.]+,\d{1,2}$/.test(raw)) return parseFloat(raw.replace(/\./g,'').replace(',','.')) || 0
    return parseFloat(raw.replace(/[^0-9.]/g,'')) || 0
  }

  window.editLoteToggle = function(campo) {
    const ck  = document.getElementById(`lote-ck-${campo}`)
    const sw  = document.getElementById(`lote-sw-${campo}`)
    const th  = document.getElementById(`lote-th-${campo}`)
    const inp = document.getElementById(`lote-${campo}`)
    const ativo = ck?.checked
    if (sw) sw.style.background = ativo ? "#4361ee" : "#cbd5e1"
    if (th) th.style.left = ativo ? "18px" : "2px"
    if (inp) {
      inp.disabled = !ativo
      inp.style.opacity = ativo ? "1" : ".4"
      inp.style.cursor = ativo ? "" : "not-allowed"
      inp.style.color = ativo ? "var(--text)" : "var(--text-muted)"
    }
  }

  window.editLoteSalvar = function() {
    const campos = ["classif","dominio","prioridade","data","local","unidade","tipoControle","saldo","qtdeUtil","dtAtualizacao"]
    const ativos = campos.filter(k => document.getElementById(`lote-ck-${k}`)?.checked)
    if (ativos.length === 0) {
      mostrarToast("Habilite ao menos um campo para alterar.", "warn"); return
    }
    const _mapa = {
      classif:        COL.CLASSIFICACAO,
      dominio:        COL.DOMINIO,
      prioridade:     COL.PRIORIDADE,
      data:           COL.DATA,
      local:          COL.LOCAL,
      unidade:        COL.UNIDADE,
      tipoControle:   COL.TIPO_CONTROLE,
      saldo:          COL.SALDO_UTIL,
      qtdeUtil:       COL.QTDE_UTIL,
      dtAtualizacao:  COL.DT_ATUALIZACAO,
    }
    const btn  = document.getElementById("editLoteSalvarBtn")
    const prog = document.getElementById("editLoteProgresso")
    if (btn) { btn.disabled = true; btn.textContent = "Salvando..." }
    if (prog) { prog.style.display = ""; prog.textContent = "" }

    const idxs  = [..._selecionados]  // snapshot do Set atual

    /* ── Pré-validação: detecta itens que excedem o limite ── */
    const novoSaldo    = ativos.includes("saldo")    ? _loteGetSaldo()                                                 : null
    const novoQtdeUtil = ativos.includes("qtdeUtil") ? (parseFloat(document.getElementById("lote-qtdeUtil")?.value) || 0) : null
    const violacoes = []
    idxs.forEach(localIdx => {
      const item = dados[localIdx]
      if (!item) return
      const limValor = (parseFloat(item[COL.QUANTIDADE])||0) * (parseFloat(item[COL.VALOR_UNIT])||0)
      const limQtde  = parseFloat(item[COL.QUANTIDADE]) || 0
      const seq      = item[COL.SEQUENCIAL] || (localIdx + 1)
      if (novoSaldo    !== null && limValor > 0 && novoSaldo    > limValor) violacoes.push(`Seq.${seq}: saldo ${formatBRL(novoSaldo)} > limite ${formatBRL(limValor)}`)
      if (novoQtdeUtil !== null && limQtde  > 0 && novoQtdeUtil > limQtde)  violacoes.push(`Seq.${seq}: qtde ${novoQtdeUtil} > limite ${limQtde}`)
    })
    if (violacoes.length > 0) {
      const preview = violacoes.slice(0, 5).join("\n") + (violacoes.length > 5 ? `\n... e mais ${violacoes.length - 5} item(s)` : "")
      if (!confirm(`Atenção: Limite excedido em ${violacoes.length} item(s):\n\n${preview}\n\nDeseja salvar mesmo assim?`)) {
        if (btn) { btn.disabled = false; btn.textContent = "Aplicar alterações" }
        if (prog) prog.style.display = "none"
        return
      }
    }

    let concluidos = 0

    // Contexto do módulo: dados e PCA selecionado
    const _ctx      = window._moduloCtx?.editar
    const _dadosCtx = _ctx?.dados || dados
    const _editCtxDados = _pcaDadosDoSelector("editPcaSelector")

    idxs.forEach((localIdx, i) => {
      const item = _dadosCtx[localIdx]
      if (!item) return
      // Monta o item atualizado
      const novoItem = { ...item }
      ativos.forEach(k => {
        let val = document.getElementById(`lote-${k}`)?.value || ""
        if (k === "saldo")    val = _loteGetSaldo()
        if (k === "qtdeUtil") val = parseFloat(val) || 0
        novoItem[_mapa[k]] = val
      })
      // Recalcula valor total se valor unit foi alterado
      novoItem[COL.VALOR_TOTAL] = (parseFloat(novoItem[COL.QUANTIDADE]) || 0) * (parseFloat(novoItem[COL.VALOR_UNIT]) || 0)

      const colunasNomes = [COL.LOCAL, COL.SEQUENCIAL, COL.CODIGO, COL.PRODUTO, COL.UNIDADE,
        COL.CLASSIFICACAO, COL.DOMINIO, COL.QUANTIDADE, COL.VALOR_UNIT,
        COL.VALOR_TOTAL, COL.DATA, COL.PRIORIDADE, COL.ID_PROTO, COL.DFD,
        COL.SALDO_UTIL, COL.QTDE_UTIL, COL.TIPO_CONTROLE, COL.DT_ATUALIZACAO]
      const linhaValores = colunasNomes.map(c => novoItem[c])
      const valoresAntes = colunasNomes.map(c => item[c] ?? "")
      const sheetRow = localIdx + 2

      // ── Fluxo de Aprovação: envia para PREVIA_MODIFICADOS ───
      if (window._aprovacaoAtiva) {
        window._aprovEnviarEdicao(
          _editCtxDados.sheetId, _editCtxDados.aba,
          sheetRow, colunasNomes, linhaValores, valoresAntes,
          item[COL.SEQUENCIAL] ?? "",
          () => {}, // sucesso silencioso — toast ao final
          (e) => console.warn("[Aprovação] Erro ao enviar edição:", e.message)
        )
      } else {
        // Fluxo direto (sem aprovação)
        const _frmLote = new URLSearchParams({
          acao       : "editarItem",
          sheetId    : _editCtxDados.sheetId,
          aba        : _editCtxDados.aba,
          linha      : String(sheetRow),
          dados      : JSON.stringify(linhaValores),
          colunas    : JSON.stringify(colunasNomes),
          dadosAntes : JSON.stringify(valoresAntes),
        })
        fetch(WEBAPP_URL, {
          method : "POST",
          mode   : "no-cors",
          headers: { "Content-Type": "application/x-www-form-urlencoded" },
          body   : _frmLote.toString()
        }).catch(() => {})
      }

      // Atualiza localmente no contexto do módulo (não toca no dados[] global)
      ativos.forEach(k => {
        let val = document.getElementById(`lote-${k}`)?.value || ""
        if (k === "saldo")    val = _loteGetSaldo()
        if (k === "qtdeUtil") val = parseFloat(val) || 0
        _dadosCtx[localIdx][_mapa[k]] = val
        _itens.find(it => it.__localIdx === localIdx)?.[_mapa[k]] !== undefined &&
          (_itens.find(it => it.__localIdx === localIdx)[_mapa[k]] = val)
      })

      concluidos++
      if (prog) prog.textContent = `${concluidos} / ${idxs.length} itens atualizados`
    })

    setTimeout(() => {
      editLoteFechar()
      editDesmarcarTodos()
      _editFiltrarInterno()
      _editRenderizar()
      mostrarToast({
        title: `${concluidos} item${concluidos !== 1 ? "s" : ""} atualizado${concluidos !== 1 ? "s" : ""} com sucesso`,
        sub  : `Histórico de alterações gravado em HISTORICO_MODIFICADOS`
      }, "ok")
      if (btn) { btn.disabled = false; btn.textContent = "Aplicar alterações" }
    }, 800)
  }

  /* Regras de diagnóstico */
  const _ERROS = {
    semDfd:      r => !String(r[COL.DFD]          || "").trim(),
    semProto:    r => !String(r[COL.ID_PROTO]     || "").trim(),
    semCodigo:   r => !String(r[COL.CODIGO]       || "").trim(),
    semData:     r => !String(r[COL.DATA]         || "").trim(),
    semValor:    r => (parseFloat(r[COL.VALOR_UNIT]) || 0) <= 0,
    semClassif:  r => !String(r[COL.CLASSIFICACAO]|| "").trim(),
    // Saldo utilizado excede Valor Total cadastrado (limite do saldo)
    saldoExcede: r => {
      const saldo  = parseFloat(r[COL.SALDO_UTIL])  || 0
      const limite = getValor(r)
      return saldo > 0 && saldo > limite
    },
    // Item sem tipo de controle definido
    semTipoControle: r => !String(r[COL.TIPO_CONTROLE] || "").trim(),
    // Quantidade utilizada excede Quantidade cadastrada (limite do quantitativo)
    qtdeExcede: r => {
      const qtdeUtil = parseFloat(r[COL.QTDE_UTIL])  || 0
      const qtdeLim  = parseFloat(r[COL.QUANTIDADE]) || 0
      return qtdeUtil > 0 && qtdeLim > 0 && qtdeUtil > qtdeLim
    },
  }

  /* Calcula e exibe contagens no painel de diagnóstico */
  function _editAtualizarDiag(fonte) {
    Object.entries(_ERROS).forEach(([key, fn]) => {
      const ct = document.getElementById(`diag-ct-${key}`)
      const btn = document.getElementById(`diag-btn-${key}`)
      const n = fonte.filter(fn).length
      if (ct) ct.textContent = n.toLocaleString("pt-BR")
      if (btn) {
        btn.style.opacity = n === 0 ? "0.4" : "1"
        btn.style.pointerEvents = n === 0 ? "none" : ""
      }
    })
  }

  /* Ativa/desativa filtro de erro e destaca botão ativo */
  window.editFiltrarErro = function(chave) {
    _filtroErro = chave
    // Atualiza visual dos botões
    Object.keys(_ERROS).forEach(key => {
      const btn = document.getElementById(`diag-btn-${key}`)
      if (!btn) return
      const cor = { semDfd:"#ef4444", semProto:"#f59e0b", semCodigo:"#8b5cf6", semData:"#06b6d4", semValor:"#10b981", semClassif:"#64748b", semTipoControle:"#8b5cf6", saldoExcede:"#e11d48", qtdeExcede:"#ea580c" }[key]
      if (key === chave) {
        btn.style.background = cor
        btn.style.color = "#fff"
        btn.style.boxShadow = `0 0 0 3px ${cor}44`
      } else {
        btn.style.background = "transparent"
        btn.style.color = cor
        btn.style.boxShadow = ""
      }
    })
    const btnLimpar = document.getElementById("diag-btn-limpar")
    if (btnLimpar) btnLimpar.style.display = chave ? "inline-flex" : "none"
    _pagAtual = 0
    _editFiltrarInterno()
    _editRenderizar()
  }

  window._diagRestoreBtn = function(btn, cor) {
    if (_filtroErro && btn.id === `diag-btn-${_filtroErro}`) return // mantém ativo
    btn.style.background = "transparent"
    btn.style.color = cor
  }

  function _editPopularFiltros() {
    const selLocal   = document.getElementById("editFiltroLocal")
    const selClassif = document.getElementById("editFiltroClassif")
    const selDom     = document.getElementById("editFiltroDominio")
    const selUn      = document.getElementById("editFiltroUnidade")

    // Quando há repartição ativa, restringe os dropdowns e a base de dados
    // à repartição selecionada: o usuário só vê itens da sua repartição.
    const reptFiltro = window._reptFiltroAtivo
    const _base = reptFiltro
      ? _itens.filter(r => norm(r[COL.LOCAL]) === norm(reptFiltro.codigo))
      : _itens

    const locais   = [...new Set(_base.map(r => norm(r[COL.LOCAL])))].filter(Boolean).sort()
    const classifs = [...new Set(_base.map(r => norm(r[COL.CLASSIFICACAO])))].filter(Boolean).sort()
    const dominios = [...new Set(_base.map(r => norm(r[COL.DOMINIO])))].filter(Boolean).sort()
    const unidades = [...new Set(_base.map(r => norm(r[COL.UNIDADE])))].filter(Boolean).sort()

    selLocal.innerHTML   = `<option value="">Todos os locais</option>`   + locais.map(l => `<option value="${l}">${_localLabel(l)}</option>`).join("")
    selClassif.innerHTML = `<option value="">Classificação</option>`     + classifs.map(c => `<option>${c}</option>`).join("")
    selDom.innerHTML     = `<option value="">Domínio</option>`           + dominios.map(d => `<option>${d}</option>`).join("")
    selUn.innerHTML      = `<option value="">Unidade</option>`           + unidades.map(u => `<option>${u}</option>`).join("")

    // Com repartição ativa: trava LOCAL e pré-seleciona o código
    if (reptFiltro && selLocal) {
      selLocal.innerHTML = `<option value="${reptFiltro.codigo}">${reptFiltro.codigo}</option>`
      selLocal.value    = reptFiltro.codigo
      selLocal.disabled = true
      selLocal.classList.add("rept-locked")
      const lbl = document.getElementById("editFiltroLocalLockBadge")
      if (lbl) {
        lbl.innerHTML = typeof _reptLockBadge === "function"
          ? _reptLockBadge(reptFiltro.codigo, reptFiltro.nome)
          : reptFiltro.codigo
        lbl.style.display = "inline-flex"
      }
    } else if (selLocal) {
      selLocal.disabled = false
      selLocal.classList.remove("rept-locked")
      const lbl = document.getElementById("editFiltroLocalLockBadge")
      if (lbl) lbl.style.display = "none"
    }
  }
  // Expõe re-popular para o helper de unlock
  window._editPopularFiltrosExterno = function() { _editPopularFiltros() }

  function _editFiltrarInterno() {
    const q   = (document.getElementById("editBusca")?.value || "").toLowerCase().trim()
    const qCampo = document.getElementById("editCampoBusca")?.value || "todos"
    const lo  = document.getElementById("editFiltroLocal")?.value    || ""
    const cl  = document.getElementById("editFiltroClassif")?.value  || ""
    const dom = document.getElementById("editFiltroDominio")?.value  || ""
    const un  = document.getElementById("editFiltroUnidade")?.value  || ""
    const ob  = document.getElementById("editOrdenarPor")?.value     || "seq"

    /* Botão limpar busca */
    const btnLimparBusca = document.getElementById("editBuscaLimpar")
    if (btnLimparBusca) btnLimparBusca.style.display = q ? "block" : "none"

    /* Atualiza placeholder conforme campo selecionado */
    const inputBusca = document.getElementById("editBusca")
    const _placeholders = { todos:"Pesquisar em todos os campos...", produto:"Pesquisar por nomenclatura...", codigo:"Pesquisar por código...", seq:"Pesquisar por sequencial...", proto:"Pesquisar por ID Protocolo...", dfd:"Pesquisar por DFD..." }
    if (inputBusca) inputBusca.placeholder = _placeholders[qCampo] || "Pesquisar..."

    /* Função de match por campo específico */
    const _matchBusca = r => {
      if (!q) return true
      const _campos = {
        todos:   [r[COL.PRODUTO], r[COL.CODIGO], r[COL.DFD], r[COL.ID_PROTO], String(r[COL.SEQUENCIAL]), r[COL.LOCAL], r[COL.CLASSIFICACAO]],
        produto: [r[COL.PRODUTO]],
        codigo:  [r[COL.CODIGO]],
        seq:     [String(r[COL.SEQUENCIAL])],
        proto:   [r[COL.ID_PROTO]],
        dfd:     [r[COL.DFD]],
      }
      const vals = _campos[qCampo] || _campos.todos
      return vals.some(v => String(v || "").toLowerCase().includes(q))
    }

    /* Filtro obrigatório de repartição (sobrepõe o select LOCAL) */
    const _reptLocal = window._reptFiltroAtivo ? norm(window._reptFiltroAtivo.codigo) : ""

    /* Filtro principal */
    _filtrados = _itens.filter(r => {
      if (_reptLocal && norm(r[COL.LOCAL])   !== _reptLocal) return false
      if (!_reptLocal && lo && norm(r[COL.LOCAL]) !== lo)   return false
      if (cl  && norm(r[COL.CLASSIFICACAO]) !== cl)  return false
      if (dom && norm(r[COL.DOMINIO])       !== dom) return false
      if (un  && norm(r[COL.UNIDADE])       !== un)  return false
      if (!_matchBusca(r)) return false
      if (_filtroErro && _ERROS[_filtroErro] && !_ERROS[_filtroErro](r)) return false
      return true
    })

    /* Diagnóstico: conta erros no subconjunto sem o filtro de erro */
    const _fonteParaDiag = _itens.filter(r => {
      if (_reptLocal && norm(r[COL.LOCAL])   !== _reptLocal) return false
      if (!_reptLocal && lo && norm(r[COL.LOCAL]) !== lo)   return false
      if (cl  && norm(r[COL.CLASSIFICACAO]) !== cl)  return false
      if (dom && norm(r[COL.DOMINIO])       !== dom) return false
      if (un  && norm(r[COL.UNIDADE])       !== un)  return false
      if (!_matchBusca(r)) return false
      return true
    })
    _editAtualizarDiag(_fonteParaDiag)

    /* Ordenação */
    const _getKey = r => {
      if (ob === "seq")       return parseFloat(r[COL.SEQUENCIAL]) || 0
      if (ob === "produto")   return String(r[COL.PRODUTO]  || "").toLowerCase()
      if (ob === "local")     return String(r[COL.LOCAL]    || "").toLowerCase()
      if (ob === "vlTotal")   return parseFloat(r[COL.VALOR_TOTAL]) || 0
      if (ob === "classif")   return String(r[COL.CLASSIFICACAO] || "").toLowerCase()
      if (ob === "saldo")     return parseFloat(r[COL.SALDO_UTIL]) || 0
      if (ob === "qtdeUtil")  return parseFloat(r[COL.QTDE_UTIL])  || 0
      if (ob === "dtAtualiz") return String(r[COL.DT_ATUALIZACAO] || "")
      return 0
    }
    _filtrados.sort((a, b) => {
      const ka = _getKey(a), kb = _getKey(b)
      const cmp = typeof ka === "number" ? ka - kb : ka.localeCompare(kb)
      return _ordemAsc ? cmp : -cmp
    })

    _pagAtual = 0
    const total = _filtrados.length
    document.getElementById("editContador").textContent = `${total.toLocaleString("pt-BR")} item(s) encontrado(s)`
  }

  window.editAlternarOrdem = function() {
    _ordemAsc = !_ordemAsc
    const btn = document.getElementById("editOrdemBtn")
    if (btn) btn.textContent = _ordemAsc ? "↑" : "↓"
    _editFiltrarInterno()
    _editRenderizar()
  }

  function _editRenderizar() {
    const tbody = document.getElementById("editTbody")
    if (!tbody) return
    const inicio = _pagAtual * PG
    const pagina = _filtrados.slice(inicio, inicio + PG)

    if (pagina.length === 0) {
      const _pcaEdit  = window._moduloCtx?.editar?.pca
      const _reptEdit = window._reptFiltroAtivo
      let _msgVazia
      if (_reptEdit && _pcaEdit) {
        _msgVazia = `Nenhum item da repartição <strong>${_reptEdit.codigo} — ${_reptEdit.nome}</strong> no PCA <strong>${_pcaEdit.nome}</strong>.`
      } else if (_pcaEdit) {
        _msgVazia = `Nenhum item encontrado no PCA <strong>${_pcaEdit.nome}</strong>.`
      } else {
        _msgVazia = "Nenhum item encontrado."
      }
      tbody.innerHTML = `<tr><td colspan="10" style="text-align:center;padding:36px;color:var(--text-muted);line-height:1.7;">${_msgVazia}</td></tr>`
    } else {
      tbody.innerHTML = pagina.map((r, i) => {
        const idx = inicio + i
        const vt  = formatBRL(getValor(r))
        const vu  = formatBRL(parseFloat(r[COL.VALOR_UNIT]) || 0)
        const seqNum = r[COL.SEQUENCIAL] || (inicio + i + 1)
        // Identifica erros do item para highlight
        const _errosItem = Object.entries(_ERROS)
          .filter(([,fn]) => fn(r))
          .map(([k]) => k)
        const _temErro = _errosItem.length > 0
        const _corErro = { semDfd:"#ef4444", semProto:"#f59e0b", semCodigo:"#8b5cf6", semData:"#06b6d4", semValor:"#10b981", semClassif:"#64748b", semTipoControle:"#8b5cf6", saldoExcede:"#e11d48", qtdeExcede:"#ea580c" }
        // Badge de erro inline
        const _badgesErro = _errosItem.map(k => {
          const label = { semDfd:"DFD", semProto:"Protocolo", semCodigo:"Código", semData:"Data", semValor:"Valor", semClassif:"Classif." }[k] || k
          return `<span style="display:inline-block;padding:1px 6px;border-radius:10px;background:${_corErro[k]}22;color:${_corErro[k]};font-size:10px;font-weight:800;border:1px solid ${_corErro[k]}55;margin-left:3px;">${label}</span>`
        }).join("")
        const _rowBg = _temErro && _filtroErro ? `background:${_corErro[_filtroErro]}08;` : ""
        const _isSel = _selecionados.has(r.__localIdx)
        const _selBg = _isSel ? "background:#4361ee12;" : _rowBg

        // Verificação de item esgotado (quantitativo totalmente utilizado em declaração)
        const _tipo      = String(r[COL.TIPO_CONTROLE]||'').trim().toUpperCase()
        const _vlTotal   = parseFloat(r[COL.VALOR_TOTAL])||0
        const _saldoUtil = parseFloat(r[COL.SALDO_UTIL])||0
        const _qtdeUtil  = parseFloat(r[COL.QTDE_UTIL])||0
        const _qtdTotal  = parseFloat(r[COL.QUANTIDADE])||0
        let _esgotado = false
        if (_tipo === 'SALDO')      _esgotado = (_vlTotal - _saldoUtil) <= 0
        else if (_tipo === 'QTDE')  _esgotado = (_qtdTotal - _qtdeUtil) <= 0
        else if (_tipo === 'AMBOS') _esgotado = (_vlTotal - _saldoUtil) <= 0 || (_qtdTotal - _qtdeUtil) <= 0

        const _badgeEsgotado = _esgotado
          ? `<span style="display:inline-block;padding:2px 7px;border-radius:10px;background:#dc262615;color:#dc2626;font-size:10px;font-weight:800;border:1px solid #dc262640;margin-left:4px;white-space:nowrap;">Esgotado</span>`
          : ''
        const _btnEditar = _esgotado
          ? `<button disabled title="Item esgotado: quantitativo totalmente utilizado em declaracao"
               style="padding:6px 15px;border:1.5px solid #cbd5e1;border-radius:7px;background:transparent;color:#94a3b8;cursor:not-allowed;font-size:12px;font-weight:700;opacity:.6;">
               Editar
             </button>`
          : `<button onclick="_editAbrirModal(${idx})"
               style="padding:6px 15px;border:1.5px solid #4361ee;border-radius:7px;background:transparent;color:#4361ee;cursor:pointer;font-size:12px;font-weight:700;transition:all .15s;"
               onmouseover="this.style.background='#4361ee';this.style.color='#fff'" onmouseout="this.style.background='transparent';this.style.color='#4361ee'">
               Editar
             </button>`

        return `<tr id="edit-row-${r.__localIdx}" style="border-bottom:1px solid var(--border);transition:background .12s;${_esgotado ? 'opacity:.72;' : ''}${_selBg}" onmouseover="this.style.background='${_isSel ? "#4361ee1a" : "var(--row-hover)"}'" onmouseout="this.style.background='${_isSel ? "#4361ee12" : (_temErro && _filtroErro ? _corErro[_filtroErro]+"08" : "")}'">
          <td style="padding:11px 10px;text-align:center;">
            <input type="checkbox" class="edit-row-cb" data-idx="${r.__localIdx}" ${_isSel ? "checked" : ""} ${_esgotado ? "disabled title='Item esgotado: quantitativo totalmente utilizado em declaracao'" : ""}
              style="width:16px;height:16px;${_esgotado ? 'cursor:not-allowed;opacity:.4;' : 'cursor:pointer;'}accent-color:#4361ee;">
          </td>
          <td style="padding:11px 14px;color:var(--accent);font-size:12px;font-weight:700;text-align:center;font-family:monospace;">${seqNum}</td>
          <td style="padding:11px 14px;">
            <span style="display:inline-block;padding:3px 8px;border-radius:5px;background:var(--accent-soft);color:var(--accent);font-size:11px;font-weight:700;white-space:nowrap;">${norm(r[COL.LOCAL])}</span>
          </td>
          <td style="padding:11px 14px;font-family:monospace;font-size:11.5px;color:${!String(r[COL.CODIGO]||"").trim() ? "#ef4444" : "var(--text-muted)"};">${r[COL.CODIGO] || '<span style="color:#ef4444;font-weight:700;">—</span>'}</td>
          <td style="padding:11px 14px;max-width:260px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-weight:500;" title="${norm(r[COL.PRODUTO])}">${norm(r[COL.PRODUTO])}${_badgesErro}${_badgeEsgotado}</td>
          <td style="padding:11px 14px;text-align:center;font-size:12px;color:var(--text-muted);">${norm(r[COL.UNIDADE])}</td>
          <td style="padding:11px 14px;font-size:12px;color:${!String(r[COL.CLASSIFICACAO]||"").trim() ? "#64748b" : "var(--text-muted)"};max-width:160px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">${norm(r[COL.CLASSIFICACAO]) || '<span style="color:#64748b;font-weight:700;">—</span>'}</td>
          <td style="padding:11px 14px;text-align:right;font-size:13px;">${r[COL.QUANTIDADE]||""}</td>
          <td style="padding:11px 14px;text-align:right;font-family:monospace;font-size:12px;color:${(parseFloat(r[COL.VALOR_UNIT])||0)<=0 ? "#10b981" : "var(--text-muted)"};">${vu}</td>
          <td style="padding:11px 14px;text-align:right;font-family:monospace;font-size:13px;font-weight:700;color:var(--text);">${vt}</td>
          <td style="padding:11px 14px;text-align:right;font-family:monospace;font-size:12px;font-weight:700;color:${(parseFloat(r[COL.SALDO_UTIL])||0)>0?(parseFloat(r[COL.SALDO_UTIL])>=getValor(r)?'#10b981':'#f59e0b'):'var(--text-muted)'};">${(parseFloat(r[COL.SALDO_UTIL])||0)>0 ? formatBRL(parseFloat(r[COL.SALDO_UTIL])) : '—'}</td>
          <td style="padding:11px 14px;text-align:right;font-family:monospace;font-size:12px;font-weight:700;color:${(parseFloat(r[COL.QTDE_UTIL])||0)>0?'#06b6d4':'var(--text-muted)'}">${(parseFloat(r[COL.QTDE_UTIL])||0)>0 ? parseFloat(r[COL.QTDE_UTIL]) : '—'}</td>
          <td style="padding:11px 14px;text-align:center;font-size:11px;color:var(--text-muted);white-space:nowrap;">${r[COL.DT_ATUALIZACAO]||'—'}</td>
          <td style="padding:11px 14px;text-align:center;">${_btnEditar}</td>
        </tr>`
      }).join("")
    }

    const total = Math.ceil(_filtrados.length / PG)
    document.getElementById("editPagInfo").textContent =
      `Página ${_pagAtual + 1} de ${Math.max(1, total)}`
    _selIniciarDelegacao()  // idempotente — só registra uma vez
    _selSyncCheckAll()
  }

  /* Formata campo valor unitário como moeda */
  window.editVlUnitInput = function(el) {
    // Permite digitação livre; formata ao sair (blur)
    editCalcTotal()
  }

  window.editVlUnitFoco = function(el) {
    // Ao focar: exibe só o número puro para facilitar edição
    const num = _editGetVlUnit()
    el.value = num > 0 ? String(num).replace(".", ",") : ""
  }

  window.editVlUnitBlur = function(el) {
    // Ao sair: formata como moeda
    // Detecta se o usuário digitou com ponto (EN) ou vírgula (BR)
    const raw = el.value.trim().replace(/R\$\s*/g, "")
    let num = 0
    if (/^[\d.]+,\d{1,2}$/.test(raw)) {
      // Formato BR: 1.165,00
      num = parseFloat(raw.replace(/\./g, "").replace(",", ".")) || 0
    } else {
      // Formato EN ou número puro: 116.50 ou 116
      num = parseFloat(raw.replace(/[^0-9.]/g, "")) || 0
    }
    el.value = num > 0 ? num.toLocaleString("pt-BR", { style:"currency", currency:"BRL" }) : ""
    editCalcTotal()
  }

  /* Extrai número puro do campo formatado */
  function _editGetVlUnit() {
    const v = (document.getElementById("editF-vlUnit")?.value || "").trim()
    const raw = v.replace(/R\$\s*/g, "").trim()
    if (/^[\d.]+,\d{1,2}$/.test(raw)) {
      // Formato BR: "1.165,00" → remover pontos, trocar vírgula
      return parseFloat(raw.replace(/\./g, "").replace(",", ".")) || 0
    }
    // Formato EN ou puro: "116.5"
    return parseFloat(raw.replace(/[^0-9.]/g, "")) || 0
  }

  /* ══════════════════════════════════════════════════════
     MÓDULO DE TIPO DE CONTROLE
     Gerencia qual(is) campo(s) são editáveis conforme
     o tipo: SALDO | QTDE | AMBOS
  ══════════════════════════════════════════════════════ */

  /**
   * Retorna o tipo de controle atualmente selecionado no modal.
   * @returns {"SALDO"|"QTDE"|"AMBOS"|""}
   */
  function _editGetTipoControle() {
    const active = document.querySelector("#editF-tipoControle-group button.tc-ativo")
    return active?.dataset?.tipo || ""
  }

  /**
   * Aplica o tipo de controle: destaca botão ativo, habilita/desabilita
   * campos e configura a vinculação qtde→saldo quando AMBOS.
   * @param {"SALDO"|"QTDE"|"AMBOS"} tipo
   */
  window._editSetTipoControle = function(tipo) {
    // 1. Atualiza visual dos botões seletores
    document.querySelectorAll("#editF-tipoControle-group button").forEach(btn => {
      const isAtivo = btn.dataset.tipo === tipo
      btn.classList.toggle("tc-ativo", isAtivo)
      if (isAtivo) {
        const cores = { SALDO:"#10b981", QTDE:"#06b6d4", AMBOS:"#8b5cf6" }
        btn.style.borderColor = cores[tipo]
        btn.style.background  = cores[tipo] + "18"
        btn.querySelector("div:nth-child(2)").style.color = cores[tipo]
      } else {
        btn.style.borderColor = "var(--border)"
        btn.style.background  = "var(--surface2)"
        btn.querySelector("div:nth-child(2)").style.color = "var(--text-muted)"
      }
    })

    // 2. Configura habilitação dos campos
    const elSaldo   = document.getElementById("editF-saldo")
    const elQtde    = document.getElementById("editF-qtdeUtil")
    const wrapSaldo = document.getElementById("editF-saldo-wrap")
    const wrapQtde  = document.getElementById("editF-qtdeUtil-wrap")

    const _setField = (el, wrap, enabled) => {
      if (!el || !wrap) return
      el.disabled          = !enabled
      el.style.opacity     = enabled ? "1" : "0.35"
      el.style.cursor      = enabled ? "text" : "not-allowed"
      wrap.style.opacity   = enabled ? "1" : "0.5"
    }

    if (tipo === "SALDO") {
      _setField(elSaldo, wrapSaldo, true)
      _setField(elQtde,  wrapQtde,  false)
      if (elQtde) elQtde.value = ""  // limpa campo desativado
    } else if (tipo === "QTDE") {
      _setField(elSaldo, wrapSaldo, false)
      _setField(elQtde,  wrapQtde,  true)
      if (elSaldo) elSaldo.value = ""
    } else if (tipo === "AMBOS") {
      _setField(elSaldo, wrapSaldo, true)
      _setField(elQtde,  wrapQtde,  true)
    }

    _editValidarLimites()
  }

  /**
   * Quando tipo=AMBOS, sincroniza saldo a partir da qtde digitada.
   * Saldo = (qtde_util / qtd_total) * valor_total
   */
  window._editQtdeInput = function() {
    if (_editGetTipoControle() === "AMBOS") {
      const qtdTotal  = parseFloat(document.getElementById("editF-qtd")?.value)   || 0
      const vlUnit    = _editGetVlUnit()
      const qtdeUtil  = parseFloat(document.getElementById("editF-qtdeUtil")?.value) || 0
      const saldoCalc = qtdTotal > 0 ? (qtdeUtil / qtdTotal) * (qtdTotal * vlUnit) : qtdeUtil * vlUnit
      const elSaldo   = document.getElementById("editF-saldo")
      if (elSaldo && qtdTotal > 0) {
        elSaldo.value = saldoCalc > 0
          ? saldoCalc.toLocaleString("pt-BR", {style:"currency", currency:"BRL"})
          : ""
      }
    }
    _editValidarLimites()
  }

  /**
   * Valida limites em tempo real e destaca campos inválidos.
   * Considera apenas os campos ativos conforme o tipo de controle.
   */
  function _editValidarLimites() {
    const tipo     = _editGetTipoControle()
    const qtd      = parseFloat(document.getElementById("editF-qtd")?.value) || 0
    const vlTotal  = qtd * _editGetVlUnit()
    const saldo    = _editGetSaldo()
    const qtdeUtil = parseFloat(document.getElementById("editF-qtdeUtil")?.value) || 0
    const elSaldo  = document.getElementById("editF-saldo")
    const elQtde   = document.getElementById("editF-qtdeUtil")
    const status   = document.getElementById("editModalStatus")

    // Só valida campos que estão ativos para o tipo
    const validaSaldo = tipo === "SALDO" || tipo === "AMBOS"
    const validaQtde  = tipo === "QTDE"  || tipo === "AMBOS"

    const saldoErr = validaSaldo && saldo    > 0 && vlTotal > 0 && saldo    > vlTotal
    const qtdeErr  = validaQtde  && qtdeUtil > 0 && qtd     > 0 && qtdeUtil > qtd

    if (elSaldo && validaSaldo) elSaldo.style.borderColor = saldoErr ? "#e11d48" : "#10b98144"
    if (elQtde  && validaQtde)  elQtde.style.borderColor  = qtdeErr  ? "#e11d48" : "#06b6d444"

    const statusOk = status.textContent.startsWith("") || status.textContent.startsWith("")
    if ((saldoErr || qtdeErr) && !statusOk) {
      const msgs = []
      if (saldoErr) msgs.push(`Saldo ${formatBRL(saldo)} excede o limite ${formatBRL(vlTotal)}`)
      if (qtdeErr)  msgs.push(`Qtde ${qtdeUtil} excede o limite ${qtd}`)
      status.textContent = " " + msgs.join("  |  ")
      status.style.color = "#e11d48"
    } else if (!saldoErr && !qtdeErr && status.textContent.startsWith("")) {
      status.textContent = ""
    }
  }

  /* Formata campo saldo e revalida */
  window.editSaldoInput = function(el) { editCalcTotal(); _editValidarLimites() }
  window.editSaldoFoco  = function(el) {
    const num = _editGetSaldo()
    el.value = num > 0 ? String(num).replace(".", ",") : ""
  }
  window.editSaldoBlur  = function(el) {
    const raw = el.value.trim().replace(/R\$\s*/g, "")
    let num = 0
    if (/^[\d.]+,\d{1,2}$/.test(raw)) num = parseFloat(raw.replace(/\./g,"").replace(",",".")) || 0
    else num = parseFloat(raw.replace(/[^0-9.]/g,"")) || 0
    el.value = num > 0 ? num.toLocaleString("pt-BR", {style:"currency",currency:"BRL"}) : ""
  }
  function _editGetSaldo() {
    const v = (document.getElementById("editF-saldo")?.value || "").trim()
    const raw = v.replace(/R\$\s*/g,"").trim()
    if (/^[\d.]+,\d{1,2}$/.test(raw)) return parseFloat(raw.replace(/\./g,"").replace(",",".")) || 0
    return parseFloat(raw.replace(/[^0-9.]/g,"")) || 0
  }

  /* Calcula e exibe valor total no modal */
  window.editCalcTotal = function() {
    const qtd  = parseFloat(document.getElementById("editF-qtd")?.value)    || 0
    const unit = _editGetVlUnit()
    const disp = document.getElementById("editF-vlTotal-display")
    if (disp) disp.textContent = formatBRL(qtd * unit)
    _editValidarLimites()
  }

  /* Abre o modal preenchido com os dados do item */
  window._editAbrirModal = function(idx) {
    _editIdx = idx
    const r  = _filtrados[idx]

    // Bloquear edição de itens esgotados (quantitativo totalmente utilizado em declaração)
    const _tipoM    = String(r[COL.TIPO_CONTROLE]||'').trim().toUpperCase()
    const _vlM      = parseFloat(r[COL.VALOR_TOTAL])||0
    const _saldoM   = parseFloat(r[COL.SALDO_UTIL])||0
    const _qtdeM    = parseFloat(r[COL.QTDE_UTIL])||0
    const _qtdTotM  = parseFloat(r[COL.QUANTIDADE])||0
    let _esgotadoM  = false
    if (_tipoM === 'SALDO')      _esgotadoM = (_vlM - _saldoM) <= 0
    else if (_tipoM === 'QTDE')  _esgotadoM = (_qtdTotM - _qtdeM) <= 0
    else if (_tipoM === 'AMBOS') _esgotadoM = (_vlM - _saldoM) <= 0 || (_qtdTotM - _qtdeM) <= 0
    if (_esgotadoM) {
      mostrarToast('Este item tem quantitativo totalmente utilizado em declaracoes e nao pode ser editado.', 'erro')
      return
    }

    const s  = v => document.getElementById(v)

    s("editItemSeq").value      = String(r[COL.SEQUENCIAL]  ?? "")
    s("editItemRowIndex").value = r.__localIdx
    s("editF-produto").value    = String(r[COL.PRODUTO]      ?? "")
    s("editF-local").value      = String(r[COL.LOCAL]        ?? "")
    s("editF-codigo").value     = String(r[COL.CODIGO]       ?? "")
    s("editF-unidade").value    = String(r[COL.UNIDADE]      ?? "")
    s("editF-classif").value    = String(r[COL.CLASSIFICACAO]?? "")
    s("editF-dominio").value    = String(r[COL.DOMINIO]      ?? "")
    s("editF-qtd").value        = r[COL.QUANTIDADE]  !== undefined && r[COL.QUANTIDADE] !== "" ? r[COL.QUANTIDADE] : ""
    /* Valor unitário: exibe formatado como moeda */
    const _vuRaw = r[COL.VALOR_UNIT]
    let _rawUnit = 0
    if (_vuRaw !== undefined && _vuRaw !== "") {
      if (typeof _vuRaw === "number") {
        _rawUnit = _vuRaw  // já é número — usa direto
      } else {
        const s2 = String(_vuRaw).trim()
        // Detecta formato BR (vírgula decimal): "116,50" → 116.50
        if (/^R?\$?\s*[\d.]+,\d{1,2}$/.test(s2)) {
          _rawUnit = parseFloat(s2.replace(/R\$\s*/g,"").replace(/\./g,"").replace(",",".")) || 0
        } else {
          // Formato EN (ponto decimal): "116.50" ou "116.5"
          _rawUnit = parseFloat(s2.replace(/[R$\s]/g,"")) || 0
        }
      }
    }
    s("editF-vlUnit").value = _rawUnit > 0
      ? _rawUnit.toLocaleString("pt-BR", { style:"currency", currency:"BRL" })
      : ""
    s("editF-data").value       = normData(r[COL.DATA]) || String(r[COL.DATA] ?? "")
    /* Prioridade normalizada em caixa alta para bater com as options */
    s("editF-prior").value      = normPrioridade(r[COL.PRIORIDADE]) || "ALTA"
    const _saldo = parseFloat(r[COL.SALDO_UTIL]) || 0
    s("editF-saldo").value         = _saldo > 0 ? _saldo.toLocaleString("pt-BR", {style:"currency",currency:"BRL"}) : ""
    const _qtdeUtil = parseFloat(r[COL.QTDE_UTIL]) || 0
    s("editF-qtdeUtil").value       = _qtdeUtil > 0 ? _qtdeUtil : ""
    s("editF-dtAtualizacao").value  = r[COL.DT_ATUALIZACAO] ? String(r[COL.DT_ATUALIZACAO]) : ""
    // Aplica tipo de controle: configura campos e visual
    const _tipo = String(r[COL.TIPO_CONTROLE] || "").trim().toUpperCase()
    _editSetTipoControle(_tipo || "SALDO")  // default SALDO se não definido
    s("editF-proto").value      = String(r[COL.ID_PROTO]     ?? "")
    s("editF-dfd").value        = String(r[COL.DFD]          ?? "")
    s("editModalStatus").textContent = ""

    /* Subtitle com seq e local */
    const sub = document.getElementById("editModalSubtitle")
    if (sub) sub.textContent = `Seq. ${r[COL.SEQUENCIAL] || "—"}  ·  ${r[COL.LOCAL] || "—"}`

    /* Calcula valor total */
    editCalcTotal()

    document.getElementById("editModal").style.display = "flex"
  }

  window.editFecharModal = function() {
    document.getElementById("editModal").style.display = "none"
    _editIdx = null
  }

  /* Salva item editado no Sheets via Web App */
  window.editSalvarItem = async function() {
    if (_editIdx === null) return
    const status = document.getElementById("editModalStatus")
    const g      = id => document.getElementById(id)?.value || ""

    const qtd     = parseFloat(g("editF-qtd")) || 0
    const vlUnit  = _editGetVlUnit()
    const vlTotal = qtd * vlUnit
    const saldo   = _editGetSaldo()
    const qtdeUtil = parseFloat(g("editF-qtdeUtil")) || 0

    const tipo = _editGetTipoControle()

    /* ── Validação 1: tipo de controle obrigatório ── */
    if (!tipo) {
      status.textContent = " Selecione o Tipo de Controle antes de salvar."
      status.style.color = "#8b5cf6"
      return
    }

    /* ── Validação 2: limites por tipo ── */
    if ((tipo === "SALDO" || tipo === "AMBOS") && saldo > vlTotal) {
      status.innerHTML = `<i data-lucide="alert-triangle" style="width:14px;height:14px;flex-shrink:0;"></i> Saldo (${formatBRL(saldo)}) excede o Valor Total (${formatBRL(vlTotal)}).`
      status.style.color = "#e11d48"
      document.getElementById("editF-saldo")?.focus()
      return
    }
    if ((tipo === "QTDE" || tipo === "AMBOS") && qtd > 0 && qtdeUtil > qtd) {
      status.textContent = `<i data-lucide="alert-triangle" style="width:14px;height:14px;flex-shrink:0;"></i> Qtde utilizada (${qtdeUtil}) excede a Quantidade cadastrada (${qtd}).`
      status.style.color = "#ea580c"
      document.getElementById("editF-qtdeUtil")?.focus()
      return
    }

    status.textContent = "Salvando..."
    status.style.color = "var(--text-muted)"

    const novoItem = {
      [COL.LOCAL]:          g("editF-local"),
      [COL.SEQUENCIAL]:     g("editItemSeq"),
      [COL.CODIGO]:         g("editF-codigo"),
      [COL.PRODUTO]:        g("editF-produto"),
      [COL.UNIDADE]:        g("editF-unidade"),
      [COL.CLASSIFICACAO]:  g("editF-classif"),
      [COL.DOMINIO]:        g("editF-dominio"),
      [COL.QUANTIDADE]:     qtd,
      [COL.VALOR_UNIT]:     vlUnit,
      [COL.VALOR_TOTAL]:    vlTotal,
      [COL.DATA]:           g("editF-data"),
      [COL.PRIORIDADE]:     g("editF-prior"),
      [COL.ID_PROTO]:       g("editF-proto"),
      [COL.DFD]:            g("editF-dfd"),
      // Campos inativos recebem NULL para refletir o tipo de controle
      [COL.SALDO_UTIL]:     (tipo === "QTDE")  ? "NULL" : saldo,
      [COL.QTDE_UTIL]:      (tipo === "SALDO") ? "NULL" : qtdeUtil,
      [COL.TIPO_CONTROLE]:  tipo,
      [COL.DT_ATUALIZACAO]: g("editF-dtAtualizacao"),
    }

    /* Monta array na mesma ordem das colunas da planilha */
    // Monta mapeamento campo→valor usando os nomes REAIS das colunas da planilha
    const colunasNomes = [
      COL.LOCAL, COL.SEQUENCIAL, COL.CODIGO,
      COL.PRODUTO, COL.UNIDADE, COL.CLASSIFICACAO,
      COL.DOMINIO, COL.QUANTIDADE, COL.VALOR_UNIT,
      COL.VALOR_TOTAL, COL.DATA, COL.PRIORIDADE,
      COL.ID_PROTO, COL.DFD,
      COL.SALDO_UTIL, COL.QTDE_UTIL, COL.TIPO_CONTROLE, COL.DT_ATUALIZACAO
    ]
    const linhaValores = colunasNomes.map(c => novoItem[c])

    const localRowIndex = parseInt(g("editItemRowIndex"))  // índice nos dados do módulo
    const sheetRow      = localRowIndex + 2                // +1 cabeçalho +1 base-1

    // Usa o PCA selecionado no módulo (não altera nenhum global)
    const _editDadosCtx = _pcaDadosDoSelector("editPcaSelector")
    const _dadosCtxEdit = window._moduloCtx?.editar?.dados || dados

    // Captura valores ANTES para comparação no histórico
    const itemAntes    = _dadosCtxEdit[localRowIndex] || {}
    const valoresAntes = colunasNomes.map(c => itemAntes[c] ?? "")

    try {
      const itemSeq = novoItem[COL.SEQUENCIAL] || (localRowIndex + 1)

      // ── Fluxo de Aprovação: envia para PREVIA_MODIFICADOS ───
      if (window._aprovacaoAtiva) {
        await new Promise((resolve, reject) => {
          window._aprovEnviarEdicao(
            _editDadosCtx.sheetId, _editDadosCtx.aba,
            sheetRow, colunasNomes, linhaValores, valoresAntes,
            itemSeq,
            resolve, reject
          )
        })

        // Atualiza localmente para feedback imediato na UI
        Object.assign(_dadosCtxEdit[localRowIndex], novoItem)
        _itens[_filtrados[_editIdx].__localIdx !== undefined ? _editIdx : _editIdx] = { ...novoItem, __localIdx: localRowIndex }
        _filtrados[_editIdx] = { ...novoItem, __localIdx: localRowIndex }

        status.textContent = "Enviado para aprovação!"
        status.style.color = "#f59e0b"
        _editRenderizar()

        setTimeout(() => {
          editFecharModal()
          mostrarToast({
            title: `Seq.${itemSeq} enviado para aprovação`,
            sub  : "Aguardando validação na aba Aprovação antes de ser gravado"
          }, "ok")
          if (typeof window.aprovCarregarContagem === "function") window.aprovCarregarContagem()
        }, 1200)
        return
      }

      // ── Fluxo direto (sem aprovação) ────────────────────────
      const _frmInd = new URLSearchParams({
        acao       : "editarItem",
        sheetId    : _editDadosCtx.sheetId,
        aba        : _editDadosCtx.aba,
        linha      : String(sheetRow),
        dados      : JSON.stringify(linhaValores),
        colunas    : JSON.stringify(colunasNomes),
        dadosAntes : JSON.stringify(valoresAntes),
      })
      await fetch(WEBAPP_URL, {
        method : "POST",
        mode   : "no-cors",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body   : _frmInd.toString()
      })

      Object.assign(_dadosCtxEdit[localRowIndex], novoItem)
      _itens[_filtrados[_editIdx].__localIdx !== undefined ? _editIdx : _editIdx] = { ...novoItem, __localIdx: localRowIndex }
      _filtrados[_editIdx] = { ...novoItem, __localIdx: localRowIndex }

      status.textContent = "Salvo com sucesso!"
      status.style.color = "#10b981"
      _editRenderizar()

      const camposAlterados = colunasNomes.filter((c, i) =>
        String(valoresAntes[i] ?? "") !== String(linhaValores[i] ?? "")
      )
      setTimeout(() => {
        editFecharModal()
        mostrarToast({
          title: `Seq.${itemSeq} atualizado com sucesso`,
          sub  : camposAlterados.length > 0
            ? `${camposAlterados.length} campo${camposAlterados.length !== 1 ? "s" : ""} alterado${camposAlterados.length !== 1 ? "s" : ""} · histórico gravado`
            : "Sem alterações detectadas"
        }, "ok")
      }, 1200)
    } catch(e) {
      status.textContent = "Erro ao salvar: " + e.message
      status.style.color = "#ef4444"
      console.error(e)
    }
  }

  /* Funções expostas para botões HTML */
  window.editFiltrar = function() { _editFiltrarInterno(); _editRenderizar() }
  window.editPagina  = function(delta) {
    const total = Math.ceil(_filtrados.length / PG)
    _pagAtual = Math.max(0, Math.min(_pagAtual + delta, total - 1))
    _editRenderizar()
  }
})()


/** Retorna { sheetId, aba, orc } do PCA selecionado no dropdown.
 *  aba = col E "aba", orc = col F "orc" da CONFIG (já normalizados).
 *  Fallback para globals se não encontrado. */
function _pcaDadosDoSelector(selectorId) {
  // Usa a lista em memória (window.pcaGetLista) — não depende do localStorage
  // que é apagado no cache clear. Fallback: GS_SHEET_ID do PCA ativo atual.
  const sel   = document.getElementById(selectorId)
  const lista = (typeof window.pcaGetLista === "function") ? window.pcaGetLista() : []
  // Apenas PCAs ativos (ativoConfig !== false) podem ser alvos de edição
  const listaAtivos = lista.filter(p => p.ativoConfig !== false)

  // Se o selector existe e tem um PCA ativo selecionado, usa ele
  if (sel && sel.value && listaAtivos.length > 0) {
    const pca = listaAtivos.find(p => p.id === sel.value)
    if (pca && pca.sheetId) return {
      sheetId : pca.sheetId,
      aba     : pca.aba || GS_ABAS[0] || "DADOSPCA",
      orc     : pca.orc || GS_ABA_ORC || "DADOSORÇAMENTO",
    }
  }

  // Sem selector ou sem PCA ativo selecionado: usa o PCA ativo (se também ativoConfig)
  const ativo = (typeof window.pcaGetAtivo === "function") ? window.pcaGetAtivo() : null
  if (ativo && ativo.ativoConfig !== false && ativo.sheetId) return {
    sheetId : ativo.sheetId,
    aba     : ativo.aba || GS_ABAS[0] || "DADOSPCA",
    orc     : ativo.orc || GS_ABA_ORC || "DADOSORÇAMENTO",
  }

  // Fallback final
  return { sheetId: GS_SHEET_ID, aba: GS_ABAS[0] || "DADOSPCA", orc: GS_ABA_ORC }
}

/* Hook: ao abrir Editar Itens — carrega dados do PCA selecionado */
const _cfgMostrarSecaoOrig2 = cfgMostrarSecao
cfgMostrarSecao = function(id) {
  _cfgMostrarSecaoOrig2(id)
  if (id === "editar-itens") {
    const ctx = window._moduloCtx?.editar
    const sel = document.getElementById("editPcaSelector")
    const pcaAtivo = typeof pcaGetAtivo === "function" ? pcaGetAtivo() : null

    // Se o contexto já tem dados do mesmo PCA selecionado, só abre
    if (ctx?.dados && ctx?.pca && sel && ctx.pca.id === sel.value) {
      _editOnOpen()
      return
    }

    // Pré-seleciona o PCA ativo no selector
    // sel.value já sincronizado via cfgGlobalTrocarPca

    // Carrega dados do PCA selecionado (não usa dados[] global) — apenas ativos
    const pca = (typeof pcaGetLista === "function" ? pcaGetLista().filter(p => p.ativoConfig !== false) : [])
      .find(p => p.id === (sel?.value || "")) || (pcaAtivo?.ativoConfig !== false ? pcaAtivo : null)
    if (!pca) {
      mostrarToast("Nenhum PCA configurado.", "warn"); return
    }
    const st = document.getElementById("editPcaStatus")
    if (st) st.textContent = "Carregando..."
    carregarDadosDoPca(pca).then(dadosPca => {
      window._moduloCtx.editar = { pca, dados: dadosPca }
      if (st) st.textContent = "" + (pca.aba || "DADOSPCA") + " — " + dadosPca.length + " itens"
      _editOnOpen()
    }).catch(e => {
      if (st) st.textContent = "" + e.message
      mostrarToast("Erro ao carregar: " + e.message, "erro")
    })
  }
}

/* ══════════════════════════════════════════════════════════════
   MÓDULO ADICIONAR ITEM
   Insere um novo item no final da planilha via Web App.
   Sequencial: gerado automaticamente como max(sequencial)+1
   ══════════════════════════════════════════════════════════════ */
;(function() {

  /* ══════════════════════════════════════════════════════════════
     MÓDULO ADICIONAR ITENS
     - Dois modos: Manual (formulário) | Planilha (importação XLSX)
     - Ambos alimentam a mesma fila local (_fila)
     - Sequenciais provisórios recalculados a cada mudança
     - "Salvar todos" envia a fila inteira via Web App
  ══════════════════════════════════════════════════════════════ */

  /* ── Estado ── */
  let _addModo         = 'manual'   // 'manual' | 'planilha'
  let _addTipoControle = ''
  let _fila            = []          // itens aguardando envio
  let _planilhaItens   = []          // itens lidos da planilha (pré-importação)

  /* ── Constantes ── */
  const TIPO_COR    = { SALDO: '#10b981', QTDE: '#06b6d4', AMBOS: '#8b5cf6' }
  const PRIO_COR    = { ALTA: '#ef4444', 'MÉDIA': '#f59e0b', MEDIA: '#f59e0b', BAIXA: '#22c55e' }
  const COLUNAS_ADD = [
    COL.LOCAL, COL.SEQUENCIAL, COL.CODIGO, COL.PRODUTO, COL.UNIDADE,
    COL.CLASSIFICACAO, COL.DOMINIO, COL.QUANTIDADE, COL.VALOR_UNIT,
    COL.VALOR_TOTAL, COL.DATA, COL.PRIORIDADE, COL.ID_PROTO, COL.DFD,
    COL.SALDO_UTIL, COL.QTDE_UTIL, COL.TIPO_CONTROLE, COL.DT_ATUALIZACAO,
  ]

  /* ── Mapeamento de colunas da planilha → COL interno ─────────
     Aceita variações de nome (aliases) e detecta a linha correta
     de cabeçalho mesmo quando há linhas de título acima.
  ─────────────────────────────────────────────────────────────── */
  const _ALIASES = {
    [COL.PRODUTO]:       ['produto', 'descrição', 'descricao', 'nomenclatura', 'nome do produto', 'item'],
    [COL.CODIGO]:        ['id produto', 'idproduto', 'id_produto', 'código', 'codigo', 'código produto', 'codigo produto'],
    [COL.LOCAL]:         ['órgão', 'orgao', 'local', 'secretaria', 'nome do local', 'nome do órgão'],
    [COL.UNIDADE]:       ['unidade medida', 'unidade de medida', 'unidade', 'und', 'un'],
    [COL.CLASSIFICACAO]: ['classificação', 'classificacao', 'classe', 'classif.'],
    [COL.DOMINIO]:       ['domínio', 'dominio', 'área', 'area'],
    [COL.QUANTIDADE]:    ['quantidade', 'qtd', 'qtde', 'quant'],
    [COL.VALOR_UNIT]:    ['valor unitário', 'valor unitario', 'vl unitário', 'vl_unitario', 'preço unitário', 'preco unitario'],
    [COL.VALOR_TOTAL]:   ['valor total item', 'valor total', 'vl total', 'total'],
    [COL.DATA]:          ['data desejada para contratação', 'data contratacao', 'data para contratação', 'data', 'prazo', 'data desejada'],
    [COL.PRIORIDADE]:    ['grau de prioridade', 'prioridade', 'grau prioridade', 'priority'],
    [COL.SEQUENCIAL]:    ['sequencial', 'seq', 'sequencia', 'nº'],
  }

  function _normH(s) { return String(s ?? '').toLowerCase().trim().replace(/\s+/g, ' ') }

  function _resolverAlias(headerRaw) {
    const h = _normH(headerRaw)
    for (const [col, aliases] of Object.entries(_ALIASES)) {
      if (aliases.includes(h)) return col
    }
    return null
  }

  /* Detecta a linha de cabeçalho (pula títulos como "Nome do Local: ..." acima) */
  function _detectarLinhaHeader(rows) {
    for (let r = 0; r < Math.min(10, rows.length); r++) {
      const row = rows[r]
      let hits = 0
      for (const cell of Object.values(row)) {
        if (_resolverAlias(cell)) hits++
      }
      if (hits >= 3) return r
    }
    return 0
  }

  /* ── Inicialização ── */
  window._addOnOpen = function() {
    _addPopularDropdowns()
    _addLimparForm()
    _addRenderizarFila()
    _addSetModo(_addModo)
  }

  // Acesso aos dados do módulo (PCA selecionado), não o global
  function _addDadosModulo() {
    return window._moduloCtx?.adicionar?.dados || dados
  }

  /* ── Troca de modo: Manual / Planilha ── */
  window._addSetModo = function(modo) {
    _addModo = modo
    const isManual = modo === 'manual'
    const pManual   = document.getElementById('addPainelManual')
    const pPlanilha = document.getElementById('addPainelPlanilha')
    const btnM = document.getElementById('addModoManualBtn')
    const btnP = document.getElementById('addModoPlanilhaBtn')
    if (pManual)   pManual.style.display   = isManual ? '' : 'none'
    if (pPlanilha) pPlanilha.style.display = isManual ? 'none' : ''
    if (btnM) {
      btnM.style.background  = isManual ? '#4361ee' : 'transparent'
      btnM.style.color       = isManual ? '#fff'    : 'var(--text-muted)'
      btnM.style.boxShadow   = isManual ? '0 2px 8px #4361ee33' : 'none'
    }
    if (btnP) {
      btnP.style.background  = !isManual ? '#4361ee' : 'transparent'
      btnP.style.color       = !isManual ? '#fff'    : 'var(--text-muted)'
      btnP.style.boxShadow   = !isManual ? '0 2px 8px #4361ee33' : 'none'
    }
  }

  /* ── Dropdowns ── */
  function _addPopularDropdowns() {
    const _dm      = _addDadosModulo()
    const locais   = [...new Set(_dm.map(r => norm(r[COL.LOCAL])).filter(Boolean))].sort()
    const classifs = [...new Set(_dm.map(r => r[COL.CLASSIFICACAO]).filter(Boolean))].sort()
    const _popular = (id, opcoes, enriquecerLocal = false) => {
      const sel = document.getElementById(id)
      if (!sel) return
      const atual = sel.value
      sel.innerHTML = '<option value="">— selecione —</option>'
      opcoes.forEach(v => {
        const op = document.createElement('option')
        op.value = v
        op.textContent = enriquecerLocal ? _localLabel(v) : v
        sel.appendChild(op)
      })
      if (atual) sel.value = atual
    }
    _popular('addF-local',   locais,   true)
    _popular('addF-classif', classifs)
    // Aplica lock do filtro global de repartição após popular
    if (typeof window._reptAplicarLockAdicionar === "function") window._reptAplicarLockAdicionar()
  }

  /* ── Sequencial provisório ── */
  function _addBaseSeq() {
    const _dm = _addDadosModulo()
    if (!_dm.length) return 0
    for (let i = _dm.length - 1; i >= 0; i--) {
      const s = parseFloat(_dm[i][COL.SEQUENCIAL])
      if (!isNaN(s) && s > 0) return s
    }
    return 0
  }
  function _addProximoSeqForm() { return _addBaseSeq() + _fila.length + 1 }
  function _addAtualizarSeqDisplay() {
    const el = document.getElementById('addSeqNum')
    if (el) el.textContent = _addProximoSeqForm()
  }

  /* ── Tipo de controle ── */
  window._addSetTipo = function(tipo) {
    _addTipoControle = tipo
    document.querySelectorAll('#cfgSec-adicionar-itens [data-tipo]').forEach(btn => {
      const isAtivo = btn.dataset.tipo === tipo
      btn.style.borderColor = isAtivo ? TIPO_COR[tipo] : 'var(--border)'
      btn.style.background  = isAtivo ? TIPO_COR[tipo] + '18' : 'var(--surface2)'
      btn.querySelector('div:nth-child(2)').style.color = isAtivo ? TIPO_COR[tipo] : 'var(--text-muted)'
    })
  }

  /* ── Cálculo de valor total ── */
  function _addGetVlUnit() {
    const v = (document.getElementById('addF-vlUnit')?.value || '').replace(/R\$\s*/g, '').trim()
    if (/^[\d.]+,\d{1,2}$/.test(v)) return parseFloat(v.replace(/\./g, '').replace(',', '.')) || 0
    return parseFloat(v.replace(/[^0-9.]/g, '')) || 0
  }
  window._addVlUnitFoco = function(el) {
    const n = _addGetVlUnit()
    el.value = n > 0 ? String(n).replace('.', ',') : ''
  }
  window._addVlUnitBlur = function(el) {
    const n = _addGetVlUnit()
    el.value = n > 0 ? n.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' }) : ''
    _addCalcTotal()
  }
  window._addCalcTotal = function() {
    const qtd  = parseFloat(document.getElementById('addF-qtd')?.value) || 0
    const disp = document.getElementById('addF-vlTotal-display')
    if (disp) disp.textContent = formatBRL(qtd * _addGetVlUnit())
  }

  /* ── Validação do formulário manual ── */
  function _addValidarForm() {
    const g = id => (document.getElementById(id)?.value || '').trim()
    if (!g('addF-produto')) return 'Produto / nomenclatura é obrigatório.'
    if (!g('addF-local'))   return 'Local / secretaria é obrigatório.'
    if ((parseFloat(g('addF-qtd')) || 0) <= 0) return 'Quantidade deve ser maior que zero.'
    return null
  }

  /* ── Limpar formulário manual (mantém fila) ── */
  window._addLimparForm = function() {
    const g = id => document.getElementById(id)
    ;['addF-produto','addF-codigo','addF-unidade','addF-data','addF-proto','addF-dfd']
      .forEach(id => { if (g(id)) g(id).value = '' })
    ;['addF-local','addF-classif','addF-dominio'].forEach(id => { if (g(id)) g(id).value = '' })
    if (g('addF-prior'))          g('addF-prior').value  = 'ALTA'
    if (g('addF-qtd'))            g('addF-qtd').value    = ''
    if (g('addF-vlUnit'))         g('addF-vlUnit').value = ''
    if (g('addF-vlTotal-display')) g('addF-vlTotal-display').textContent = 'R$ 0,00'
    _addTipoControle = ''
    _addSetTipo('')
    _addAtualizarSeqDisplay()
    _addSetFormStatus('')
  }

  /* ── Status do formulário ── */
  function _addSetFormStatus(msg) {
    const el = document.getElementById('addFormStatus')
    if (!el) return
    el.style.display = msg ? '' : 'none'
    el.textContent   = msg
  }

  /* ── Status de envio ── */
  function _addSetStatus(msg, tipo, isHtml) {
    const el = document.getElementById('addStatus')
    if (!el) return
    el.style.display     = msg ? '' : 'none'
    if (isHtml) el.innerHTML = msg; else el.textContent = msg
    el.style.color       = tipo === 'erro' ? '#ef4444' : tipo === 'ok' ? '#10b981' : 'var(--text-muted)'
    el.style.borderColor = tipo === 'erro' ? '#ef444433' : tipo === 'ok' ? '#10b98133' : 'var(--border)'
    el.style.background  = tipo === 'erro' ? '#ef444408' : tipo === 'ok' ? '#10b98108' : 'var(--surface2)'
  }

  /* ── Adicionar item (modo manual) ── */
  window._addAdicionarNaFila = function() {
    const erro = _addValidarForm()
    if (erro) { _addSetFormStatus('<i data-lucide="alert-triangle" style="width:14px;height:14px;flex-shrink:0;"></i> ' + erro); return }
    _addSetFormStatus('')
    const g      = id => (document.getElementById(id)?.value || '').trim()
    const qtd    = parseFloat(g('addF-qtd')) || 0
    const vlUnit = _addGetVlUnit()
    _fila.push({
      [COL.LOCAL]:          g('addF-local'),
      [COL.SEQUENCIAL]:     _addProximoSeqForm(),
      [COL.CODIGO]:         g('addF-codigo'),
      [COL.PRODUTO]:        g('addF-produto'),
      [COL.UNIDADE]:        g('addF-unidade'),
      [COL.CLASSIFICACAO]:  g('addF-classif'),
      [COL.DOMINIO]:        g('addF-dominio'),
      [COL.QUANTIDADE]:     qtd,
      [COL.VALOR_UNIT]:     vlUnit,
      [COL.VALOR_TOTAL]:    qtd * vlUnit,
      [COL.DATA]:           g('addF-data'),
      [COL.PRIORIDADE]:     g('addF-prior'),
      [COL.ID_PROTO]:       g('addF-proto'),
      [COL.DFD]:            g('addF-dfd'),
      [COL.SALDO_UTIL]:     '',
      [COL.QTDE_UTIL]:      '',
      [COL.TIPO_CONTROLE]:  _addTipoControle,
      [COL.DT_ATUALIZACAO]: '',
      _origem: 'manual',
    })
    _addRenderizarFila()
    _addLimparForm()
    mostrarToast('Item adicionado à fila!')
  }

  /* ════════════════════════════════════════════
     IMPORTAÇÃO VIA PLANILHA
  ════════════════════════════════════════════ */

  /* Drag & drop */
  window._addHandleDrop = function(e) {
    e.preventDefault()
    const dz = document.getElementById('addDropZone')
    if (dz) { dz.style.borderColor = 'var(--border)'; dz.style.background = 'var(--surface2)' }
    const file = e.dataTransfer.files[0]
    if (file) _addProcessarArquivo(file)
  }

  /* Processar arquivo XLSX/XLS */
  window._addProcessarArquivo = function(file) {
    if (!file) return
    const ext = file.name.split('.').pop().toLowerCase()
    if (!['xlsx','xls'].includes(ext)) {
      mostrarToast('Envie um arquivo .xlsx ou .xls', 'erro'); return
    }
    const reader = new FileReader()
    reader.onerror = () => mostrarToast('Não foi possível ler o arquivo.', 'erro')
    reader.onload = function(evt) {
      try {
        const wb   = XLSX.read(new Uint8Array(evt.target.result), { type: 'array', cellDates: false })
        const ws   = wb.Sheets[wb.SheetNames[0]]
        const rows = XLSX.utils.sheet_to_json(ws, { header: 1, defval: '' })
        _addInterpretarPlanilha(rows, file.name)
      } catch (err) {
        mostrarToast('Erro ao ler planilha: ' + err.message, 'erro')
        console.error(err)
      }
    }
    reader.readAsArrayBuffer(file)
  }

  /* Interpreta as linhas brutas: encontra o cabeçalho e mapeia colunas */
  function _addInterpretarPlanilha(rows, fileName) {
    /* 1. Encontrar a linha de cabeçalho */
    let headerRowIdx = -1
    let colMap = {}  // índice de coluna → chave COL.*

    for (let r = 0; r < Math.min(12, rows.length); r++) {
      const row = rows[r]
      let hits  = 0
      const tempMap = {}
      row.forEach((cell, ci) => {
        const col = _resolverAlias(cell)
        if (col) { tempMap[ci] = col; hits++ }
      })
      if (hits >= 3) { headerRowIdx = r; colMap = tempMap; break }
    }

    if (headerRowIdx === -1) {
      mostrarToast('Não foi possível identificar o cabeçalho da planilha.', 'warn'); return
    }

    /* 2. Identificar colunas obrigatórias faltando */
    const mapeadas = new Set(Object.values(colMap))
    const faltando = [COL.PRODUTO, COL.QUANTIDADE, COL.VALOR_UNIT]
      .filter(c => !mapeadas.has(c))
      .map(c => Object.keys(COL).find(k => COL[k] === c) || c)

    const avisoEl = document.getElementById('addColunasAviso')
    if (avisoEl) {
      if (faltando.length > 0) {
        avisoEl.style.display = ''
        avisoEl.innerHTML = '<i data-lucide="alert-triangle" style="width:14px;height:14px;flex-shrink:0;"></i> Colunas não identificadas: <strong>' + faltando.join(', ') + '</strong>. Esses campos ficarão em branco.'
      } else {
        avisoEl.style.display = 'none'
      }
    }

    /* 3. Extrair itens de dados */
    _planilhaItens = []
    for (let r = headerRowIdx + 1; r < rows.length; r++) {
      const row = rows[r]
      if (row.every(c => c === '' || c == null)) continue  // linha vazia

      const item = {}
      for (const [ciStr, colKey] of Object.entries(colMap)) {
        let v = row[parseInt(ciStr)]

        /* Normalizar datas: número serial Excel ou objeto Date */
        if (colKey === COL.DATA) {
          if (typeof v === 'number') {
            try {
              const d = XLSX.SSF.parse_date_code(v)
              v = d ? String(d.m).padStart(2,'0') + '/' + d.y : ''
            } catch { v = '' }
          } else if (v instanceof Date) {
            v = String(v.getMonth()+1).padStart(2,'0') + '/' + v.getFullYear()
          } else if (v && /\d{2}\/\d{2}\/\d{4}/.test(String(v))) {
            const parts = String(v).split('/')
            v = parts[1] + '/' + parts[2]  // converte DD/MM/AAAA → MM/AAAA
          }
        }
        /* Normalizar prioridade */
        if (colKey === COL.PRIORIDADE && v) v = String(v).toUpperCase().trim()

        item[colKey] = v !== '' && v != null ? v : ''
      }

      /* Calcular valor total se ausente ou for fórmula */
      const qt  = parseFloat(item[COL.QUANTIDADE]) || 0
      const vu  = parseFloat(item[COL.VALOR_UNIT])  || 0
      const vtRaw = parseFloat(item[COL.VALOR_TOTAL])
      item[COL.VALOR_TOTAL] = (!isNaN(vtRaw) && vtRaw > 0) ? vtRaw : qt * vu

      /* Campos não presentes na planilha → string vazia */
      ;[COL.ID_PROTO, COL.DFD, COL.SALDO_UTIL, COL.QTDE_UTIL, COL.TIPO_CONTROLE, COL.DT_ATUALIZACAO]
        .forEach(c => { if (item[c] == null) item[c] = '' })

      if (item[COL.PRODUTO]) _planilhaItens.push(item)
    }

    /* 4. Atualizar UI */
    const infoEl = document.getElementById('addArquivoInfo')
    const nomeEl = document.getElementById('addArquivoNome')
    const metaEl = document.getElementById('addArquivoMeta')
    const prevEl = document.getElementById('addPreviewPlanilha')

    if (nomeEl) nomeEl.textContent = fileName
    if (metaEl) metaEl.textContent = _planilhaItens.length + ' item(s) encontrado(s) · cabeçalho na linha ' + (headerRowIdx + 1)
    if (infoEl) infoEl.style.display = 'flex'

    _addRenderizarPreviewPlanilha()
    if (prevEl) prevEl.style.display = _planilhaItens.length > 0 ? '' : 'none'
    if (_planilhaItens.length === 0) mostrarToast('Nenhum item válido encontrado na planilha.', 'warn')
  }

  /* Renderiza a tabela de pré-visualização */
  function _addRenderizarPreviewPlanilha() {
    const tbody = document.getElementById('addPreviewTbody')
    if (!tbody) return
    tbody.innerHTML = _planilhaItens.map((item, i) => {
      const prio = String(item[COL.PRIORIDADE] || '').toUpperCase()
      const cor  = PRIO_COR[prio] || 'var(--text-muted)'
      return `<tr style="border-bottom:1px solid var(--border);background:${i%2===0?'':'var(--row-even)'};">
        <td style="padding:7px 10px;color:var(--text-muted);font-size:11px;font-family:monospace;">${i+1}</td>
        <td style="padding:7px 10px;max-width:220px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-size:11px;" title="${item[COL.PRODUTO]||''}">${item[COL.PRODUTO]||'—'}</td>
        <td style="padding:7px 10px;font-size:11px;color:var(--text-muted);">${item[COL.UNIDADE]||'—'}</td>
        <td style="padding:7px 10px;font-size:11px;color:var(--text-muted);white-space:nowrap;">${item[COL.CLASSIFICACAO]||'—'}</td>
        <td style="padding:7px 10px;font-size:11px;color:var(--text-muted);white-space:nowrap;">${item[COL.DOMINIO]||'—'}</td>
        <td style="padding:7px 10px;font-size:11px;text-align:right;white-space:nowrap;">${item[COL.QUANTIDADE]||'—'}</td>
        <td style="padding:7px 10px;font-size:11px;font-family:monospace;text-align:right;white-space:nowrap;">${formatBRL(parseFloat(item[COL.VALOR_UNIT])||0)}</td>
        <td style="padding:7px 10px;font-size:11px;font-family:monospace;font-weight:700;text-align:right;white-space:nowrap;color:var(--accent);">${formatBRL(parseFloat(item[COL.VALOR_TOTAL])||0)}</td>
        <td style="padding:7px 10px;font-size:11px;color:var(--text-muted);white-space:nowrap;">${item[COL.DATA]||'—'}</td>
        <td style="padding:7px 10px;">
          ${prio ? `<span style="background:${cor}18;color:${cor};padding:2px 7px;border-radius:4px;font-size:10px;font-weight:800;">${prio}</span>` : '—'}
        </td>
      </tr>`
    }).join('')
  }

  /* Mover todos os itens da planilha para a fila */
  window._addImportarTodos = function() {
    if (_planilhaItens.length === 0) return
    _planilhaItens.forEach(item => {
      item[COL.SEQUENCIAL] = _addProximoSeqForm() + _fila.length  // corrige dentro do loop
      item._origem = 'planilha'
      _fila.push({ ...item })
    })
    /* Recalcula todos os sequenciais de uma vez */
    const base = _addBaseSeq()
    _fila.forEach((it, i) => { it[COL.SEQUENCIAL] = base + i + 1 })
    _addRenderizarFila()
    mostrarToast('' + _planilhaItens.length + ' item(s) adicionado(s) à fila!')
    _addLimparArquivo()
  }

  /* Limpa o painel de planilha */
  window._addLimparArquivo = function() {
    _planilhaItens = []
    const ids = ['addArquivoInfo','addColunasAviso','addPreviewPlanilha']
    ids.forEach(id => {
      const el = document.getElementById(id)
      if (el) el.style.display = 'none'
    })
    const fi = document.getElementById('addFileInput')
    if (fi) fi.value = ''
    const tbody = document.getElementById('addPreviewTbody')
    if (tbody) tbody.innerHTML = ''
  }

  /* ════════════════════════════════════════════
     FILA — OPERAÇÕES COMPARTILHADAS
  ════════════════════════════════════════════ */

  /* Remover item da fila */
  window._addRemoverDaFila = function(idx) {
    _fila.splice(idx, 1)
    const base = _addBaseSeq()
    _fila.forEach((item, i) => { item[COL.SEQUENCIAL] = base + i + 1 })
    _addRenderizarFila()
    _addAtualizarSeqDisplay()
  }

  /* Limpar toda a fila */
  window._addLimparFila = function() {
    if (_fila.length > 0 && !confirm('Limpar todos os ' + _fila.length + ' item(s) da fila?')) return
    _fila = []
    _addRenderizarFila()
    _addAtualizarSeqDisplay()
  }

  /* Regras de validação por item */
  const CAMPOS_OBRIGATORIOS = [
    { col: COL.PRODUTO,       label: 'Produto / Nomenclatura' },
    { col: COL.LOCAL,         label: 'Local / Secretaria'     },
    { col: COL.CLASSIFICACAO, label: 'Classificação'          },
    { col: COL.QUANTIDADE,    label: 'Quantidade'             },
    { col: COL.VALOR_UNIT,    label: 'Valor Unitário'         },
    { col: COL.DATA,          label: 'Data Contratação'       },
    { col: COL.ID_PROTO,      label: 'ID Protocolo'           },
    { col: COL.DFD,           label: 'DFD'                    },
  ]
  function _addValidarItem(item) {
    return CAMPOS_OBRIGATORIOS
      .filter(f => !item[f.col] && item[f.col] !== 0)
      .map(f => f.label)
  }

  /* Renderiza a tabela da fila */
  function _addRenderizarFila() {
    const wrapper  = document.getElementById('addFilaWrapper')
    const tbody    = document.getElementById('addFilaTbody')
    const contador = document.getElementById('addFilaContador')
    const total    = document.getElementById('addFilaTotal')
    if (!wrapper || !tbody) return
    wrapper.style.display = _fila.length > 0 ? '' : 'none'
    if (contador) contador.textContent = _fila.length
    const somaTotal = _fila.reduce((s, item) => s + (parseFloat(item[COL.VALOR_TOTAL]) || 0), 0)
    if (total) total.textContent = formatBRL(somaTotal)

    tbody.innerHTML = _fila.map((item, idx) => {
      const incompletos = _addValidarItem(item)
      const temErro     = incompletos.length > 0
      const origem      = item._origem === 'planilha' ? '<i data-lucide="upload" style="width:13px;height:13px;flex-shrink:0;"></i>' : ''
      const alertaBadge = temErro
        ? `<span title="Campos incompletos: ${incompletos.join(', ')}"
             style="display:inline-flex;align-items:center;justify-content:center;width:18px;height:18px;border-radius:50%;background:#ef4444;color:#fff;font-size:10px;font-weight:800;margin-left:6px;flex-shrink:0;">!</span>`
        : `<span style="display:inline-flex;align-items:center;justify-content:center;width:18px;height:18px;border-radius:50%;background:#10b98122;color:#10b981;font-size:11px;margin-left:6px;flex-shrink:0;"></span>`
      return `<tr data-idx="${idx}"
          style="border-bottom:1px solid var(--border);cursor:pointer;transition:background .12s;${temErro ? 'background:#ef444408;' : ''}"
          onclick="_addAbrirPreview(${idx})"
          onmouseover="this.style.background='var(--hover)'"
          onmouseout="this.style.background='${temErro ? '#ef444408' : ''}'">
        <td style="padding:9px 12px;font-family:monospace;font-weight:800;font-size:12px;color:#4361ee;white-space:nowrap;">${item[COL.SEQUENCIAL]}</td>
        <td style="padding:9px 12px;font-size:12px;max-width:260px;">
          <div style="display:flex;align-items:center;">
            <span style="margin-right:4px;font-size:11px;">${origem}</span>
            <span style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">${item[COL.PRODUTO] || '—'}</span>
            ${alertaBadge}
          </div>
        </td>
        <td style="padding:9px 12px;font-size:12px;color:var(--text-muted);white-space:nowrap;">${item[COL.LOCAL] || '—'}</td>
        <td style="padding:9px 12px;font-size:11px;color:var(--text-muted);white-space:nowrap;max-width:140px;overflow:hidden;text-overflow:ellipsis;">${item[COL.CLASSIFICACAO] || '—'}</td>
        <td style="padding:9px 12px;font-size:12px;text-align:right;white-space:nowrap;">${item[COL.QUANTIDADE] || '—'}</td>
        <td style="padding:9px 12px;font-size:12px;font-family:monospace;font-weight:700;text-align:right;white-space:nowrap;color:var(--text);">${formatBRL(parseFloat(item[COL.VALOR_TOTAL]) || 0)}</td>
        <td style="padding:9px 12px;text-align:center;" onclick="event.stopPropagation()">
          <button onclick="_addRemoverDaFila(${idx})"
            title="Remover da fila"
            style="width:26px;height:26px;border:none;border-radius:6px;background:#ef444418;color:#ef4444;cursor:pointer;font-size:14px;line-height:1;transition:background .15s;"
            onmouseover="this.style.background='#ef444433'" onmouseout="this.style.background='#ef444418'">×</button>
        </td>
      </tr>`
    }).join('')
    _addAtualizarSeqDisplay()
  }

  /* ── Modal pré-visualização de item ── */
  window._addAbrirPreview = function(idx) {
    const item = _fila[idx]
    if (!item) return
    const incompletos = _addValidarItem(item)
    document.getElementById('addPreviewSeq').textContent =
      'Seq. ' + item[COL.SEQUENCIAL] + ' — posição ' + (idx + 1) + ' na fila'

    const _campo = (label, valor, destaque) => {
      const vazio  = !valor && valor !== 0
      const corVal = vazio ? '#ef4444' : 'var(--text)'
      const txtVal = vazio ? '<i data-lucide="alert-triangle" style="width:14px;height:14px;flex-shrink:0;"></i> Não preenchido' : valor
      return `<div>
        <div style="font-size:10px;font-weight:700;letter-spacing:.8px;text-transform:uppercase;color:var(--text-muted);margin-bottom:3px;">${label}</div>
        <div style="font-size:13px;font-weight:${vazio?'600':destaque?'700':'400'};color:${destaque&&!vazio?destaque:corVal};
          padding:7px 10px;background:${vazio?'#ef444410':'var(--surface2)'};border-radius:7px;border:1px solid ${vazio?'#ef444433':'var(--border)'};">
          ${txtVal}
        </div>
      </div>`
    }
    const _secao = (titulo, cor, campos) => `
      <div>
        <div style="font-size:10px;font-weight:800;letter-spacing:1.2px;text-transform:uppercase;color:${cor};margin-bottom:10px;display:flex;align-items:center;gap:6px;">
          <span style="width:14px;height:2px;background:${cor};display:inline-block;border-radius:2px;"></span>${titulo}
        </div>
        <div style="display:grid;grid-template-columns:${campos.length>1?'1fr 1fr':'1fr'};gap:10px;">
          ${campos.join('')}
        </div>
      </div>`

    const vlUnit  = item[COL.VALOR_UNIT]  ? formatBRL(parseFloat(item[COL.VALOR_UNIT]))  : ''
    const vlTotal = item[COL.VALOR_TOTAL] ? formatBRL(parseFloat(item[COL.VALOR_TOTAL])) : ''

    document.getElementById('addPreviewBody').innerHTML = [
      incompletos.length > 0 ? `
        <div style="padding:12px 14px;background:#ef444412;border:1.5px solid #ef444433;border-radius:10px;display:flex;gap:10px;align-items:flex-start;">
          <span style="font-size:18px;flex-shrink:0;"><i data-lucide="alert-triangle" style="width:14px;height:14px;flex-shrink:0;"></i></span>
          <div>
            <div style="font-size:13px;font-weight:700;color:#ef4444;margin-bottom:4px;">Campos obrigatórios não preenchidos</div>
            <div style="font-size:12px;color:#ef4444;opacity:.85;">${incompletos.join(' · ')}</div>
          </div>
        </div>` : `
        <div style="padding:10px 14px;background:#10b98112;border:1.5px solid #10b98133;border-radius:10px;display:flex;gap:8px;align-items:center;">
          <span style="font-size:16px;"><i data-lucide="check-circle" style="width:14px;height:14px;flex-shrink:0;"></i></span>
          <span style="font-size:13px;font-weight:600;color:#10b981;">Todos os campos obrigatórios preenchidos</span>
        </div>`,
      _secao('Identificação', '#4361ee', [
        _campo('Produto / Nomenclatura', item[COL.PRODUTO]),
        _campo('Código',                 item[COL.CODIGO]),
        _campo('Local / Secretaria',     item[COL.LOCAL]),
        _campo('Unidade de Medida',      item[COL.UNIDADE]),
      ]),
      _secao('Categorização', '#7c3aed', [
        _campo('Classificação', item[COL.CLASSIFICACAO]),
        _campo('Domínio',       item[COL.DOMINIO]),
      ]),
      _secao('Valores & Prazo', '#f59e0b', [
        _campo('Quantidade',       item[COL.QUANTIDADE]),
        _campo('Valor Unitário',   vlUnit   || item[COL.VALOR_UNIT]),
        _campo('Valor Total',      vlTotal  || item[COL.VALOR_TOTAL]),
        _campo('Data Contratação', item[COL.DATA]),
        _campo('Prioridade',       item[COL.PRIORIDADE]),
      ]),
      _secao('Referência', '#06b6d4', [
        _campo('ID Protocolo', item[COL.ID_PROTO]),
        _campo('DFD',          item[COL.DFD]),
      ]),
      item[COL.TIPO_CONTROLE] ? _secao('Tipo de Controle', '#8b5cf6', [
        _campo('Tipo', item[COL.TIPO_CONTROLE]),
      ]) : '',
    ].join('')

    const btnRem  = document.getElementById('addPreviewBtnRemover')
    const btnEdit = document.getElementById('addPreviewBtnEditar')
    if (btnRem)  btnRem.onclick  = () => { _addFecharPreview(); _addRemoverDaFila(idx) }
    if (btnEdit) btnEdit.onclick = () => { _addFecharPreview(); _addCarregarItemNoForm(idx) }

    document.getElementById('addPreviewModal').style.display = 'flex'
  }

  window._addFecharPreview = function() {
    const modal = document.getElementById('addPreviewModal')
    if (modal) modal.style.display = 'none'
  }

  /* Carrega item da fila de volta no formulário para edição */
  function _addCarregarItemNoForm(idx) {
    const item = _fila[idx]
    if (!item) return
    const set = (id, v) => { const el = document.getElementById(id); if (el) el.value = v ?? '' }
    set('addF-produto', item[COL.PRODUTO])
    set('addF-codigo',  item[COL.CODIGO])
    set('addF-unidade', item[COL.UNIDADE])
    set('addF-local',   item[COL.LOCAL])
    set('addF-prior',   item[COL.PRIORIDADE] || 'ALTA')
    set('addF-classif', item[COL.CLASSIFICACAO])
    set('addF-dominio', item[COL.DOMINIO])
    set('addF-qtd',     item[COL.QUANTIDADE])
    set('addF-data',    item[COL.DATA])
    set('addF-proto',   item[COL.ID_PROTO])
    set('addF-dfd',     item[COL.DFD])
    const vlUnit = parseFloat(item[COL.VALOR_UNIT]) || 0
    set('addF-vlUnit', vlUnit > 0 ? vlUnit.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' }) : '')
    _addCalcTotal()
    _addSetTipo(item[COL.TIPO_CONTROLE] || '')
    _fila.splice(idx, 1)
    const base = _addBaseSeq()
    _fila.forEach((it, i) => { it[COL.SEQUENCIAL] = base + i + 1 })
    _addRenderizarFila()
    _addAtualizarSeqDisplay()
    _addSetModo('manual')
    const el = document.getElementById('addF-produto')
    if (el) el.focus()
    mostrarToast('Item carregado no formulário para edição.')
  }

  // Fecha modal ao clicar no backdrop
  document.getElementById('addPreviewModal').addEventListener('click', e => {
    if (e.target === document.getElementById('addPreviewModal')) _addFecharPreview()
  })

  /* ── Salvar todos os itens da fila ── */
  window._addSalvarTodos = async function() {
    if (_fila.length === 0) { mostrarToast('A fila está vazia.', 'warn'); return }
    if (!WEBAPP_URL)        { mostrarToast('Web App não configurado.', 'erro'); return }

    const problemas = _fila
      .map((item, idx) => ({ idx, seq: item[COL.SEQUENCIAL], campos: _addValidarItem(item) }))
      .filter(p => p.campos.length > 0)

    if (problemas.length > 0) {
      problemas.forEach(p => {
        const tr = document.querySelector(`#addFilaTbody tr[data-idx="${p.idx}"]`)
        if (tr) tr.style.outline = '2px solid #ef4444'
      })
      const lista = problemas.slice(0, 5)
        .map(p => `<div style="margin-top:5px;"><strong style="font-family:monospace;color:#dc2626;">Seq.${p.seq}:</strong> ${p.campos.join(', ')}</div>`)
        .join('')
      const extra = problemas.length > 5
        ? `<div style="margin-top:4px;opacity:.7;">... e mais ${problemas.length - 5} item(s)</div>` : ''
      _addSetStatus(
        `<div style="font-weight:700;margin-bottom:4px;"><i data-lucide="alert-triangle" style="width:14px;height:14px;flex-shrink:0;"></i> ${problemas.length} item(s) com campos obrigatórios incompletos:</div>` +
        lista + extra +
        `<div style="margin-top:8px;font-size:11px;opacity:.8;">Clique em cada item da fila para ver e corrigir.</div>`,
        'erro', true
      )
      return
    }

    const btn = document.getElementById('addBtnSalvar')
    if (btn) { btn.disabled = true; btn.textContent = 'Salvando...' }
    _addSetStatus('Enviando ' + _fila.length + ' item(s)...', '')

    const base = _addBaseSeq()
    _fila.forEach((item, i) => { item[COL.SEQUENCIAL] = base + i + 1 })

    let salvos = 0
    const erros = []
    const _addCtxDados = _pcaDadosDoSelector("addPcaSelector")
    const _dmAdd = _addDadosModulo()

    // ── Fluxo de Aprovação: envia para PREVIA_ADICIONADOS ─────
    if (window._aprovacaoAtiva) {
      let enviados = 0
      for (const item of _fila) {
        const linhaValores = COLUNAS_ADD.map(col => item[col] ?? '')
        await new Promise(resolve => {
          window._aprovEnviarAdicao(
            _addCtxDados.sheetId, _addCtxDados.aba,
            COLUNAS_ADD, linhaValores,
            () => { enviados++; resolve() },
            (e) => { erros.push('Seq.' + item[COL.SEQUENCIAL] + ': ' + e.message); resolve() }
          )
        })
      }
      if (erros.length === 0) {
        _fila = []
        _addRenderizarFila()
        _addLimparForm()
        _addSetStatus('' + enviados + ' item(s) enviado(s) para aprovação!', 'ok')
        mostrarToast({
          title: enviados + ' item(s) enviados para aprovação',
          sub  : 'Aguardando validação na aba Aprovação antes de serem gravados'
        }, 'ok')
        if (typeof window.aprovCarregarContagem === 'function') window.aprovCarregarContagem()
      } else {
        _addSetStatus('<i data-lucide="alert-triangle" style="width:14px;height:14px;flex-shrink:0;"></i> ' + enviados + ' enviado(s), ' + erros.length + ' erro(s).', 'erro')
        mostrarToast('' + erros.length + ' item(s) com erro ao enviar para aprovação.', 'warn')
      }
      if (btn) { btn.disabled = false; btn.textContent = '<i data-lucide="save" style="width:14px;height:14px;flex-shrink:0;"></i> Salvar todos' }
      return
    }

    // ── Fluxo direto (sem aprovação) ─────────────────────────
    for (const item of _fila) {
      const linhaValores = COLUNAS_ADD.map(col => item[col] ?? '')
      const url = WEBAPP_URL
        + '?acao=adicionarItem'
        + '&sheetId=' + encodeURIComponent(_addCtxDados.sheetId)
        + '&aba='     + encodeURIComponent(_addCtxDados.aba)
        + '&dados='   + encodeURIComponent(JSON.stringify(linhaValores))
        + '&colunas=' + encodeURIComponent(JSON.stringify(COLUNAS_ADD))
      try {
        await fetch(url, { method: 'GET', mode: 'no-cors' })
        _dmAdd.push({ ...item })
        salvos++
      } catch (e) {
        erros.push('Seq.' + item[COL.SEQUENCIAL] + ': ' + e.message)
      }
    }

    if (erros.length === 0) {
      _fila = []
      _addRenderizarFila()
      _addLimparForm()
      _addSetStatus('<i data-lucide="check-circle" style="width:14px;height:14px;flex-shrink:0;"></i> ' + salvos + ' item(s) salvo(s) com sucesso!', 'ok')
      mostrarToast({
        title: salvos + ' item(s) adicionados',
        sub  : 'Gravados em DADOSPCA · histórico em HISTORICO_ADICIONADOS'
      }, 'ok')
    } else {
      _addSetStatus('<i data-lucide="alert-triangle" style="width:14px;height:14px;flex-shrink:0;"></i> ' + salvos + ' salvo(s), ' + erros.length + ' erro(s).', 'erro')
      mostrarToast('' + erros.length + ' item(s) com erro.', 'warn')
    }
    if (btn) { btn.disabled = false; btn.textContent = '<i data-lucide="save" style="width:14px;height:14px;flex-shrink:0;"></i> Salvar todos' }
  }

})()

/* Hook: ao abrir Adicionar Itens — carrega dados do PCA selecionado */
const _cfgMostrarSecaoOrig3 = cfgMostrarSecao
cfgMostrarSecao = function(id) {
  _cfgMostrarSecaoOrig3(id)
  if (id === 'adicionar-itens') {
    const ctx = window._moduloCtx?.adicionar
    const sel = document.getElementById("addPcaSelector")
    const pcaAtivo = typeof pcaGetAtivo === "function" ? pcaGetAtivo() : null

    if (ctx?.dados && ctx?.pca && sel && ctx.pca.id === sel.value) {
      _addOnOpen(); return
    }

    // sel.value já sincronizado via cfgGlobalTrocarPca

    const pca = (typeof pcaGetLista === "function" ? pcaGetLista().filter(p => p.ativoConfig !== false) : [])
      .find(p => p.id === (sel?.value || "")) || (pcaAtivo?.ativoConfig !== false ? pcaAtivo : null)
    if (!pca) { mostrarToast("Nenhum PCA ativo configurado.", "warn"); return }

    const st = document.getElementById("addPcaStatus")
    if (st) st.textContent = "Carregando..."
    carregarDadosDoPca(pca).then(dadosPca => {
      window._moduloCtx.adicionar = { pca, dados: dadosPca }
      if (st) st.textContent = "" + (pca.aba || "DADOSPCA") + " — " + dadosPca.length + " itens"
      _addOnOpen()
    }).catch(e => {
      if (st) st.textContent = "" + e.message
      mostrarToast("Erro ao carregar: " + e.message, "erro")
    })
  }
}

/* ══════════════════════════════════════════════════════════════
   MÓDULO EXCLUIR ITENS
   - Mesmo sistema de filtros de Editar Itens
   - Seleção múltipla com checkbox
   - Exclusão move linhas para planilha HISTORICO_EXCLUIDOS
   - Controle por Sequencial: garante integridade referencial
   ══════════════════════════════════════════════════════════════ */
;(function() {

  const PG = 50

  /* ── Estado interno ── */
  let _itens     = []   // espelho de dados[] com __localIdx
  let _filtrados = []
  let _pagAtual  = 0
  const _selecionados = new Set()  // localIdx dos itens marcados

  /* ── Inicialização ── */
  window._exclOnOpen = function() {
    const ctx         = window._moduloCtx?.excluir
    const dadosModulo = ctx?.dados || []
    _itens = dadosModulo.map((r, i) => ({ ...r, __localIdx: i }))
    _exclPopularFiltros()
    _exclFiltrarInterno()
    _exclRenderizar()

    // Atualiza label dinâmico da aba de destino
    const nomeAba = document.getElementById("exclAbaDestino")
    if (nomeAba && ctx?.pca) {
      nomeAba.textContent = "HISTORICO_EXCLUIDOS"
    }

    // Atualiza contador
    const cnt = document.getElementById("exclContador")
    if (cnt) cnt.textContent = dadosModulo.length.toLocaleString("pt-BR") + " item(s)"
  }

  /* Popula dropdowns com valores únicos */
  function _exclPopularFiltros() {
    // Quando há repartição ativa, restringe dropdowns e dados à repartição selecionada
    const reptFiltro = window._reptFiltroAtivo
    const _base = reptFiltro
      ? _itens.filter(r => norm(r[COL.LOCAL]) === norm(reptFiltro.codigo))
      : _itens

    const locais   = [...new Set(_base.map(r => norm(r[COL.LOCAL])).filter(Boolean))].sort()
    const classifs = [...new Set(_base.map(r => r[COL.CLASSIFICACAO]).filter(Boolean))].sort()

    const _popular = (id, placeholder, opcoes, enriquecerLocal = false) => {
      const sel = document.getElementById(id)
      if (!sel) return
      sel.innerHTML = `<option value="">${placeholder}</option>`
      opcoes.forEach(v => {
        const op = document.createElement("option")
        op.value = v
        op.textContent = enriquecerLocal ? _localLabel(v) : v
        sel.appendChild(op)
      })
    }

    // Com repartição ativa: trava LOCAL com apenas a opção da repartição
    const selLocal = document.getElementById("exclFiltroLocal")
    if (reptFiltro && selLocal) {
      selLocal.innerHTML = `<option value="${reptFiltro.codigo}">${reptFiltro.codigo}</option>`
      selLocal.value    = reptFiltro.codigo
      selLocal.disabled = true
      selLocal.classList.add("rept-locked")
      const lbl = document.getElementById("exclFiltroLocalLockBadge")
      if (lbl) {
        lbl.innerHTML = typeof _reptLockBadge === "function"
          ? _reptLockBadge(reptFiltro.codigo, reptFiltro.nome)
          : reptFiltro.codigo
        lbl.style.display = "inline-flex"
      }
    } else {
      _popular("exclFiltroLocal", "Local", locais, true)
      if (selLocal) {
        selLocal.disabled = false
        selLocal.classList.remove("rept-locked")
      }
      const lbl = document.getElementById("exclFiltroLocalLockBadge")
      if (lbl) lbl.style.display = "none"
    }
    _popular("exclFiltroClassif", "Classificação", classifs)
  }
  // Expõe re-popular para o helper de unlock
  window._exclPopularFiltrosExterno = function() { _exclPopularFiltros() }

  /* ── Filtragem ── */
  function _exclFiltrarInterno() {
    const q      = (document.getElementById("exclBusca")?.value || "").toLowerCase().trim()
    const campo  = document.getElementById("exclCampoBusca")?.value || "todos"
    const local  = document.getElementById("exclFiltroLocal")?.value  || ""
    const classif= document.getElementById("exclFiltroClassif")?.value|| ""
    const dominio= document.getElementById("exclFiltroDominio")?.value || ""

    /* Botão limpar busca */
    const btnLimpar = document.getElementById("exclBuscaLimpar")
    if (btnLimpar) btnLimpar.style.display = q ? "block" : "none"

    /* Correspondência de busca por campo */
    const _matchBusca = r => {
      if (!q) return true
      const campos = {
        todos:   [r[COL.PRODUTO], r[COL.CODIGO], r[COL.DFD], r[COL.ID_PROTO], String(r[COL.SEQUENCIAL]), r[COL.LOCAL]],
        produto: [r[COL.PRODUTO]],
        codigo:  [r[COL.CODIGO]],
        seq:     [String(r[COL.SEQUENCIAL])],
        proto:   [r[COL.ID_PROTO]],
        dfd:     [r[COL.DFD]],
      }
      return (campos[campo] || campos.todos).some(v => String(v || "").toLowerCase().includes(q))
    }

    /* Filtro obrigatório de repartição (sobrepõe o select LOCAL) */
    const _reptLocal = window._reptFiltroAtivo ? norm(window._reptFiltroAtivo.codigo) : ""

    _filtrados = _itens.filter(r => {
      if (_reptLocal && norm(r[COL.LOCAL])          !== _reptLocal) return false
      if (!_reptLocal && local && norm(r[COL.LOCAL]) !== local)     return false
      if (classif && norm(r[COL.CLASSIFICACAO])  !== classif) return false
      if (dominio && norm(r[COL.DOMINIO])        !== dominio) return false
      return _matchBusca(r)
    })

    /* Ordena por sequencial */
    _filtrados.sort((a, b) => (parseFloat(a[COL.SEQUENCIAL]) || 0) - (parseFloat(b[COL.SEQUENCIAL]) || 0))

    _pagAtual = 0
    const el = document.getElementById("exclContador")
    if (el) el.textContent = _filtrados.length.toLocaleString("pt-BR") + " item(s) encontrado(s)"
  }

  /* ── Renderização da tabela ── */
  function _exclRenderizar() {
    const tbody = document.getElementById("exclTbody")
    if (!tbody) return

    const inicio = _pagAtual * PG
    const fim    = Math.min(inicio + PG, _filtrados.length)
    const pagina = _filtrados.slice(inicio, fim)

    if (!pagina.length) {
      const semDados  = !window._moduloCtx?.excluir?.dados
      const _pcaExcl  = window._moduloCtx?.excluir?.pca
      const _reptExcl = window._reptFiltroAtivo
      let _msgVazia
      if (semDados) {
        _msgVazia = "Carregando itens..."
      } else if (_reptExcl && _pcaExcl) {
        _msgVazia = `Nenhum item da repartição <strong>${_reptExcl.codigo} — ${_reptExcl.nome}</strong> no PCA <strong>${_pcaExcl.nome}</strong>.`
      } else if (_pcaExcl) {
        _msgVazia = `Nenhum item encontrado no PCA <strong>${_pcaExcl.nome}</strong>.`
      } else {
        _msgVazia = "Nenhum item encontrado para os filtros aplicados."
      }
      tbody.innerHTML = `<tr><td colspan="6" style="text-align:center;padding:48px;color:var(--text-muted);line-height:1.7;">${_msgVazia}</td></tr>`
      _exclAtualizarPaginacao()
      return
    }

    tbody.innerHTML = pagina.map(r => {
      const localIdx = r.__localIdx
      const checked  = _selecionados.has(localIdx)
      const seq      = r[COL.SEQUENCIAL] || "—"
      const vlTotal  = parseFloat(r[COL.VALOR_TOTAL]) || 0

      // Verificação de item esgotado (quantitativo totalmente utilizado em declaração)
      const _tipoE     = String(r[COL.TIPO_CONTROLE]||'').trim().toUpperCase()
      const _vlTotE    = parseFloat(r[COL.VALOR_TOTAL])||0
      const _saldoUtE  = parseFloat(r[COL.SALDO_UTIL])||0
      const _qtdeUtE   = parseFloat(r[COL.QTDE_UTIL])||0
      const _qtdTotE   = parseFloat(r[COL.QUANTIDADE])||0
      let _esgotadoE = false
      if (_tipoE === 'SALDO')      _esgotadoE = (_vlTotE - _saldoUtE) <= 0
      else if (_tipoE === 'QTDE')  _esgotadoE = (_qtdTotE - _qtdeUtE) <= 0
      else if (_tipoE === 'AMBOS') _esgotadoE = (_vlTotE - _saldoUtE) <= 0 || (_qtdTotE - _qtdeUtE) <= 0

      const _badgeEsgotadoE = _esgotadoE
        ? `<span style="display:inline-block;padding:2px 7px;border-radius:10px;background:#dc262615;color:#dc2626;font-size:10px;font-weight:800;border:1px solid #dc262640;margin-left:4px;white-space:nowrap;">Esgotado</span>`
        : ''
      const _tooltipE = _esgotadoE ? 'title="Item esgotado: quantitativo totalmente utilizado em declaracao"' : ''

      return `<tr style="border-bottom:1px solid var(--border);transition:background .12s;${_esgotadoE ? 'opacity:.72;' : ''}" 
                  onmouseover="this.style.background='var(--hover)'" 
                  onmouseout="this.style.background=''"
                  data-localidx="${localIdx}" ${_tooltipE}>
        <td style="padding:10px 14px;">
          <input type="checkbox" data-localidx="${localIdx}" ${checked ? "checked" : ""} ${_esgotadoE ? 'disabled title="Item esgotado: quantitativo totalmente utilizado em declaracao"' : ""}
            style="width:15px;height:15px;${_esgotadoE ? 'cursor:not-allowed;opacity:.4;' : 'cursor:pointer;'}accent-color:#dc2626;">
        </td>
        <td style="padding:10px 10px;font-family:monospace;font-weight:700;font-size:12px;color:var(--accent);">${seq}</td>
        <td style="padding:10px 10px;font-size:12px;font-weight:600;color:var(--text-muted);white-space:nowrap;">${r[COL.LOCAL] || "—"}</td>
        <td style="padding:10px 10px;font-size:12px;max-width:340px;">${r[COL.PRODUTO] || "—"}${_badgeEsgotadoE}</td>
        <td style="padding:10px 10px;font-size:11px;color:var(--text-muted);white-space:nowrap;">${r[COL.CLASSIFICACAO] || "—"}</td>
        <td style="padding:10px 10px;font-size:12px;font-family:monospace;font-weight:700;text-align:right;white-space:nowrap;color:var(--text);">${vlTotal > 0 ? formatBRL(vlTotal) : "—"}</td>
      </tr>`
    }).join("")

    /* Delegação de eventos para checkboxes */
    tbody.querySelectorAll("input[type=checkbox]").forEach(cb => {
      cb.addEventListener("change", e => {
        const idx = parseInt(e.target.dataset.localidx)
        if (!isNaN(idx)) {
          e.target.checked ? _selecionados.add(idx) : _selecionados.delete(idx)
          _exclAtualizarBarraSel()
          _exclSyncCheckAll()
        }
      })
    })

    _exclAtualizarPaginacao()
    _exclAtualizarBarraSel()
    _exclSyncCheckAll()
  }

  function _exclAtualizarPaginacao() {
    const total  = Math.ceil(_filtrados.length / PG)
    const el     = document.getElementById("exclPagInfo")
    const pagDiv = document.getElementById("exclPaginacao")
    if (el) el.textContent = total > 0 ? `Página ${_pagAtual + 1} de ${total}` : ""
    if (pagDiv) pagDiv.style.display = total > 1 ? "flex" : "none"
  }

  function _exclAtualizarBarraSel() {
    const barra = document.getElementById("exclBarraSel")
    const ct    = document.getElementById("exclSelContador")
    const n     = _selecionados.size
    if (barra) barra.style.display = n > 0 ? "flex" : "none"
    if (ct)    ct.textContent      = `${n} item(s) selecionado(s)`
  }

  function _exclSyncCheckAll() {
    const cb = document.getElementById("exclCheckAll")
    if (!cb) return
    const totalPag = Math.min(PG, _filtrados.length - _pagAtual * PG)
    const ini      = _pagAtual * PG
    const paginaIdxs = _filtrados.slice(ini, ini + totalPag).map(r => r.__localIdx)
    const marcados   = paginaIdxs.filter(i => _selecionados.has(i)).length
    cb.checked       = marcados > 0 && marcados === paginaIdxs.length
    cb.indeterminate = marcados > 0 && marcados < paginaIdxs.length
  }

  /* ── Seleção ── */
  window._exclToggleTodos = function(marcar) {
    const ini = _pagAtual * PG
    _filtrados.slice(ini, ini + PG).forEach(r => {
      if (marcar) {
        // Não seleciona itens esgotados
        const _tipoT    = String(r[COL.TIPO_CONTROLE]||'').trim().toUpperCase()
        const _vlT      = parseFloat(r[COL.VALOR_TOTAL])||0
        const _saldoT   = parseFloat(r[COL.SALDO_UTIL])||0
        const _qtdeT    = parseFloat(r[COL.QTDE_UTIL])||0
        const _qtdTotT  = parseFloat(r[COL.QUANTIDADE])||0
        let _esgT = false
        if (_tipoT === 'SALDO')      _esgT = (_vlT - _saldoT) <= 0
        else if (_tipoT === 'QTDE')  _esgT = (_qtdTotT - _qtdeT) <= 0
        else if (_tipoT === 'AMBOS') _esgT = (_vlT - _saldoT) <= 0 || (_qtdTotT - _qtdeT) <= 0
        if (!_esgT) _selecionados.add(r.__localIdx)
      } else {
        _selecionados.delete(r.__localIdx)
      }
    })
    _exclRenderizar()
  }

  window._exclDesmarcarTodos = function() {
    _selecionados.clear()
    _exclRenderizar()
  }

  /* ── Confirmação e exclusão ── */
  window._exclConfirmarExclusao = function() {
    const n = _selecionados.size
    if (n === 0) return

    const _dmExcl = window._moduloCtx?.excluir?.dados || dados
    const itens = [..._selecionados]
      .map(localIdx => _dmExcl[localIdx])
      .filter(Boolean)
      .sort((a, b) => (parseFloat(a[COL.SEQUENCIAL]) || 0) - (parseFloat(b[COL.SEQUENCIAL]) || 0))

    // Bloquear exclusão de itens esgotados (com quantitativo utilizado em declarações)
    const _esgotadosExcl = itens.filter(r => {
      const _tipoX    = String(r[COL.TIPO_CONTROLE]||'').trim().toUpperCase()
      const _vlX      = parseFloat(r[COL.VALOR_TOTAL])||0
      const _saldoX   = parseFloat(r[COL.SALDO_UTIL])||0
      const _qtdeX    = parseFloat(r[COL.QTDE_UTIL])||0
      const _qtdTotX  = parseFloat(r[COL.QUANTIDADE])||0
      if (_tipoX === 'SALDO')  return (_vlX - _saldoX) <= 0
      if (_tipoX === 'QTDE')   return (_qtdTotX - _qtdeX) <= 0
      if (_tipoX === 'AMBOS')  return (_vlX - _saldoX) <= 0 || (_qtdTotX - _qtdeX) <= 0
      return false
    })
    if (_esgotadosExcl.length > 0) {
      mostrarToast(
        `${_esgotadosExcl.length} item(s) com quantitativo totalmente utilizado em declaracoes e nao podem ser excluidos. Desmarque-os antes de prosseguir.`,
        'erro'
      )
      return
    }

    const pca = window._moduloCtx?.excluir?.pca

    /* Preview dos itens (máx 8) */
    const linhas = itens.slice(0, 8).map(r =>
      `Seq.${String(r[COL.SEQUENCIAL] || "?").padEnd(4)}  ${String(r[COL.PRODUTO] || "").substring(0, 55)}`
    )
    if (itens.length > 8) linhas.push(`... e mais ${itens.length - 8} item(s)`)

    _showConfirm({
      title   : `Excluir ${n} item${n !== 1 ? "s" : ""} do ${pca?.nome || "PCA"}?`,
      preview : linhas.join("\n"),
      notice  : `Os itens serão movidos para a aba PCA_EXCLUIDOS dentro da planilha "${pca?.nome || "do PCA selecionado"}" e poderão ser restaurados posteriormente.`,
      okLabel : `<i data-lucide="trash-2" style="width:13px;height:13px;flex-shrink:0;"></i> Excluir ${n} item${n !== 1 ? "s" : ""}`,
      okClass : "danger",
      onOk    : () => _exclExecutar(itens)
    })
  }

  async function _exclExecutar(itens) {
    if (!WEBAPP_URL) {
      mostrarToast("Web App não configurado. Configure em Configurações → Google Sheets.", "erro"); return
    }

    const colunasOrdem = [
      COL.LOCAL, COL.SEQUENCIAL, COL.CODIGO, COL.PRODUTO, COL.UNIDADE,
      COL.CLASSIFICACAO, COL.DOMINIO, COL.QUANTIDADE, COL.VALOR_UNIT,
      COL.VALOR_TOTAL, COL.DATA, COL.PRIORIDADE, COL.ID_PROTO, COL.DFD,
      COL.SALDO_UTIL, COL.QTDE_UTIL, COL.TIPO_CONTROLE, COL.DT_ATUALIZACAO,
    ]

    /* Bloqueia botão e mostra progresso */
    const btnExcl = document.querySelector("#exclBarraSel button")
    if (btnExcl) { btnExcl.disabled = true; btnExcl.textContent = "Excluindo..." }

    let concluidos = 0
    const erros    = []

    /* Ordena decrescente (excluir de baixo para cima evita deslocamento de linhas) */
    const ordenados = [...itens].sort(
      (a, b) => (parseFloat(b[COL.SEQUENCIAL]) || 0) - (parseFloat(a[COL.SEQUENCIAL]) || 0)
    )

    const _exclCtxDados   = _pcaDadosDoSelector("exclPcaSelector")
    const _dmExclExecutar = window._moduloCtx?.excluir?.dados || dados

    // ── Fluxo de Aprovação: envia para PREVIA_EXCLUIDOS ────────
    if (window._aprovacaoAtiva) {
      for (const item of ordenados) {
        const localIdx     = _dmExclExecutar.indexOf(item)
        const linhaSheet   = localIdx + 2
        const sequencial   = item[COL.SEQUENCIAL]
        const linhaValores = colunasOrdem.map(col => item[col] ?? "")
        await new Promise(resolve => {
          window._aprovEnviarExclusao(
            _exclCtxDados.sheetId, _exclCtxDados.aba,
            linhaSheet, colunasOrdem, linhaValores, sequencial,
            () => { concluidos++; resolve() },
            (e) => { erros.push("Seq." + sequencial + ": " + e.message); resolve() }
          )
        })
        if (btnExcl) btnExcl.textContent = ` ${concluidos}/${itens.length}...`
      }

      /* Remove localmente para feedback imediato */
      const idxsExcluidos = new Set(itens.map(item => _dmExclExecutar.indexOf(item)))
      const dmFiltrado    = _dmExclExecutar.filter((_, i) => !idxsExcluidos.has(i))
      if (window._moduloCtx?.excluir) window._moduloCtx.excluir.dados = dmFiltrado
      _selecionados.clear()
      _itens = dmFiltrado.map((r, i) => ({ ...r, __localIdx: i }))
      _exclFiltrarInterno()
      _exclRenderizar()
      const cnt = document.getElementById("exclContador")
      if (cnt) cnt.textContent = dmFiltrado.length.toLocaleString("pt-BR") + " item(s)"
      if (btnExcl) { btnExcl.disabled = false; btnExcl.textContent = " Excluir Selecionados" }

      const pca = window._moduloCtx?.excluir?.pca
      if (erros.length === 0) {
        mostrarToast({
          title: `${concluidos} item${concluidos !== 1 ? "s" : ""} enviado${concluidos !== 1 ? "s" : ""} para aprovação`,
          sub  : "Aguardando validação na aba Aprovação antes de serem excluídos"
        }, "ok")
        if (typeof window.aprovCarregarContagem === "function") window.aprovCarregarContagem()
      } else {
        mostrarToast({
          title: `${concluidos} enviado${concluidos !== 1 ? "s" : ""}, ${erros.length} com erro`,
          sub  : erros.slice(0, 2).join(" · ")
        }, "warn")
      }
      return
    }

    // ── Fluxo direto (sem aprovação) ─────────────────────────
    for (const item of ordenados) {
      const localIdx     = _dmExclExecutar.indexOf(item)
      const linhaSheet   = localIdx + 2
      const sequencial   = item[COL.SEQUENCIAL]
      const linhaValores = colunasOrdem.map(col => item[col] ?? "")
      const url = WEBAPP_URL
        + "?acao=excluirItem"
        + "&sheetId="    + encodeURIComponent(_exclCtxDados.sheetId)
        + "&aba="        + encodeURIComponent(_exclCtxDados.aba)
        + "&linha="      + linhaSheet
        + "&sequencial=" + encodeURIComponent(String(sequencial))
        + "&dados="      + encodeURIComponent(JSON.stringify(linhaValores))
        + "&colunas="    + encodeURIComponent(JSON.stringify(colunasOrdem))
      try {
        await fetch(url, { method: "GET", mode: "no-cors" })
        concluidos++
        if (btnExcl) btnExcl.textContent = ` ${concluidos}/${itens.length}...`
      } catch (e) {
        erros.push("Seq." + sequencial + ": " + e.message)
      }
    }

    /* Remove localmente dos dados do módulo */
    const idxsExcluidos = new Set(itens.map(item => _dmExclExecutar.indexOf(item)))
    const dmFiltrado    = _dmExclExecutar.filter((_, i) => !idxsExcluidos.has(i))
    if (window._moduloCtx?.excluir) window._moduloCtx.excluir.dados = dmFiltrado
    _selecionados.clear()
    _itens = dmFiltrado.map((r, i) => ({ ...r, __localIdx: i }))
    _exclFiltrarInterno()
    _exclRenderizar()
    const cnt = document.getElementById("exclContador")
    if (cnt) cnt.textContent = dmFiltrado.length.toLocaleString("pt-BR") + " item(s)"
    if (btnExcl) { btnExcl.disabled = false; btnExcl.textContent = " Excluir Selecionados" }

    const pca = window._moduloCtx?.excluir?.pca
    if (erros.length === 0) {
      mostrarToast({
        title: `${concluidos} item${concluidos !== 1 ? "s" : ""} excluído${concluidos !== 1 ? "s" : ""} com sucesso`,
        sub  : `Movido${concluidos !== 1 ? "s" : ""} para HISTORICO_EXCLUIDOS${pca ? " · " + pca.nome : ""}`
      }, "ok")
    } else {
      mostrarToast({
        title: `${concluidos} excluído${concluidos !== 1 ? "s" : ""}, ${erros.length} com erro`,
        sub  : erros.slice(0, 2).join(" · ")
      }, "warn")
    }
  }

  /* ── API Pública ── */
  window.exclFiltrar = function() { _exclFiltrarInterno(); _exclRenderizar() }
  window.exclPagina  = function(delta) {
    const total = Math.ceil(_filtrados.length / PG)
    _pagAtual = Math.max(0, Math.min(_pagAtual + delta, total - 1))
    _exclRenderizar()
  }

  /* Força recarregamento dos dados do PCA selecionado */
  window.exclRecarregar = function() {
    // Invalida contexto para forçar novo carregamento
    if (window._moduloCtx?.excluir) window._moduloCtx.excluir.dados = null
    cfgMostrarSecao("excluir-itens")
  }

})()

/* Hook: ao abrir Excluir Itens — carrega dados do PCA selecionado */
const _cfgMostrarSecaoOrig4 = cfgMostrarSecao
cfgMostrarSecao = function(id) {
  _cfgMostrarSecaoOrig4(id)
  if (id === "excluir-itens") {
    const ctx = window._moduloCtx?.excluir
    const sel = document.getElementById("exclPcaSelector")
    const pcaAtivo = typeof pcaGetAtivo === "function" ? pcaGetAtivo() : null

    if (ctx?.dados && ctx?.pca && sel && ctx.pca.id === sel.value) {
      _exclOnOpen(); return
    }

    // sel.value já sincronizado via cfgGlobalTrocarPca

    const pca = (typeof pcaGetLista === "function" ? pcaGetLista().filter(p => p.ativoConfig !== false) : [])
      .find(p => p.id === (sel?.value || "")) || (pcaAtivo?.ativoConfig !== false ? pcaAtivo : null)
    if (!pca) { mostrarToast("Nenhum PCA ativo configurado.", "warn"); return }

    const st    = document.getElementById("exclPcaStatus")
    const tbody = document.getElementById("exclTbody")
    if (st) st.textContent = "Carregando..."
    if (tbody) tbody.innerHTML = `<tr><td colspan="6" style="text-align:center;padding:48px;color:var(--text-muted);"> Carregando itens do <strong>${pca.nome || pca.aba || "PCA"}</strong>...</td></tr>`

    carregarDadosDoPca(pca).then(dadosPca => {
      window._moduloCtx.excluir = { pca, dados: dadosPca }
      if (st) st.textContent = "" + (pca.aba || "DADOSPCA") + " — " + dadosPca.length + " item(s)"
      _exclOnOpen()
    }).catch(e => {
      if (st) st.textContent = "" + e.message
      if (tbody) tbody.innerHTML = `<tr><td colspan="6" style="text-align:center;padding:48px;color:#ef4444;"><i data-lucide="x-circle" style="width:14px;height:14px;flex-shrink:0;"></i> Erro ao carregar: ${e.message}</td></tr>`
      mostrarToast("Erro ao carregar: " + e.message, "erro")
    })
  }
}



/* ══════════════════════════════════════════════════════════════
   MÓDULO PDF CONFIG — persistência no Drive via Web App
   ─ Leitura:  Sheets API pública (GET, API Key)
   ─ Escrita:  Web App Apps Script (no-cors + read-back)
   ─ Fallback: localStorage
══════════════════════════════════════════════════════════════ */

/* ── Chave localStorage para PDF Config ── */
const LS_PDF_CFG = "pca-pdf-config-v1"
const LS_PDF_CFG_SHEET_ID = "pca-pdf-config-sheet-id"

/* ── ID da planilha PCA_PDF_CONFIG (carregado no bootstrap) ── */
let PDF_CFG_SHEET_ID = localStorage.getItem(LS_PDF_CFG_SHEET_ID) || ""

/* ── Valores padrão completos ── */
const PDF_CFG_DEFAULTS = {
  // Identificação
  municipio   : "Rio Verde",
  estado      : "Estado de Goiás",
  secretaria  : "Secretaria Municipal de Planejamento e Gestão",
  setor       : "Setor de Planejamento e Contratações",
  ano         : "2026",
  nomeArquivo : "pca-rio-verde-2026.pdf",
  baseLegal   : "Lei Federal nº 14.133/2021 | Decreto Municipal nº 3.160/2025",
  // Seções ativas
  secoes: { capa:true, expediente:true, apresentacao:true, notaFinanceira:true, objetivos:true, detalhamento:true },
  // Textos
  textos: {
    p1: "A Prefeitura Municipal de Rio Verde, conforme o que dispõe a Lei Federal nº 14.133, de 01 de abril de 2021, e o Decreto Municipal nº 3.160/2025, que regulamenta o Plano de Contratações Anual (PCA) no âmbito do município, torna público o presente Plano a ser executado no exercício de 2026.",
    p2: "O documento reúne {TOTAL_CLASSES} classes de objetos, de interesse da administração municipal, englobando as novas contratações, cuja execução está prevista até o encerramento do exercício de {ANO}.",
    p3: "As contratações aqui relacionadas abrangem uma ampla gama de demandas, compreendendo: aquisição de materiais de consumo, contratação de serviços comuns junto a pessoas físicas e jurídicas, serviços técnicos especializados (incluindo assessorias e consultorias técnicas e jurídicas), soluções em tecnologia da informação, aquisição de bens destinados à distribuição gratuita, bem como obras e serviços de engenharia, entre outras modalidades.",
    p4: "Dessa forma, o Plano de Contratações Anual de Rio Verde representa um instrumento de planejamento estratégico que visa garantir maior eficiência, transparência e racionalidade na aplicação dos recursos públicos, conforme detalhamento das despesas apresentadas a seguir.",
    objIntro: "A elaboração do Plano de Contratações Anual (PCA) tem por finalidade consolidar e organizar as demandas que a Prefeitura Municipal de Rio Verde e as unidades da administração direta e indireta pretendem contratar no exercício de 2026, em conformidade com o disposto no art. 18 da Lei Federal nº 14.133/2021 e regulamentado pelo Decreto Municipal nº 3.160, de 12 de agosto de 2025.",
  },
  // Gráficos
  graficos: { classificacao:true, dominio:true, prioridade:true, cronograma:true, corPrincipal:"#4361ee", corAcento:"#10b981" },
  // Colunas detalhamento
  colunas: { local:true, seq:true, codigo:true, produto:true, unidade:true, classif:true, dominio2:true, qtd:true, vlUnit:true, vlTotal:true, data:true, prioridade:true, protocolo:false, dfd:false },
  // Tabelas analíticas
  tabelas: { tblKpis:true, tblClassif:true, tblDominio:true, tblMeses:true },
  // Gestores (texto raw)
  gestores: `Wellington Soares Carrijo Filho | Prefeito Municipal
Walter Baylao Junior | Vice-Prefeito
Paulo Faria do Vale | Secretário de Governo
Alvaro César de Souza Costa | Secretaria de Planejamento e Gestão
Pedro Henrique Araujo Cunha | Secretaria de Ciência, Tecnologia e Inovação
Ricardo Rocha Batista | Secretaria de Desenvolvimento e Mobilidade Urbana
Enio Freitas de Sene | Secretaria da Fazenda
Miguel Rodrigues Ribeiro | Secretaria de Educação
Thiago dos Santos Souza | Secretaria de Saúde
Lara Santux Carrijo | Secretaria de Assistência Social
Luciano Ribeiro Barbosa | Secretaria de Ação Urbana e Serviços Públicos
Tyrone César Furquim de Oliveira | Secretaria de Infraestrutura Urbana
Claudio Luiz de Sousa | Secretaria de Infraestrutura Rural
Denimarcio Borges de Oliveira | Secretaria de Desenvolvimento Econômico Sustentável
Osmar Ponce Leones | Secretaria de Agricultura, Pecuária e Abastecimento
Eduardo Stefani | Secretaria de Habitação e Regularização Fundiária
Oromildes de Oliveira Masson Junior | Secretaria de Esportes e Lazer
Gabriela Leão Martins Baylao | Secretaria de Turismo
Rhafael Pereira Barros | Secretaria de Meio Ambiente
Isaac Pires Cabral | Secretaria de Cultura
Hérica Cristina Rodrigues Ribeiro | Controladoria Geral do Município
Vinicius Fonseca Campos | Procuradoria Geral do Município`,
}

/* ── Estado em memória ── */
let pdfCfg = JSON.parse(localStorage.getItem(LS_PDF_CFG) || "null") || JSON.parse(JSON.stringify(PDF_CFG_DEFAULTS))

/* ════════════════════════════════════════════════════════════
   LEITURA / ESCRITA — Sheets via Web App
════════════════════════════════════════════════════════════ */

/* Busca PCA_PDF_CONFIG na pasta DADOS */
async function _buscarPdfCfgNaPasta() {
  try {
    const q   = encodeURIComponent(`'${PASTA_DADOS_ID}' in parents and name='PCA_PDF_CONFIG' and trashed=false`)
    const url = `https://www.googleapis.com/drive/v3/files?q=${q}&fields=files(id,name)&key=${GS_API_KEY}`
    const r   = await fetch(url)
    const d   = await r.json()
    if (d.error) throw new Error(d.error.message)
    return d.files?.length > 0 ? d.files[0].id : null
  } catch(e) {
    console.warn("[PDF_CFG] _buscarPdfCfgNaPasta:", e.message)
    return null
  }
}

/* Lê a aba CONFIG_PDF da planilha PCA_PDF_CONFIG */
async function _lerPdfCfgDaSheet(sheetId) {
  const url = `https://sheets.googleapis.com/v4/spreadsheets/${sheetId}/values/CONFIG_PDF!A1:B200?valueRenderOption=UNFORMATTED_VALUE&key=${GS_API_KEY}`
  const r   = await fetch(url)
  if (!r.ok) { const e = await r.json().catch(()=>({})); throw new Error(e?.error?.message || `HTTP ${r.status}`) }
  const d   = await r.json()
  const rows = d.values || []
  if (rows.length < 2) return null
  // Cada linha: [chave, valorJSON]
  const obj = {}
  rows.slice(1).forEach(([k, v]) => { if (k) try { obj[k] = JSON.parse(v) } catch { obj[k] = v } })
  return obj
}

/* Grava via Web App (no-cors + read-back) */
async function _gravarPdfCfgNaSheet(cfg) {
  if (!WEBAPP_URL) throw new Error("URL do Web App não configurada.")
  if (!PDF_CFG_SHEET_ID) throw new Error("ID da PCA_PDF_CONFIG não encontrado.")

  const params = new URLSearchParams({
    acao        : "salvarPdfConfig",
    pdfConfigId : PDF_CFG_SHEET_ID,
    dados       : JSON.stringify(cfg),
  })

  await fetch(`${WEBAPP_URL}?${params.toString()}`, { method:"GET", mode:"no-cors", cache:"no-store" })
  await new Promise(res => setTimeout(res, 1800))

  // Confirma lendo de volta
  const lida = await _lerPdfCfgDaSheet(PDF_CFG_SHEET_ID)
  if (!lida) throw new Error("Não foi possível confirmar a gravação.")
  if (lida.municipio !== cfg.municipio) throw new Error("Gravação não confirmada. Verifique o Web App.")
  return true
}

/* ════════════════════════════════════════════════════════════
   UI — tabs internas
════════════════════════════════════════════════════════════ */
function pdfCfgAba(nome) {
  document.querySelectorAll(".pdf-tab-btn").forEach(b => b.classList.remove("active"))
  document.querySelectorAll(".pdf-tab-sec").forEach(s => s.style.display = "none")
  const btn = document.getElementById("pdfTab-" + nome)
  const sec = document.getElementById("pdfTabSec-" + nome)
  if (btn) btn.classList.add("active")
  if (sec) sec.style.display = (nome === "textos") ? "flex" : "block"
}

/* ════════════════════════════════════════════════════════════
   LEITURA DA UI → objeto de config
════════════════════════════════════════════════════════════ */
function _pdfCfgLerUI() {
  const g = id => document.getElementById(id)
  const gv = id => g(id)?.value?.trim() ?? ""
  const gc = id => g(id)?.checked ?? false

  return {
    municipio   : gv("pdfCfg-municipio"),
    estado      : gv("pdfCfg-estado"),
    secretaria  : gv("pdfCfg-secretaria"),
    setor       : gv("pdfCfg-setor"),
    ano         : gv("pdfCfg-ano"),
    nomeArquivo : gv("pdfCfg-nomeArquivo"),
    baseLegal   : gv("pdfCfg-baseLegal"),
    secoes: {
      capa           : gc("pdfSec-capa"),
      expediente     : gc("pdfSec-expediente"),
      apresentacao   : gc("pdfSec-apresentacao"),
      notaFinanceira : gc("pdfSec-notaFinanceira"),
      objetivos      : gc("pdfSec-objetivos"),
      detalhamento   : gc("pdfSec-detalhamento"),
    },
    textos: {
      p1       : gv("pdfTxt-p1"),
      p2       : gv("pdfTxt-p2"),
      p3       : gv("pdfTxt-p3"),
      p4       : gv("pdfTxt-p4"),
      objIntro : gv("pdfTxt-objIntro"),
    },
    graficos: {
      classificacao : gc("pdfGraf-classificacao"),
      dominio       : gc("pdfGraf-dominio"),
      prioridade    : gc("pdfGraf-prioridade"),
      cronograma    : gc("pdfGraf-cronograma"),
      corPrincipal  : gv("pdfGraf-corPrincipalHex") || "#4361ee",
      corAcento     : gv("pdfGraf-corAcentoHex")    || "#10b981",
    },
    colunas: {
      local     : gc("pdfCol-local"),
      seq       : gc("pdfCol-seq"),
      codigo    : gc("pdfCol-codigo"),
      produto   : gc("pdfCol-produto"),
      unidade   : gc("pdfCol-unidade"),
      classif   : gc("pdfCol-classif"),
      dominio2  : gc("pdfCol-dominio2"),
      qtd       : gc("pdfCol-qtd"),
      vlUnit    : gc("pdfCol-vlUnit"),
      vlTotal   : gc("pdfCol-vlTotal"),
      data      : gc("pdfCol-data"),
      prioridade: gc("pdfCol-prioridade"),
      protocolo : gc("pdfCol-protocolo"),
      dfd       : gc("pdfCol-dfd"),
    },
    tabelas: {
      tblKpis   : gc("pdfTbl-tblKpis"),
      tblClassif: gc("pdfTbl-tblClassif"),
      tblDominio: gc("pdfTbl-tblDominio"),
      tblMeses  : gc("pdfTbl-tblMeses"),
    },
    gestores: gv("pdfCfg-gestores"),
  }
}

/* ════════════════════════════════════════════════════════════
   ESCRITA NA UI ← objeto de config
════════════════════════════════════════════════════════════ */
function _pdfCfgEscreverUI(cfg) {
  if (!cfg) return
  const s = (id, v) => { const el = document.getElementById(id); if (el) el.value = v ?? "" }
  const c = (id, v) => { const el = document.getElementById(id); if (el) el.checked = !!v }

  s("pdfCfg-municipio",        cfg.municipio)
  s("pdfCfg-estado",           cfg.estado)
  s("pdfCfg-secretaria",       cfg.secretaria)
  s("pdfCfg-setor",            cfg.setor)
  s("pdfCfg-ano",              cfg.ano)
  s("pdfCfg-nomeArquivo",      cfg.nomeArquivo)
  s("pdfCfg-baseLegal",        cfg.baseLegal)
  s("pdfCfg-gestores",         cfg.gestores)

  const sec = cfg.secoes || {}
  c("pdfSec-capa",            sec.capa           ?? true)
  c("pdfSec-expediente",      sec.expediente     ?? true)
  c("pdfSec-apresentacao",    sec.apresentacao   ?? true)
  c("pdfSec-notaFinanceira",  sec.notaFinanceira ?? true)
  c("pdfSec-objetivos",       sec.objetivos      ?? true)
  c("pdfSec-detalhamento",    sec.detalhamento   ?? true)

  const txt = cfg.textos || {}
  s("pdfTxt-p1",       txt.p1)
  s("pdfTxt-p2",       txt.p2)
  s("pdfTxt-p3",       txt.p3)
  s("pdfTxt-p4",       txt.p4)
  s("pdfTxt-objIntro", txt.objIntro)

  const gr = cfg.graficos || {}
  c("pdfGraf-classificacao",    gr.classificacao ?? true)
  c("pdfGraf-dominio",          gr.dominio       ?? true)
  c("pdfGraf-prioridade",       gr.prioridade    ?? true)
  c("pdfGraf-cronograma",       gr.cronograma    ?? true)
  s("pdfGraf-corPrincipalHex",  gr.corPrincipal  || "#4361ee")
  s("pdfGraf-corAcentoHex",     gr.corAcento     || "#10b981")
  const cpEl = document.getElementById("pdfGraf-corPrincipal"); if (cpEl) cpEl.value = gr.corPrincipal || "#4361ee"
  const caEl = document.getElementById("pdfGraf-corAcento");    if (caEl) caEl.value = gr.corAcento    || "#10b981"

  const col = cfg.colunas || {}
  ;["local","seq","codigo","produto","unidade","classif","dominio2","qtd","vlUnit","vlTotal","data","prioridade","protocolo","dfd"]
    .forEach(k => c("pdfCol-" + k, col[k] ?? (k !== "protocolo" && k !== "dfd")))

  const tbl = cfg.tabelas || {}
  ;["tblKpis","tblClassif","tblDominio","tblMeses"].forEach(k => c("pdfTbl-" + k, tbl[k] ?? true))
}

/* ════════════════════════════════════════════════════════════
   STATUS visual
════════════════════════════════════════════════════════════ */
function _pdfCfgStatus(msg, tipo) {
  const cores = { ok:"#dcfce7", warn:"#fef9c3", error:"#fee2e2", info:"#eff6ff" }
  const txts  = { ok:"#166534", warn:"#854d0e", error:"#991b1b", info:"#1e40af" }
  const t = tipo || "info"
  const el = document.getElementById("pdfCfgSyncStatus")
  const sm = document.getElementById("pdfCfgStatusMsg")
  if (el) {
    el.textContent = msg; el.style.display = "block"
    el.style.background = cores[t]; el.style.color = txts[t]
    el.style.borderColor = txts[t] + "44"
  }
  if (sm) { sm.textContent = msg; sm.style.color = txts[t] }
}

/* ════════════════════════════════════════════════════════════
   AÇÕES PÚBLICAS
════════════════════════════════════════════════════════════ */

/* Salva configurações do PDF no Drive */
async function pdfCfgSalvar() {
  const cfg = _pdfCfgLerUI()
  pdfCfg = cfg
  localStorage.setItem(LS_PDF_CFG, JSON.stringify(cfg))

  const btn = document.getElementById("btnSalvarPdfCfg")
  if (btn) { btn.disabled = true; btn.textContent = "Salvando..." }

  if (!WEBAPP_URL) {
    _pdfCfgStatus(" Salvo localmente. Configure a URL do Web App em Google Sheets para sincronizar com o Drive.", "warn")
    mostrarToast("Salvo localmente. Web App não configurado.", "warn")
    if (btn) { btn.disabled = false; btn.textContent = "Salvar no Drive" }
    return
  }

  if (!PDF_CFG_SHEET_ID) {
    // Tenta localizar/criar via Web App
    _pdfCfgStatus(" Localizando PCA_PDF_CONFIG no Drive...", "info")
    try {
      const id = await _pdfCfgCriarViaWebApp()
      if (id) { PDF_CFG_SHEET_ID = id; localStorage.setItem(LS_PDF_CFG_SHEET_ID, id) }
    } catch(e) {
      _pdfCfgStatus(" Salvo localmente. Não foi possível localizar PCA_PDF_CONFIG: " + e.message, "warn")
      if (btn) { btn.disabled = false; btn.textContent = "Salvar no Drive" }
      return
    }
  }

  _pdfCfgStatus(" Gravando no Drive...", "info")
  try {
    await _gravarPdfCfgNaSheet(cfg)
    _pdfCfgStatus("Configurações do PDF salvas no Drive (PCA_PDF_CONFIG)!", "ok")
    mostrarToast("Config do PDF salva no Drive!")
  } catch(e) {
    console.warn("[PDF_CFG] Falha ao gravar:", e.message)
    _pdfCfgStatus(" Salvo localmente. Falha no Drive: " + e.message + "\nVerifique o Web App e se PCA_PDF_CONFIG existe.", "warn")
    mostrarToast("Salvo localmente. Falha ao gravar no Drive.", "warn")
  } finally {
    if (btn) { btn.disabled = false; btn.textContent = "Salvar no Drive" }
  }
}

/* Cria PCA_PDF_CONFIG via Web App se não existir */
async function _pdfCfgCriarViaWebApp() {
  const params = new URLSearchParams({ acao: "criarPdfConfig", pastaId: PASTA_DADOS_ID })
  await fetch(`${WEBAPP_URL}?${params.toString()}`, { method:"GET", mode:"no-cors", cache:"no-store" })
  await new Promise(res => setTimeout(res, 2000))
  return await _buscarPdfCfgNaPasta()
}

/* Recarrega configurações do Drive */
async function pdfCfgCarregar() {
  _pdfCfgStatus(" Buscando PCA_PDF_CONFIG no Drive...", "info")
  try {
    if (!PDF_CFG_SHEET_ID) {
      const id = await _buscarPdfCfgNaPasta()
      if (!id) { _pdfCfgStatus(" PCA_PDF_CONFIG não encontrada. Use 'Salvar no Drive' para criá-la.", "warn"); return }
      PDF_CFG_SHEET_ID = id
      localStorage.setItem(LS_PDF_CFG_SHEET_ID, id)
    }
    const cfg = await _lerPdfCfgDaSheet(PDF_CFG_SHEET_ID)
    if (!cfg) { _pdfCfgStatus(" Planilha encontrada mas sem dados.", "warn"); return }
    pdfCfg = { ...JSON.parse(JSON.stringify(PDF_CFG_DEFAULTS)), ...cfg }
    localStorage.setItem(LS_PDF_CFG, JSON.stringify(pdfCfg))
    _pdfCfgEscreverUI(pdfCfg)
    _pdfCfgStatus("Configurações carregadas do Drive!", "ok")
    mostrarToast("Configurações do PDF carregadas!")
  } catch(e) {
    _pdfCfgStatus("Erro ao carregar: " + e.message, "error")
  }
}

/* Restaura padrões */
function pdfCfgRestaurarPadroes() {
  if (!confirm("Restaurar todos os valores padrão do PDF? Os dados não salvos serão perdidos.")) return
  pdfCfg = JSON.parse(JSON.stringify(PDF_CFG_DEFAULTS))
  localStorage.setItem(LS_PDF_CFG, JSON.stringify(pdfCfg))
  _pdfCfgEscreverUI(pdfCfg)
  _pdfCfgStatus("Padrões restaurados.", "ok")
  mostrarToast("↩ Padrões restaurados!")
}

/* ════════════════════════════════════════════════════════════
   ACESSOR PÚBLICO — usado pelo exportarPDF()
════════════════════════════════════════════════════════════ */
function getPdfCfg() {
  // Retorna sempre a config em memória (atualizada ao Salvar no Drive)
  return pdfCfg
}

/* Inicializa UI com os valores em memória quando o painel de config abre */
document.addEventListener("DOMContentLoaded", () => {
  // Carrega do localStorage na inicialização
  const saved = localStorage.getItem(LS_PDF_CFG)
  if (saved) { try { pdfCfg = JSON.parse(saved) } catch(_) {} }

  // Tenta carregar do Drive em background
  setTimeout(async () => {
    if (!PDF_CFG_SHEET_ID) {
      const id = await _buscarPdfCfgNaPasta()
      if (id) {
        PDF_CFG_SHEET_ID = id
        localStorage.setItem(LS_PDF_CFG_SHEET_ID, id)
        try {
          const cfg = await _lerPdfCfgDaSheet(id)
          if (cfg) { pdfCfg = { ...JSON.parse(JSON.stringify(PDF_CFG_DEFAULTS)), ...cfg }; localStorage.setItem(LS_PDF_CFG, JSON.stringify(pdfCfg)) }
        } catch(_) {}
      }
    }
    _pdfCfgEscreverUI(pdfCfg)
  }, 3000)
})

/* Hook: ao abrir PDF Config, sincroniza UI — adicionado ao cfgMostrarSecao original via patch */
const _pdfCfgOnOpen = (id) => {
  if (id === "pdf-config") { _pdfCfgEscreverUI(pdfCfg); pdfCfgAba("identificacao") }
}

/* ══════════════════════════════════════════════════════════════
   MÓDULO HISTÓRICO
   Lê as abas HISTORICO_ADICIONADOS, HISTORICO_MODIFICADOS e
   HISTORICO_EXCLUIDOS via Sheets API e exibe gráficos + tabelas.
   Isolado em IIFE — sem poluição de escopo global.
   ══════════════════════════════════════════════════════════════ */
;(function() {

  /* ── Estado interno ───────────────────────────────────── */
  let _dados     = { add: [], mod: [], excl: [], decl: [] }   // linhas brutas das 4 abas
  let _abaAtiva  = 'add'                            // aba de tabela ativa
  let _chartPizza = null                             // instância Chart.js pizza
  let _chartBarra = null                             // instância Chart.js barras
  const MAX_ROWS  = 500                              // limite de linhas por aba

  /* ── Helpers de acesso ao Sheets API ─────────────────────── */
  async function _lerAba(sheetId, nomeAba) {
    const range = encodeURIComponent(nomeAba + '!A1:Z' + (MAX_ROWS + 1))
    const url   = `https://sheets.googleapis.com/v4/spreadsheets/${sheetId}/values/${range}`
                + `?valueRenderOption=FORMATTED_VALUE&key=${GS_API_KEY}`
    const r = await fetch(url)
    if (!r.ok) {
      const e = await r.json().catch(() => ({}))
      // Aba inexistente (404 / INVALID_ARGUMENT) → retorna vazio sem erro
      if (r.status === 400 || r.status === 404) return []
      throw new Error(e?.error?.message || `HTTP ${r.status}`)
    }
    const data = await r.json()
    return data.values || []
  }

  /* Converte array de linhas (com cabeçalho na linha 0) em array de objetos */
  function _toObjetos(rows) {
    if (!rows || rows.length < 2) return []
    const cab = rows[0]
    return rows.slice(1).map(r => {
      const o = {}
      cab.forEach((h, i) => { o[String(h).trim()] = (r[i] ?? '').toString().trim() })
      return o
    })
  }

  /* ── Parser de data ─────────────────────────────────────── */
  // Aceita ISO, "dd/MM/yyyy HH:mm:ss", ou número serial do Sheets
  function _parseData(val) {
    if (!val) return null
    // Número serial Sheets (dias desde 30/12/1899)
    if (!isNaN(val) && String(val).length <= 10) {
      const ms = (Number(val) - 25569) * 86400000
      return isNaN(ms) ? null : new Date(ms)
    }
    // dd/MM/yyyy HH:mm:ss
    const m = String(val).match(/^(\d{2})\/(\d{2})\/(\d{4})\s+(\d{2}):(\d{2}):(\d{2})/)
    if (m) return new Date(+m[3], +m[2]-1, +m[1], +m[4], +m[5], +m[6])
    // ISO e outros
    const d = new Date(val)
    return isNaN(d) ? null : d
  }

  function _formatarData(val) {
    const d = _parseData(val)
    if (!d) return val || '—'
    return d.toLocaleDateString('pt-BR') + ' ' + d.toLocaleTimeString('pt-BR', { hour:'2-digit', minute:'2-digit' })
  }

  /* Retorna "dd/MM" de um Date */
  function _ddMM(d) {
    return (d.getDate().toString().padStart(2,'0')) + '/' +
           ((d.getMonth()+1).toString().padStart(2,'0'))
  }

  /* ── Status visual ─────────────────────────────────────── */
  function _setStatus(msg, tipo) {
    const el = document.getElementById('histStatus')
    if (!el) return
    const cores = { ok:'#dcfce7', erro:'#fee2e2', info:'#eff6ff', '':'var(--surface2)' }
    const txts  = { ok:'#166534', erro:'#991b1b', info:'#1e40af', ''  :'var(--text-muted)' }
    el.style.display     = msg ? 'block' : 'none'
    el.style.background  = cores[tipo] || cores['']
    el.style.color       = txts[tipo]  || txts['']
    el.textContent       = msg
  }

  /* ── Carrega as abas em paralelo ─────────────────────── */
  window.histCarregar = async function() {
    const sel = document.getElementById('histPcaSelector')
    if (!sel || !sel.value) { _setStatus('<i data-lucide="alert-triangle" style="width:14px;height:14px;flex-shrink:0;"></i> Selecione um PCA.', 'info'); return }

    const pca = (typeof pcaGetLista === 'function' ? pcaGetLista() : [])
                .find(p => p.id === sel.value) || (typeof pcaGetAtivo === 'function' ? pcaGetAtivo() : null)
    if (!pca?.sheetId) { _setStatus('<i data-lucide="alert-triangle" style="width:14px;height:14px;flex-shrink:0;"></i> PCA sem planilha configurada.', 'erro'); return }
    if (!GS_API_KEY)   { _setStatus('<i data-lucide="alert-triangle" style="width:14px;height:14px;flex-shrink:0;"></i> API Key não configurada.', 'erro'); return }

    _setStatus(' Carregando histórico...', 'info')

    try {
      // Abas do PCA + aba de declarações da PCA_CONFIG (lidas em paralelo)
      const [rowsAdd, rowsMod, rowsExcl] = await Promise.all([
        _lerAba(pca.sheetId, 'HISTORICO_ADICIONADOS'),
        _lerAba(pca.sheetId, 'HISTORICO_MODIFICADOS'),
        _lerAba(pca.sheetId, 'HISTORICO_EXCLUIDOS'),
      ])

      _dados.add  = _toObjetos(rowsAdd)
      _dados.mod  = _toObjetos(rowsMod)
      _dados.excl = _toObjetos(rowsExcl)

      // Carrega declarações da PCA_CONFIG (filtrado pelo pcaId)
      _dados.decl = []
      if (CONFIG_SHEET_ID && GS_API_KEY) {
        try {
          const rowsDecl = await _lerAba(CONFIG_SHEET_ID, 'DECLARAÇÕES FEITAS')
          const todos = _toObjetos(rowsDecl)
          // Filtra pelo PCA selecionado
          _dados.decl = todos.filter(r => !r['PCA_ID'] || r['PCA_ID'] === sel.value || r['PCA_ID'] === '')
        } catch(_) { _dados.decl = [] }
      }

      _setStatus('', '')
      _renderCards()
      _renderGraficos()
      _renderTabela(_abaAtiva)
    } catch(e) {
      _setStatus('<i data-lucide="x-circle" style="width:14px;height:14px;flex-shrink:0;"></i> Erro ao carregar: ' + e.message, 'erro')
      console.error('[Histórico]', e)
    }
  }

  /* ── Cards de resumo ───────────────────────────────────── */
  function _renderCards() {
    const set = (id, v) => { const el = document.getElementById(id); if (el) el.textContent = v }
    set('histCardAdd',  _dados.add.length)
    set('histCardMod',  _dados.mod.length)
    set('histCardExcl', _dados.excl.length)
    set('histCardDecl', _dados.decl.length)
  }

  /* ── Gráficos ──────────────────────────────────────────── */
  function _renderGraficos() {
    _renderPizza()
    _renderBarra()
  }

  function _renderPizza() {
    const canvas = document.getElementById('histChartPizza')
    const empty  = document.getElementById('histChartPizzaEmpty')
    if (!canvas) return

    const total = _dados.add.length + _dados.mod.length + _dados.excl.length
    if (total === 0) {
      canvas.style.display = 'none'
      if (empty) empty.style.display = 'block'
      if (_chartPizza) { _chartPizza.destroy(); _chartPizza = null }
      return
    }
    canvas.style.display = 'block'
    if (empty) empty.style.display = 'none'

    if (_chartPizza) _chartPizza.destroy()
    _chartPizza = new Chart(canvas, {
      type: 'doughnut',
      data: {
        labels: ['Adicionados', 'Modificados', 'Excluídos'],
        datasets: [{
          data           : [_dados.add.length, _dados.mod.length, _dados.excl.length],
          backgroundColor: ['rgba(16,185,129,.75)', 'rgba(245,158,11,.75)', 'rgba(239,68,68,.75)'],
          borderColor    : ['#10b981', '#f59e0b', '#ef4444'],
          borderWidth    : 2,
          hoverOffset    : 8,
        }]
      },
      options: {
        responsive       : true,
        maintainAspectRatio: false,
        plugins: {
          legend : { position: 'bottom', labels: { font: { size: 12 }, padding: 14 } },
          tooltip: { callbacks: {
            label: ctx => ` ${ctx.label}: ${ctx.parsed} (${Math.round(ctx.parsed/total*100)}%)`
          }}
        }
      }
    })
  }

  function _renderBarra() {
    const canvas = document.getElementById('histChartBarra')
    const empty  = document.getElementById('histChartBarraEmpty')
    if (!canvas) return

    // Últimos 14 dias
    const hoje = new Date(); hoje.setHours(23, 59, 59, 999)
    const dias = []
    for (let i = 13; i >= 0; i--) {
      const d = new Date(hoje); d.setDate(d.getDate() - i); d.setHours(0,0,0,0)
      dias.push(d)
    }
    const labels = dias.map(_ddMM)

    function _contarPorDia(registros, campoData) {
      const counts = new Array(14).fill(0)
      registros.forEach(r => {
        const d = _parseData(r[campoData])
        if (!d) return
        const dayStr = _ddMM(d)
        const idx    = labels.indexOf(dayStr)
        if (idx !== -1) counts[idx]++
      })
      return counts
    }

    const addCounts  = _contarPorDia(_dados.add,  'DATA_ADICAO')
    const modCounts  = _contarPorDia(_dados.mod,  'DATA_HORA')
    const exclCounts = _contarPorDia(_dados.excl, 'DATA_EXCLUSAO')

    const total = addCounts.reduce((a,b)=>a+b,0) + modCounts.reduce((a,b)=>a+b,0) + exclCounts.reduce((a,b)=>a+b,0)
    if (total === 0) {
      canvas.style.display = 'none'
      if (empty) empty.style.display = 'block'
      if (_chartBarra) { _chartBarra.destroy(); _chartBarra = null }
      return
    }
    canvas.style.display = 'block'
    if (empty) empty.style.display = 'none'

    if (_chartBarra) _chartBarra.destroy()
    _chartBarra = new Chart(canvas, {
      type: 'bar',
      data: {
        labels,
        datasets: [
          { label:'Adicionados', data: addCounts,  backgroundColor:'rgba(16,185,129,.7)',  borderColor:'#10b981', borderWidth:1.5, borderRadius:4 },
          { label:'Modificados', data: modCounts,  backgroundColor:'rgba(245,158,11,.7)', borderColor:'#f59e0b', borderWidth:1.5, borderRadius:4 },
          { label:'Excluídos',   data: exclCounts, backgroundColor:'rgba(239,68,68,.7)',  borderColor:'#ef4444', borderWidth:1.5, borderRadius:4 },
        ]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        scales: {
          x: { stacked: true, grid: { display: false }, ticks: { font: { size: 11 } } },
          y: { stacked: true, beginAtZero: true, ticks: { precision: 0, font: { size: 11 } }, grid: { color:'rgba(0,0,0,.05)' } }
        },
        plugins: {
          legend: { position:'bottom', labels: { font:{ size:12 }, padding:12 } },
          tooltip: { mode:'index', intersect:false }
        }
      }
    })
  }

  /* ── Tabela de registros recentes ──────────────────────── */
  const _COLUNAS = {
    add : ['DATA_ADICAO', 'SEQUENCIAL', 'PRODUTO', 'CÓDIGO', 'QUANTIDADE', 'VALOR UNITÁRIO', 'LOCAL'],
    mod : ['DATA_HORA',   'SEQUENCIAL', 'CAMPO',   'VALOR_ANTES', 'VALOR_DEPOIS', 'OPERADOR'],
    excl: ['DATA_EXCLUSAO','SEQUENCIAL','PRODUTO',  'CÓDIGO', 'QUANTIDADE', 'LOCAL'],
    decl: ['DATA_CRIACAO','ID','PCA_NOME','REPARTICAO','USUARIO','QTD_ITENS','VALOR_TOTAL','CODIGO_AUTENTICIDADE'],
  }

  // Campo de data canônico por aba
  const _CAMPO_DATA = { add:'DATA_ADICAO', mod:'DATA_HORA', excl:'DATA_EXCLUSAO', decl:'DATA_CRIACAO' }

  /* ── Estado interno: paginação e ordem ──────────────────── */
  let _histPagina = 1
  let _histDesc   = true   // true = mais recente primeiro

  /* ── Troca de aba: reseta página ─────────────────────────── */
  window.histMostrarTabela = function(aba) {
    _abaAtiva   = aba
    _histPagina = 1
    ;['add','mod','excl','decl'].forEach(a => {
      const btn = document.getElementById('histTab-' + a)
      if (btn) btn.classList.toggle('hist-tab-active', a === aba)
    })
    _renderTabela(aba)
  }

  /* ── Toggle de ordenação por data ────────────────────────── */
  window.histToggleOrdem = function() {
    _histDesc   = !_histDesc
    _histPagina = 1
    const icon  = document.getElementById('histOrdemIcon')
    const label = document.getElementById('histOrdemLabel')
    if (icon) {
      icon.setAttribute('data-lucide', _histDesc ? 'arrow-down' : 'arrow-up')
      if (typeof lucide !== 'undefined') lucide.createIcons({ nodes: [icon] })
    }
    if (label) label.textContent = _histDesc ? 'Mais recente' : 'Mais antigo'
    _renderTabela(_abaAtiva)
  }

  /* ── Aplica filtros de texto, data e repartição ───────────── */
  function _filtrar(registros, campoData) {
    const texto      = (document.getElementById('histFiltroTexto')?.value  || '').toLowerCase().trim()
    const dataIni    = document.getElementById('histFiltroDataIni')?.value || ''
    const dataFim    = document.getElementById('histFiltroDataFim')?.value || ''
    const reptFiltro = window._reptFiltroAtivo || null

    return registros.filter(r => {
      if (reptFiltro && 'LOCAL' in r) {
        if ((r['LOCAL'] || '').trim().toUpperCase() !== reptFiltro.codigo.trim().toUpperCase()) return false
      }
      if (texto) {
        const haystack = Object.values(r).join(' ').toLowerCase()
        if (!haystack.includes(texto)) return false
      }
      if (dataIni || dataFim) {
        const d = _parseData(r[campoData])
        if (!d) return false
        const ts = new Date(d.getFullYear(), d.getMonth(), d.getDate())
        if (dataIni) {
          const [ai, mi, di] = dataIni.split('-').map(Number)
          if (ts < new Date(ai, mi - 1, di)) return false
        }
        if (dataFim) {
          const [af, mf, df] = dataFim.split('-').map(Number)
          if (ts > new Date(af, mf - 1, df)) return false
        }
      }
      return true
    })
  }

  window._histAplicarFiltroReparticao = function() { _renderTabela(_abaAtiva) }

  /* ── Renderiza botões de paginação ───────────────────────── */
  function _renderPaginacao(total, perPage) {
    const wrap = document.getElementById('histPaginacao')
    if (!wrap) return
    wrap.innerHTML = ''
    if (perPage === 0 || total === 0 || total <= perPage) return

    const totalPags = Math.ceil(total / perPage)
    const cur       = _histPagina

    const _btn = (conteudo, pagAlvo, ativo, desabilitado, ehIcone) => {
      const b  = document.createElement('button')
      b.className = 'hist-pag-btn' + (ativo ? ' hist-pag-ativo' : '')
      b.disabled  = desabilitado || ativo
      if (ehIcone) b.innerHTML = `<i data-lucide="${conteudo}" style="width:13px;height:13px;pointer-events:none;"></i>`
      else         b.textContent = conteudo
      if (!desabilitado && !ativo) {
        b.addEventListener('click', () => { _histPagina = pagAlvo; _renderTabela(_abaAtiva) })
      }
      wrap.appendChild(b)
    }

    // Anterior
    _btn('chevron-left', cur - 1, false, cur === 1, true)

    // Páginas numeradas com reticências
    const delta = 1
    let ultimoExibido = 0
    for (let p = 1; p <= totalPags; p++) {
      const visivel = p === 1 || p === totalPags || (p >= cur - delta && p <= cur + delta)
      if (visivel) {
        if (ultimoExibido && p - ultimoExibido > 1) {
          const sp = document.createElement('span')
          sp.textContent = '…'
          sp.style.cssText = 'padding:0 4px;color:var(--text-muted);font-size:12px;line-height:30px;user-select:none;'
          wrap.appendChild(sp)
        }
        _btn(p, p, p === cur, false, false)
        ultimoExibido = p
      }
    }

    // Próxima
    _btn('chevron-right', cur + 1, false, cur === totalPags, true)

    if (typeof lucide !== 'undefined') lucide.createIcons({ nodes: [wrap] })
  }

  /* ── Renderiza tabela: ordem → filtro → paginação ────────── */
  function _renderTabela(aba) {
    const head = document.getElementById('histTabelaHead')
    const body = document.getElementById('histTabelaBody')
    const info = document.getElementById('histTabelaInfo')
    if (!head || !body) return

    const campoData = _CAMPO_DATA[aba]

    // 1. Cópia e ordenação por data
    const ordenados = (_dados[aba] || []).slice().sort((a, b) => {
      const da = _parseData(a[campoData])
      const db = _parseData(b[campoData])
      if (!da && !db) return 0
      if (!da) return 1
      if (!db) return -1
      return _histDesc ? db - da : da - db
    })

    // 2. Filtros
    const filtrados = _filtrar(ordenados, campoData)
    const cols      = _COLUNAS[aba] || Object.keys(ordenados[0] || {}).slice(0, 7)

    // 3. Badge de resultados
    const badge   = document.getElementById('histFiltroBadge')
    const filtrou = filtrados.length !== ordenados.length
    if (badge) {
      badge.style.display = filtrou ? 'inline-block' : 'none'
      badge.textContent   = filtrou ? `${filtrados.length} de ${ordenados.length} resultado(s)` : ''
    }

    // 4. Paginação
    const perPageEl = document.getElementById('histPerPage')
    const perPage   = perPageEl ? (parseInt(perPageEl.value) || 0) : 7
    const total     = filtrados.length
    const totalPags = perPage === 0 ? 1 : Math.max(1, Math.ceil(total / perPage))
    if (_histPagina > totalPags) _histPagina = 1

    const exibidos = perPage === 0
      ? filtrados
      : filtrados.slice((_histPagina - 1) * perPage, _histPagina * perPage)

    // 5. Cabeçalho da tabela
    head.innerHTML = '<tr>' + cols.map(col => `<th title="${col}">${col}</th>`).join('') + '</tr>'

    // 6. Corpo vazio
    if (exibidos.length === 0) {
      const msg = filtrou ? 'Nenhum registro corresponde aos filtros.' : 'Nenhum registro encontrado.'
      body.innerHTML = `<tr><td colspan="${cols.length}" style="text-align:center;padding:28px;color:var(--text-muted);font-size:13px;">${msg}</td></tr>`
      if (info) info.textContent = ''
      _renderPaginacao(0, perPage)
      return
    }

    // 7. Corpo com dados
    body.innerHTML = exibidos.map((r, idx) => {
      const tds = cols.map(col => {
        let v = r[col] ?? '—'
        if (col === campoData) v = _formatarData(v)
        return `<td title="${String(v)}">${v}</td>`
      }).join('')
      return `<tr style="${idx % 2 !== 0 ? 'background:var(--surface2)' : ''}">${tds}</tr>`
    }).join('')

    // 8. Rodapé informativo
    if (info) {
      const direcao = _histDesc ? 'mais recente primeiro' : 'mais antigo primeiro'
      if (perPage === 0) {
        info.textContent = `${total} registro(s) · ${direcao}`
      } else {
        const ini = (_histPagina - 1) * perPage + 1
        const fim = Math.min(_histPagina * perPage, total)
        info.textContent = `Exibindo ${ini}–${fim} de ${total} registro(s) · ${direcao}`
      }
    }

    _renderPaginacao(total, perPage)
  }

  /* ── API pública ─────────────────────────────────────────── */
  window.histAplicarFiltros = function() { _histPagina = 1; _renderTabela(_abaAtiva) }

  window.histLimparFiltros = function() {
    const _set = (id, v) => { const el = document.getElementById(id); if (el) el.value = v }
    _set('histFiltroTexto', '')
    _set('histFiltroDataIni', '')
    _set('histFiltroDataFim', '')
    const pp = document.getElementById('histPerPage')
    if (pp) pp.value = '7'
    _histDesc   = true
    _histPagina = 1
    const icon  = document.getElementById('histOrdemIcon')
    const label = document.getElementById('histOrdemLabel')
    if (icon) { icon.setAttribute('data-lucide', 'arrow-down'); if (typeof lucide !== 'undefined') lucide.createIcons({ nodes: [icon] }) }
    if (label) label.textContent = 'Mais recente'
    _renderTabela(_abaAtiva)
  }

  /* ── Preenche selector de PCA ao abrir ─────────────────── */
  /* Delega para pcaPopularSelects (fonte única de verdade):
     já filtra ativoConfig=true e usa p.id como value */
  function _preencherSelector() {
    if (typeof window.pcaPopularSelects === 'function') {
      window.pcaPopularSelects()
    }
  }

  /* ── Hook: carrega ao abrir a aba ───────────────────────── */
  const _cfgMostrarSecaoOrigHist = cfgMostrarSecao
  cfgMostrarSecao = function(id) {
    _cfgMostrarSecaoOrigHist(id)
    if (id === 'historico') {
      _preencherSelector()
      // Só carrega se ainda não tem dados
      if (_dados.add.length === 0 && _dados.mod.length === 0 && _dados.excl.length === 0 && _dados.decl.length === 0) {
        histCarregar()
      }
    }
  }

})() // fim IIFE Histórico


// ================================================================
//  MÓDULO APROVAÇÃO — PREVIA_ADICIONADOS / MODIFICADOS / EXCLUIDOS
//  Expõe: aprovCarregar, aprovMostrarTab, aprovAprovar,
//         aprovRejeitar, aprovAprovarSelecionados, aprovRejeitarSelecionados
// ================================================================
;(function() {
  "use strict"

  // Estado interno
  let _tabAtiva   = "adicionar"
  let _dados      = { adicionar:[], editar:[], excluir:[] }
  let _selecionados = new Set()

  // ── Inicialização da aba ─────────────────────────────────────
  function _onAbrir() {
    _popularSelector()
    aprovCarregar()
  }

  // Sincroniza o selector com a lista gerenciada por _pcaPopularSelects()
  // (chamada automaticamente via _pcaPopularSelects ao iniciar/mudar PCAs)
  function _popularSelector() {
    if (typeof window.pcaPopularSelects === "function") {
      window.pcaPopularSelects()
    }
    _atualizarStatus()
  }

  // Atualiza o span de status do seletor de aprovação
  function _atualizarStatus() {
    const sel    = document.getElementById("aprovPcaSelector")
    const status = document.getElementById("aprovPcaStatus")
    if (!sel || !status) return
    const lista = typeof window.pcaGetLista === "function" ? window.pcaGetLista() : []
    const pca   = lista.find(p => p.id === sel.value)
    if (pca?.ativoConfig === false) {
      status.textContent = "PCA inativo — ative em Gerenciar PCAs"
      status.style.color = "#6b7280"
    } else {
      status.textContent = pca?.sheetId ? "" + (pca.aba || "DADOSPCA") : "Sem planilha"
      status.style.color = ""
    }
  }

  // Troca de PCA: atualiza status e recarrega pendentes
  window.aprovTrocarPca = function() {
    _atualizarStatus()
    aprovCarregar()
  }

  // Helper: resolve sheetId a partir do p.id selecionado no aprovPcaSelector
  function _aprovSheetId() {
    const sel = document.getElementById("aprovPcaSelector")
    if (!sel || !sel.value) return GS_SHEET_ID || ""
    const lista = typeof window.pcaGetLista === "function" ? window.pcaGetLista() : []
    const pca   = lista.find(p => p.id === sel.value)
    return pca?.sheetId || GS_SHEET_ID || ""
  }

  // ── Carrega pendentes do PCA selecionado ─────────────────────
  window.aprovCarregar = async function() {
    const sheetId = _aprovSheetId()
    if (!sheetId) { _setStatus(" Nenhum PCA selecionado."); return }

    _setStatus(" Carregando pendentes...")
    _selecionados.clear()

    try {
      const url = WEBAPP_URL
        + "?acao=listarPrevias"
        + "&sheetId=" + encodeURIComponent(sheetId)
        + "&tipo=todos&status=pendente"

      const res  = await fetch(url, { method:"GET", mode:"cors" })
      const json = await res.json()
      if (!json.ok) throw new Error(json.erro || "Erro desconhecido")

      // Agrupa por tipo
      _dados = { adicionar:[], editar:[], excluir:[] }
      ;(json.itens || []).forEach(item => {
        const t = String(item.TIPO_OPERACAO || "").toLowerCase()
        if (_dados[t]) _dados[t].push(item)
      })

      _atualizarContadores()
      _renderizarTabela(_tabAtiva)
      _atualizarBadgeNav()

      const total = json.total || 0
      _setStatus(total === 0
        ? "Nenhum item pendente."
        : ` ${total} item(s) aguardando aprovação.`)
    } catch(e) {
      _setStatus("Erro ao carregar: " + e.message)
    }
  }

  // ── Mostra tab de tipo ───────────────────────────────────────
  window.aprovMostrarTab = function(tipo) {
    _tabAtiva = tipo
    _selecionados.clear()

    document.querySelectorAll(".aprov-tab-btn").forEach(btn => {
      btn.classList.remove("aprov-tab-ativo")
      btn.style.background  = "var(--surface2)"
      btn.style.color       = "var(--text-muted)"
      btn.style.border      = "1.5px solid var(--border)"
      btn.style.fontWeight  = "600"
    })

    const cores = { adicionar:["#10b981","#059669"], editar:["#f59e0b","#d97706"], excluir:["#ef4444","#dc2626"] }
    const [c1, c2] = cores[tipo] || ["#6366f1","#4f46e5"]
    const btnAtivo = document.getElementById("aprovTab-" + tipo)
    if (btnAtivo) {
      btnAtivo.classList.add("aprov-tab-ativo")
      btnAtivo.style.background = `linear-gradient(135deg,${c1},${c2})`
      btnAtivo.style.color      = "#fff"
      btnAtivo.style.border     = `1.5px solid ${c1}`
      btnAtivo.style.fontWeight = "700"
    }

    ;["adicionar","editar","excluir"].forEach(t => {
      const el = document.getElementById("aprovPanel-" + t)
      if (el) el.style.display = t === tipo ? "" : "none"
    })

    _renderizarTabela(tipo)
    _atualizarAcoesLote()
  }

  // ── Renderiza tabela de um tipo ──────────────────────────────
  function _renderizarTabela(tipo) {
    const container = document.getElementById("aprovTabela-" + tipo)
    if (!container) return
    const itens = _dados[tipo] || []

    if (itens.length === 0) {
      const emojis = { adicionar:"", editar:"", excluir:"" }
      const labels = { adicionar:"adições", editar:"modificações", excluir:"exclusões" }
      container.innerHTML = `<div class="aprov-empty">
        <div class="aprov-empty-icon">${emojis[tipo]||""}</div>
        <div>Nenhuma ${labels[tipo]||"operação"} pendente de aprovação.</div>
      </div>`
      return
    }

    const isCols = tipo === "adicionar" || tipo === "excluir"
    let th = `<th style="padding:10px 8px;text-align:center;width:36px;"><input type="checkbox" class="aprov-check" onchange="window._aprovToggleTodos('${tipo}',this.checked)" title="Selecionar todos"></th>`
      + `<th style="padding:10px 12px;text-align:left;white-space:nowrap;">Seq.</th>`
      + `<th style="padding:10px 12px;text-align:left;">Produto</th>`
      + (tipo === "editar" ? `<th style="padding:10px 12px;text-align:left;">Campos alterados</th>` : `<th style="padding:10px 12px;text-align:left;">Dados principais</th>`)
      + `<th style="padding:10px 12px;text-align:left;white-space:nowrap;">Enviado em</th>`
      + `<th style="padding:10px 12px;text-align:center;white-space:nowrap;">Ações</th>`

    const rows = itens.map(item => {
      let cols = [], vals = [], valsAntes = []
      try { cols = JSON.parse(item.COLUNAS_JSON || "[]") } catch(_) {}
      try { vals = JSON.parse(item.DADOS_JSON   || "[]") } catch(_) {}
      try { valsAntes = item.DADOS_ANTES_JSON ? JSON.parse(item.DADOS_ANTES_JSON) : [] } catch(_) {}

      const idx      = col => cols.indexOf(col)
      const val      = col => vals[idx(col)] ?? ""
      const valAntes = col => valsAntes[idx(col)] ?? ""

      const seq     = item.SEQUENCIAL || val("SEQUENCIAL") || "—"
      const produto = val("PRODUTO")  || "—"
      const dataEnv = item.DATA_ENVIO ? new Date(item.DATA_ENVIO).toLocaleString("pt-BR") : "—"
      const id      = item.PREVIA_ID

      // Célula de conteúdo (varia por tipo)
      let conteudoCell = ""
      if (tipo === "editar") {
        // Mostra campos que mudaram
        const mudancas = cols.map((col, i) => {
          const a = String(valsAntes[i] ?? "")
          const d = String(vals[i]     ?? "")
          if (a === d || a === "" && d === "") return null
          return `<div style="margin-bottom:4px;">
            <span style="font-size:11px;color:var(--text-muted);font-weight:600;">${col}:</span><br>
            <span class="aprov-diff-antes">${a||"(vazio)"}</span>
            <span style="color:var(--text-muted);margin:0 4px;">→</span>
            <span class="aprov-diff-depois">${d||"(vazio)"}</span>
          </div>`
        }).filter(Boolean)
        conteudoCell = mudancas.length > 0
          ? mudancas.slice(0,4).join("") + (mudancas.length > 4 ? `<span style="font-size:11px;color:var(--text-muted);">+${mudancas.length-4} mais...</span>` : "")
          : "<span style='font-size:12px;color:var(--text-muted);'>Sem alterações detectadas</span>"
      } else {
        // Mostra colunas principais
        const principais = ["LOCAL","PRODUTO","UNIDADE DE MEDIDA","QUANTIDADE","VALOR UNITÁRIO","VALOR TOTAL","DATA PARA CONTRATAÇÃO"]
        conteudoCell = principais.map(c => {
          const v = val(c); if (!v) return null
          return `<span style="font-size:11px;"><b style="color:var(--text-muted);">${c}:</b> ${v}</span>`
        }).filter(Boolean).slice(0,4).join("<br>") || "—"
      }

      const checked = _selecionados.has(id) ? "checked" : ""
      return `<tr class="aprov-row${_selecionados.has(id)?" selecionado":""}" id="aprovRow-${id}" style="border-bottom:1px solid var(--border);">
        <td style="padding:10px 8px;text-align:center;"><input type="checkbox" class="aprov-check" ${checked} onchange="window._aprovToggle('${id}','${tipo}',this.checked)"></td>
        <td style="padding:10px 12px;font-weight:700;color:var(--text);white-space:nowrap;">${seq}</td>
        <td style="padding:10px 12px;max-width:200px;font-weight:600;color:var(--text);">${produto}</td>
        <td style="padding:10px 12px;max-width:300px;line-height:1.6;">${conteudoCell}</td>
        <td style="padding:10px 12px;font-size:12px;color:var(--text-muted);white-space:nowrap;">${dataEnv}</td>
        <td style="padding:10px 12px;text-align:center;">
          <div style="display:flex;gap:6px;justify-content:center;flex-wrap:wrap;">
            <button class="aprov-btn-aprovar" id="aprovBtnApr-${id}" onclick="window.aprovAprovar('${id}','${tipo}')"><i data-lucide="check-circle" style="width:14px;height:14px;flex-shrink:0;"></i> Aprovar</button>
            <button class="aprov-btn-rejeitar" id="aprovBtnRej-${id}" onclick="window.aprovRejeitarPrompt('${id}','${tipo}')"><i data-lucide="x-circle" style="width:14px;height:14px;flex-shrink:0;"></i> Rejeitar</button>
          </div>
        </td>
      </tr>`
    }).join("")

    container.innerHTML = `
      <table style="width:100%;border-collapse:collapse;font-size:13px;">
        <thead><tr style="background:var(--surface2);border-bottom:2px solid var(--border);">${th}</tr></thead>
        <tbody>${rows}</tbody>
      </table>`
  }

  // ── Aprovar item individual ──────────────────────────────────
  window.aprovAprovar = async function(previaId, tipo) {
    const sheetId  = _aprovSheetId()
    const btnApr   = document.getElementById("aprovBtnApr-" + previaId)
    const btnRej   = document.getElementById("aprovBtnRej-" + previaId)

    if (btnApr) { btnApr.disabled = true; btnApr.textContent = "..." }
    if (btnRej)   btnRej.disabled = true

    try {
      const res  = await fetch(WEBAPP_URL, {
        method: "POST", mode: "cors",
        headers: { "Content-Type":"application/x-www-form-urlencoded" },
        body: new URLSearchParams({ acao:"aprovarPrevia", sheetId, previaId, tipo }).toString()
      })
      const json = await res.json()
      if (!json.ok) throw new Error(json.erro || "Erro desconhecido")

      mostrarToast("Item aprovado e operação executada!", "success")

      // Remove da lista local e re-renderiza
      _dados[tipo] = _dados[tipo].filter(i => i.PREVIA_ID !== previaId)
      _selecionados.delete(previaId)
      _atualizarContadores()
      _renderizarTabela(tipo)
      _atualizarBadgeNav()
      _atualizarAcoesLote()

      // Recarrega dados do PCA para refletir mudanças
      if (typeof carregarDoSheets === "function") {
        setTimeout(() => carregarDoSheets(), 800)
      }
    } catch(e) {
      mostrarToast("Erro ao aprovar: " + e.message, "error")
      if (btnApr) { btnApr.disabled = false; btnApr.textContent = "Aprovar" }
      if (btnRej)   btnRej.disabled = false
    }
  }

  // ── Rejeitar com prompt de motivo ────────────────────────────
  window.aprovRejeitarPrompt = function(previaId, tipo) {
    const motivo = prompt("Motivo da rejeição (opcional):")
    if (motivo === null) return // cancelou
    window.aprovRejeitar(previaId, tipo, motivo)
  }

  window.aprovRejeitar = async function(previaId, tipo, motivo) {
    const sheetId = _aprovSheetId()
    const btnApr  = document.getElementById("aprovBtnApr-" + previaId)
    const btnRej  = document.getElementById("aprovBtnRej-" + previaId)

    if (btnRej) { btnRej.disabled = true; btnRej.textContent = "..." }
    if (btnApr)   btnApr.disabled = true

    try {
      const res  = await fetch(WEBAPP_URL, {
        method: "POST", mode: "cors",
        headers: { "Content-Type":"application/x-www-form-urlencoded" },
        body: new URLSearchParams({ acao:"rejeitarPrevia", sheetId, previaId, tipo, motivo:motivo||"" }).toString()
      })
      const json = await res.json()
      if (!json.ok) throw new Error(json.erro || "Erro desconhecido")

      mostrarToast("Item rejeitado.", "warn")

      _dados[tipo] = _dados[tipo].filter(i => i.PREVIA_ID !== previaId)
      _selecionados.delete(previaId)
      _atualizarContadores()
      _renderizarTabela(tipo)
      _atualizarBadgeNav()
      _atualizarAcoesLote()
    } catch(e) {
      mostrarToast("Erro ao rejeitar: " + e.message, "error")
      if (btnRej) { btnRej.disabled = false; btnRej.textContent = "Rejeitar" }
      if (btnApr)   btnApr.disabled = false
    }
  }

  // ── Seleção múltipla ─────────────────────────────────────────
  window._aprovToggle = function(id, tipo, checked) {
    if (checked) _selecionados.add(id)
    else         _selecionados.delete(id)
    const row = document.getElementById("aprovRow-" + id)
    if (row) row.classList.toggle("selecionado", checked)
    _atualizarAcoesLote()
  }

  window._aprovToggleTodos = function(tipo, checked) {
    ;(_dados[tipo] || []).forEach(item => {
      if (checked) _selecionados.add(item.PREVIA_ID)
      else         _selecionados.delete(item.PREVIA_ID)
      const row = document.getElementById("aprovRow-" + item.PREVIA_ID)
      if (row) row.classList.toggle("selecionado", checked)
    })
    _atualizarAcoesLote()
  }

  window.aprovDesmarcarTodos = function() {
    _selecionados.clear()
    document.querySelectorAll(".aprov-check").forEach(cb => cb.checked = false)
    document.querySelectorAll(".aprov-row").forEach(r => r.classList.remove("selecionado"))
    _atualizarAcoesLote()
  }

  // ── Aprovar/Rejeitar todos selecionados ──────────────────────
  window.aprovAprovarSelecionados = async function() {
    if (_selecionados.size === 0) return
    if (!confirm(`Aprovar ${_selecionados.size} item(s) selecionado(s)?`)) return
    const ids = [..._selecionados]
    // Descobre tipo de cada id
    for (const id of ids) {
      let tipo = null
      for (const t of ["adicionar","editar","excluir"]) {
        if (_dados[t].some(i => i.PREVIA_ID === id)) { tipo = t; break }
      }
      if (tipo) await window.aprovAprovar(id, tipo)
    }
  }

  window.aprovRejeitarSelecionados = async function() {
    if (_selecionados.size === 0) return
    const motivo = prompt(`Motivo para rejeitar ${_selecionados.size} item(s) (opcional):`)
    if (motivo === null) return
    const ids = [..._selecionados]
    for (const id of ids) {
      let tipo = null
      for (const t of ["adicionar","editar","excluir"]) {
        if (_dados[t].some(i => i.PREVIA_ID === id)) { tipo = t; break }
      }
      if (tipo) await window.aprovRejeitar(id, tipo, motivo)
    }
  }

  // ── Helpers internos ─────────────────────────────────────────
  function _atualizarContadores() {
    ;["adicionar","editar","excluir"].forEach(t => {
      const el = document.getElementById("aprovCount-" + t)
      if (el) el.textContent = (_dados[t]||[]).length
    })
  }

  function _atualizarBadgeNav() {
    const total = Object.values(_dados).reduce((s,arr) => s + arr.length, 0)
    const badge = document.getElementById("aprovBadgeNav")
    if (!badge) return
    if (total > 0) {
      badge.textContent = total
      badge.style.display = "inline-block"
    } else {
      badge.style.display = "none"
    }
  }

  function _atualizarAcoesLote() {
    const n = _selecionados.size
    const el = document.getElementById("aprovAcoesLote")
    const lbl = document.getElementById("aprovLoteSelecionados")
    if (!el) return
    el.style.display = n > 0 ? "flex" : "none"
    if (lbl) lbl.textContent = n + " selecionado" + (n !== 1 ? "s" : "")
  }

  function _setStatus(msg) {
    const el = document.getElementById("aprovStatus")
    if (el) el.textContent = msg
  }

  // ── Hook na abertura da seção ────────────────────────────────
  // Injeta no cfgMostrarSecao quando id === "aprovacao"
  const _origCfgMostrar = window.cfgMostrarSecao
  if (typeof _origCfgMostrar === "function") {
    window.cfgMostrarSecao = function(id) {
      _origCfgMostrar(id)
      if (id === "aprovacao") _onAbrir()
    }
  }

  // ── Intercepta as 3 operações CRUD para redirecionar para Prévia ──
  // A flag window._aprovacaoAtiva controla se o fluxo de aprovação está ativo.
  // Por padrão: ATIVO. O usuário pode desativar em Configurações no futuro.
  window._aprovacaoAtiva = true

  // Substitui o envio direto de adicionarItem pela prévia
  window._aprovEnviarAdicao = async function(sheetId, aba, colunas, dados, onSuccess, onError) {
    if (!window._aprovacaoAtiva) { onError(new Error("Aprovação inativa")); return }
    try {
      const res  = await fetch(WEBAPP_URL, {
        method:"POST", mode:"cors",
        headers:{"Content-Type":"application/x-www-form-urlencoded"},
        body: new URLSearchParams({
          acao:"enviarParaPrevia", tipo:"adicionar",
          sheetId, aba,
          colunas: JSON.stringify(colunas),
          dados:   JSON.stringify(dados),
        }).toString()
      })
      const json = await res.json()
      if (!json.ok) throw new Error(json.erro || "Erro")
      onSuccess(json)
    } catch(e) { onError(e) }
  }

  window._aprovEnviarEdicao = async function(sheetId, aba, linha, colunas, dados, dadosAntes, sequencial, onSuccess, onError) {
    if (!window._aprovacaoAtiva) { onError(new Error("Aprovação inativa")); return }
    try {
      const res  = await fetch(WEBAPP_URL, {
        method:"POST", mode:"cors",
        headers:{"Content-Type":"application/x-www-form-urlencoded"},
        body: new URLSearchParams({
          acao:"enviarParaPrevia", tipo:"editar",
          sheetId, aba, linha: String(linha), sequencial: String(sequencial),
          colunas:    JSON.stringify(colunas),
          dados:      JSON.stringify(dados),
          dadosAntes: JSON.stringify(dadosAntes),
        }).toString()
      })
      const json = await res.json()
      if (!json.ok) throw new Error(json.erro || "Erro")
      onSuccess(json)
    } catch(e) { onError(e) }
  }

  window._aprovEnviarExclusao = async function(sheetId, aba, linha, colunas, dados, sequencial, onSuccess, onError) {
    if (!window._aprovacaoAtiva) { onError(new Error("Aprovação inativa")); return }
    try {
      const res  = await fetch(WEBAPP_URL, {
        method:"POST", mode:"cors",
        headers:{"Content-Type":"application/x-www-form-urlencoded"},
        body: new URLSearchParams({
          acao:"enviarParaPrevia", tipo:"excluir",
          sheetId, aba, linha: String(linha), sequencial: String(sequencial),
          colunas: JSON.stringify(colunas),
          dados:   JSON.stringify(dados),
        }).toString()
      })
      const json = await res.json()
      if (!json.ok) throw new Error(json.erro || "Erro")
      onSuccess(json)
    } catch(e) { onError(e) }
  }

  // Carrega contagem de pendentes na inicialização para exibir badge
  window.aprovCarregarContagem = async function() {
    const sheetId = _aprovSheetId() || GS_SHEET_ID
    if (!sheetId || !WEBAPP_URL) return
    try {
      const url  = WEBAPP_URL + "?acao=contarPrevias&sheetId=" + encodeURIComponent(sheetId)
      const res  = await fetch(url, { method:"GET", mode:"cors" })
      const json = await res.json()
      if (!json.ok) return
      // Popula _dados fictícios só para o badge
      _dados.adicionar = new Array(json.adicionar || 0).fill({PREVIA_ID:"x"})
      _dados.editar    = new Array(json.editar    || 0).fill({PREVIA_ID:"x"})
      _dados.excluir   = new Array(json.excluir   || 0).fill({PREVIA_ID:"x"})
      _atualizarContadores()
      _atualizarBadgeNav()
    } catch(_) {}
  }

})() // fim IIFE Aprovação


/* ══════════════════════════════════════════════════════════════
   MÓDULO: REPARTIÇÕES
   ─ Leitura:  Sheets API pública — aba REPARTICOES (cols A=Código, B=Nome)
   ─ Escrita:  Apps Script Web App — ação "salvarReparticoes"
   ─ Ordem:    drag-and-drop nativo HTML5; persiste via rewrite completo da aba
══════════════════════════════════════════════════════════════ */
;(function() {
  'use strict'

  // ── Estado interno ────────────────────────────────────────
  let _lista = []              // [{ codigo, nome }]
  let _carregado = false       // evita reload redundante
  let _editIndex = null        // índice sendo editado (null = novo)
  let _excluirIndex = null     // índice aguardando confirmação de exclusão

  // ── Drag-and-drop state ───────────────────────────────────
  let _dragSrcIdx = null

  // ── Leitura da aba REPARTICOES via Sheets API ─────────────
  async function _lerReparticoes() {
    if (!CONFIG_SHEET_ID) throw new Error("ID da PCA_CONFIG não configurado.")
    if (!GS_API_KEY)      throw new Error("Chave de API não configurada.")
    const url = `https://sheets.googleapis.com/v4/spreadsheets/${CONFIG_SHEET_ID}/values/REPARTICOES!A1:B500?valueRenderOption=UNFORMATTED_VALUE&key=${GS_API_KEY}`
    const r = await fetch(url)
    if (!r.ok) {
      const e = await r.json().catch(() => ({}))
      throw new Error(e?.error?.message || `HTTP ${r.status}`)
    }
    const data = await r.json()
    const rows = data.values || []
    // Linha 1 = header (Código | Nome) — pula
    const dataRows = rows.length > 0 && String(rows[0][0]).toLowerCase().includes("ód") ? rows.slice(1) : rows
    return dataRows
      .filter(r => r && (r[0] || r[1]))
      .map(r => ({ codigo: String(r[0] ?? "").trim(), nome: String(r[1] ?? "").trim() }))
  }

  // ── Escrita completa da aba REPARTICOES via Apps Script ──────
  // Usa POST com mode:"cors" para obter resposta e detectar erros.
  // Apps Script V13 implementa ação "salvarreparticoes".
  async function _gravarReparticoes(lista) {
    if (!WEBAPP_URL)      throw new Error("URL do Web App não configurada.")
    if (!CONFIG_SHEET_ID) throw new Error("ID da PCA_CONFIG não configurado.")
    const linhas = [["Código","Nome"], ...lista.map(r => [r.codigo, r.nome])]
    const body = new URLSearchParams({
      acao     : "salvarReparticoes",
      configId : CONFIG_SHEET_ID,
      dados    : JSON.stringify(linhas),
    })
    let ok = false
    try {
      // Tenta POST cors (obtém resposta real)
      const res  = await fetch(WEBAPP_URL, {
        method  : "POST",
        mode    : "cors",
        headers : { "Content-Type": "application/x-www-form-urlencoded" },
        body    : body.toString(),
      })
      const json = await res.json()
      if (!json.ok) throw new Error(json.erro || "Erro no Apps Script")
      ok = true
    } catch(corsErr) {
      // Fallback: no-cors fire-and-forget (Apps Script redirect 302)
      console.warn("[REPARTICOES] fallback no-cors:", corsErr.message)
      await fetch(`${WEBAPP_URL}?${body.toString()}`, {
        method: "GET", mode: "no-cors", cache: "no-store",
      })
      // Aguarda Apps Script processar antes de reler
      await new Promise(res => setTimeout(res, 2200))
      ok = true
    }
    return ok
  }

  // ── Renderizar tabela ─────────────────────────────────────
  function _renderizar() {
    const tbody = document.getElementById("reptTbody")
    const empty = document.getElementById("reptEmpty")
    if (!tbody) return

    if (_lista.length === 0) {
      tbody.innerHTML = ""
      if (empty) { empty.style.display = ""; tbody.appendChild(empty) }
      return
    }
    if (empty) empty.style.display = "none"

    const _reptTbody = tbody
    tbody.innerHTML = _lista.map((r, i) => `
      <tr id="reptRow-${i}" draggable="true"
        style="border-bottom:1px solid var(--border);transition:background .1s;background:var(--surface);"
        onmouseover="this.style.background='var(--surface2)'" onmouseout="this.style.background='var(--surface)'"
        ondragstart="_reptDragStart(event,${i})"
        ondragover="_reptDragOver(event)"
        ondrop="_reptDrop(event,${i})"
        ondragend="_reptDragEnd(event)">
        <td style="padding:10px 8px;text-align:center;cursor:grab;color:var(--text-muted);">
          <i data-lucide="grip-vertical" style="width:14px;height:14px;vertical-align:middle;pointer-events:none;"></i>
        </td>
        <td style="padding:10px 12px;text-align:center;font-size:12px;color:var(--text-muted);font-weight:600;">${i + 1}</td>
        <td style="padding:10px 16px;">
          <span style="display:inline-flex;align-items:center;padding:3px 10px;border-radius:6px;background:rgba(124,58,237,.10);color:#7c3aed;font-size:12px;font-weight:700;letter-spacing:.04em;font-family:monospace;">
            ${_esc(r.codigo) || '—'}
          </span>
        </td>
        <td style="padding:10px 16px;color:var(--text);font-size:13px;">${_esc(r.nome) || '—'}</td>
        <td style="padding:10px 12px;text-align:center;">
          <div style="display:flex;align-items:center;justify-content:center;gap:4px;">
            <button title="Editar" onclick="reptAbrirModal(${i})"
              style="width:28px;height:28px;border:1.5px solid var(--border);border-radius:7px;background:none;cursor:pointer;color:var(--text-muted);display:flex;align-items:center;justify-content:center;transition:all .12s;"
              onmouseover="this.style.borderColor='#7c3aed';this.style.color='#7c3aed'" onmouseout="this.style.borderColor='var(--border)';this.style.color='var(--text-muted)'">
              <i data-lucide="pencil" style="width:12px;height:12px;pointer-events:none;"></i>
            </button>
            <button title="Excluir" onclick="reptPedirExclusao(${i})"
              style="width:28px;height:28px;border:1.5px solid var(--border);border-radius:7px;background:none;cursor:pointer;color:var(--text-muted);display:flex;align-items:center;justify-content:center;transition:all .12s;"
              onmouseover="this.style.borderColor='#dc2626';this.style.color='#dc2626'" onmouseout="this.style.borderColor='var(--border)';this.style.color='var(--text-muted)'">
              <i data-lucide="trash-2" style="width:12px;height:12px;pointer-events:none;"></i>
            </button>
          </div>
        </td>
      </tr>`).join("")
    // Re-renderiza ícones Lucide apenas nas novas linhas
    if (window.lucide) lucide.createIcons({ nodes: [_reptTbody] })
  }

  // ── Escape HTML ───────────────────────────────────────────
  function _esc(str) {
    return String(str || "").replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/"/g,"&quot;")
  }

  // ── Status ────────────────────────────────────────────────
  function _setStatus(msg, tipo) {
    const el = document.getElementById("reptStatus")
    if (!el) return
    if (!msg) { el.style.display = "none"; return }
    const cores = {
      ok   : { bg:"rgba(16,185,129,.08)", border:"rgba(16,185,129,.25)", color:"#059669" },
      erro : { bg:"rgba(220,38,38,.07)",  border:"rgba(220,38,38,.20)",  color:"#dc2626" },
      info : { bg:"rgba(67,97,238,.07)",  border:"rgba(67,97,238,.20)",  color:"#4361ee" },
    }
    const c = cores[tipo] || cores.info
    el.style.cssText = `display:block;font-size:13px;padding:10px 14px;border-radius:9px;border:1px solid ${c.border};background:${c.bg};color:${c.color};margin-bottom:18px;`
    el.textContent = msg
  }

  // ── Drag-and-drop ─────────────────────────────────────────
  window._reptDragStart = function(e, idx) {
    _dragSrcIdx = idx
    e.dataTransfer.effectAllowed = "move"
    const row = document.getElementById("reptRow-" + idx)
    if (row) row.style.opacity = ".4"
  }
  window._reptDragOver = function(e) {
    e.preventDefault()
    e.dataTransfer.dropEffect = "move"
    // Highlight visual na linha-alvo
    const row = e.currentTarget
    document.querySelectorAll("[id^='reptRow-']").forEach(r => r.classList.remove("rept-drag-over"))
    if (row) row.classList.add("rept-drag-over")
  }
  window._reptDrop = function(e, targetIdx) {
    e.preventDefault()
    document.querySelectorAll("[id^='reptRow-']").forEach(r => r.classList.remove("rept-drag-over"))
    if (_dragSrcIdx === null || _dragSrcIdx === targetIdx) return
    const moved = _lista.splice(_dragSrcIdx, 1)[0]
    _lista.splice(targetIdx, 0, moved)
    _dragSrcIdx = null
    _renderizar()
    _gravarComFeedback("Ordem atualizada e salva na planilha.")
  }
  window._reptDragEnd = function(e) {
    _dragSrcIdx = null
    document.querySelectorAll("[id^='reptRow-']").forEach(r => {
      r.style.opacity = "1"
      r.classList.remove("rept-drag-over")
    })
  }

  // ── Gravar com feedback visual ────────────────────────────
  async function _gravarComFeedback(msgOk) {
    _setStatus("Salvando na planilha...", "info")
    try {
      await _gravarReparticoes(_lista)
      _setStatus(msgOk || "Salvo com sucesso.", "ok")
      mostrarToast(msgOk || "Repartição salva.")
      // Atualiza o seletor do topo para refletir a lista alterada
      if (typeof window.cfgPopularReptSelector === "function") window.cfgPopularReptSelector()
      setTimeout(() => _setStatus("", ""), 4000)
    } catch(e) {
      _setStatus("Erro ao salvar: " + e.message, "erro")
      mostrarToast("Erro ao salvar: " + e.message, "erro")
    }
  }

  // ── API pública ───────────────────────────────────────────

  // Carrega do Sheets e renderiza
  // Expõe a lista para outros módulos (filtro global)
  window.reptGetLista = function() { return _lista.slice() }

  window.reptCarregar = async function() {
    const btn = document.getElementById("reptRecarregarBtn")
    if (btn) btn.disabled = true
    _setStatus("Carregando repartições...", "info")
    try {
      _lista = await _lerReparticoes()
      _carregado = true
      _renderizar()
      _setStatus(_lista.length > 0 ? `${_lista.length} repartição(ões) carregada(s).` : "", "ok")
      // Atualiza o seletor global do topo com a lista recém-carregada
      if (typeof window.cfgPopularReptSelector === "function") window.cfgPopularReptSelector()
      setTimeout(() => _setStatus("", ""), 3000)
    } catch(e) {
      _setStatus("Erro ao carregar: " + e.message, "erro")
      mostrarToast("Erro ao carregar repartições: " + e.message, "erro")
    } finally {
      if (btn) btn.disabled = false
    }
  }

  // Abre modal para novo (idx=null) ou edição (idx=número)
  window.reptAbrirModal = function(idx) {
    _editIndex = idx
    const modal = document.getElementById("reptModal")
    const titulo = document.getElementById("reptModalTitulo")
    const cod = document.getElementById("reptModalCodigo")
    const nom = document.getElementById("reptModalNome")
    const err = document.getElementById("reptModalErro")
    if (!modal) return
    if (idx !== null && _lista[idx]) {
      titulo.textContent = "Editar Repartição"
      cod.value = _lista[idx].codigo
      nom.value = _lista[idx].nome
    } else {
      titulo.textContent = "Nova Repartição"
      cod.value = ""
      nom.value = ""
    }
    if (err) err.style.display = "none"
    modal.style.display = "flex"
    setTimeout(() => cod.focus(), 80)
  }

  // Fecha modal de edição
  window.reptFecharModal = function() {
    const modal = document.getElementById("reptModal")
    if (modal) modal.style.display = "none"
  }

  // Salva (novo ou edição)
  window.reptSalvarModal = async function() {
    const cod  = (document.getElementById("reptModalCodigo")?.value || "").trim()
    const nome = (document.getElementById("reptModalNome")?.value   || "").trim()
    const err  = document.getElementById("reptModalErro")
    const btn  = document.getElementById("reptModalSalvarBtn")

    if (!nome) {
      if (err) { err.textContent = "O nome da repartição é obrigatório."; err.style.display = "block" }
      document.getElementById("reptModalNome")?.focus()
      return
    }
    if (err) err.style.display = "none"
    if (btn) { btn.disabled = true; btn.textContent = "Salvando..." }

    if (_editIndex !== null) {
      _lista[_editIndex] = { codigo: cod, nome }
    } else {
      _lista.push({ codigo: cod, nome })
    }

    window.reptFecharModal()
    _renderizar()
    await _gravarComFeedback(_editIndex !== null ? "Repartição atualizada." : "Repartição adicionada.")
    if (btn) { btn.disabled = false; btn.textContent = "Salvar" }
    _editIndex = null
  }

  // Solicita confirmação de exclusão
  window.reptPedirExclusao = function(idx) {
    _excluirIndex = idx
    const modal = document.getElementById("reptModalExcluir")
    const nomeEl = document.getElementById("reptExcluirNome")
    if (!modal) return
    if (nomeEl) nomeEl.textContent = _lista[idx]?.nome || "esta repartição"
    modal.style.display = "flex"
  }

  // Confirma e executa a exclusão
  window.reptConfirmarExclusao = async function() {
    if (_excluirIndex === null) return
    const btn = document.getElementById("reptExcluirConfirmarBtn")
    if (btn) { btn.disabled = true; btn.textContent = "Excluindo..." }
    const modal = document.getElementById("reptModalExcluir")
    if (modal) modal.style.display = "none"
    _lista.splice(_excluirIndex, 1)
    _excluirIndex = null
    _renderizar()
    await _gravarComFeedback("Repartição excluída.")
    if (btn) { btn.disabled = false; btn.textContent = "Excluir" }
  }

})() // fim MÓDULO REPARTIÇÕES

/* ══════════════════════════════════════════════════════════════
   MÓDULO USUÁRIOS  (IIFE isolado)
   ─ Schema planilha "Usuários" na PCA_CONFIG:
       A: matricula | B: nome | C: senha | D: email
       E: reparticao | F: pcas_json | G: menu_id
   ─ Leitura : Sheets API pública (GET + API Key)
   ─ Escrita : Apps Script — ação "salvarUsuarios"
══════════════════════════════════════════════════════════════ */
;(function() {
  'use strict'

  /* ── Estado interno ──────────────────────────────────────── */
  let _lista     = []     // [{ matricula, nome, senha, email, reparticao, pcas, menuId }]
  let _editIdx   = null   // null = novo, number = edição
  let _excluirIdx = null
  let _carregado = false

  /* ── Helpers de status ───────────────────────────────────── */
  function _setStatus(msg, tipo) {
    const el = document.getElementById('usrStatus')
    if (!el) return
    if (!msg) { el.style.display = 'none'; return }
    const cores = {
      ok:   { bg: 'rgba(16,185,129,.08)',  border: 'rgba(16,185,129,.3)',  cor: '#059669' },
      erro: { bg: 'rgba(220,38,38,.07)',   border: 'rgba(220,38,38,.25)',  cor: '#dc2626' },
      info: { bg: 'rgba(14,165,233,.07)',  border: 'rgba(14,165,233,.25)', cor: '#0ea5e9' },
    }
    const c = cores[tipo] || cores.info
    el.style.cssText = `display:block;font-size:13px;padding:10px 14px;border-radius:9px;background:${c.bg};border:1px solid ${c.border};color:${c.cor};margin-bottom:18px;`
    el.textContent = msg
  }

  function _setErroModal(msg) {
    const el  = document.getElementById('usrModalErro')
    const txt = document.getElementById('usrModalErroTexto')
    if (!el) return
    if (!msg) { el.style.display = 'none'; return }
    if (txt) txt.textContent = msg
    el.style.display = 'block'
    if (window.lucide) lucide.createIcons({ nodes: [el.querySelector('[data-lucide]')] })
  }

  /* ── Leitura da planilha ─────────────────────────────────── */
  async function _lerUsuarios() {
    if (!CONFIG_SHEET_ID) throw new Error('ID da PCA_CONFIG não configurado.')
    if (!GS_API_KEY)      throw new Error('Chave de API não configurada.')
    const url = `https://sheets.googleapis.com/v4/spreadsheets/${CONFIG_SHEET_ID}/values/Usu%C3%A1rios!A1:G500?valueRenderOption=UNFORMATTED_VALUE&key=${GS_API_KEY}`
    const res = await fetch(url)
    if (!res.ok) {
      const e = await res.json().catch(() => ({}))
      // Aba ainda não existe — retorna lista vazia silenciosamente
      if (res.status === 400 || res.status === 404) return []
      throw new Error(e?.error?.message || `HTTP ${res.status}`)
    }
    const data = await res.json()
    const rows = data.values || []
    // Pula cabeçalho (linha 1)
    const dataRows = rows.length > 0 && String(rows[0][0]).toLowerCase().includes('atrícula')
      ? rows.slice(1) : rows
    return dataRows
      .filter(r => r && r[0])
      .map(r => ({
        matricula  : String(r[0] ?? '').trim(),
        nome       : String(r[1] ?? '').trim(),
        senha      : String(r[2] ?? '').trim(),
        email      : String(r[3] ?? '').trim(),
        reparticao : String(r[4] ?? '').trim(),
        pcas       : _parsePcas(r[5]),
        menuId     : String(r[6] ?? '').trim(),
      }))
  }

  function _parsePcas(raw) {
    if (!raw) return []
    try { return JSON.parse(raw) } catch(_) { return String(raw).split(',').map(s => s.trim()).filter(Boolean) }
  }

  /* ── Escrita via Apps Script ─────────────────────────────── */
  async function _gravarUsuarios(lista) {
    if (!WEBAPP_URL)      throw new Error('URL do Web App não configurada.')
    if (!CONFIG_SHEET_ID) throw new Error('ID da PCA_CONFIG não configurado.')
    const linhas = [
      ['Matrícula', 'Nome', 'Senha', 'E-mail', 'Repartição', 'PCAs', 'Menu'],
      ...lista.map(u => [
        u.matricula,
        u.nome,
        u.senha,
        u.email,
        u.reparticao,
        JSON.stringify(u.pcas || []),
        u.menuId,
      ])
    ]
    const body = new URLSearchParams({
      acao     : 'salvarUsuarios',
      configId : CONFIG_SHEET_ID,
      dados    : JSON.stringify(linhas),
    })
    let ok = false
    try {
      const res  = await fetch(WEBAPP_URL, {
        method  : 'POST',
        mode    : 'cors',
        headers : { 'Content-Type': 'application/x-www-form-urlencoded' },
        body    : body.toString(),
      })
      const json = await res.json()
      if (!json.ok) throw new Error(json.erro || 'Erro no Apps Script')
      ok = true
    } catch(corsErr) {
      console.warn('[USUARIOS] fallback no-cors:', corsErr.message)
      await fetch(`${WEBAPP_URL}?${body.toString()}`, {
        method: 'GET', mode: 'no-cors', cache: 'no-store',
      })
      await new Promise(r => setTimeout(r, 2200))
      ok = true
    }
    return ok
  }

  /* ── Renderização da tabela ──────────────────────────────── */
  function _renderizar() {
    const tbody = document.getElementById('usrTbody')
    const empty = document.getElementById('usrEmpty')
    if (!tbody) return

    if (_lista.length === 0) {
      tbody.innerHTML = ''
      if (empty) { empty.style.display = ''; tbody.appendChild(empty) }
      return
    }
    if (empty) empty.style.display = 'none'

    const _usrTbody = tbody
    tbody.innerHTML = _lista.map((u, i) => {
      const pcasLabel = u.pcas && u.pcas.length
        ? u.pcas.map(id => {
            const p = typeof window.pcaGetLista === 'function' ? window.pcaGetLista().find(x => x.id === id) : null
            return p ? p.nome : id
          }).join(', ')
        : '<span style="color:var(--text-muted);font-style:italic;">Todos</span>'

      const menuLabel = (() => {
        if (!u.menuId) return '<span style="color:var(--text-muted);font-style:italic;">Padrão</span>'
        const lista = window._menListaAtual
        const m = Array.isArray(lista) ? lista.find(x => x.id === u.menuId) : null
        return m ? m.nome : u.menuId
      })()

      const reptLabel = u.reparticao
        ? (() => {
            const lista = typeof window.reptGetLista === 'function' ? window.reptGetLista() : []
            const r = lista.find(x => x.codigo === u.reparticao)
            return r ? `<span title="${r.nome}">${r.codigo}</span>` : u.reparticao
          })()
        : '<span style="color:var(--text-muted);font-style:italic;">Todas</span>'

      const avatar = (u.nome || u.matricula || '?')[0].toUpperCase()

      return `<tr style="border-bottom:1px solid var(--border);transition:background .1s;" onmouseover="this.style.background='var(--surface2)'" onmouseout="this.style.background=''">
        <td style="padding:12px 16px;">
          <div style="display:flex;align-items:center;gap:10px;">
            <div style="width:28px;height:28px;border-radius:8px;background:rgba(14,165,233,.14);display:flex;align-items:center;justify-content:center;font-size:12px;font-weight:800;color:#0ea5e9;flex-shrink:0;">${avatar}</div>
            <span style="font-weight:700;font-size:13px;color:var(--text);letter-spacing:.03em;">${_esc(u.matricula)}</span>
          </div>
        </td>
        <td style="padding:12px 16px;font-size:13px;color:var(--text);">${_esc(u.nome) || '<span style="color:var(--text-muted);font-style:italic;">—</span>'}</td>
        <td style="padding:12px 16px;font-size:12px;color:var(--text-muted);">${_esc(u.email) || '—'}</td>
        <td style="padding:12px 16px;font-size:12px;color:var(--text);">${reptLabel}</td>
        <td style="padding:12px 16px;font-size:12px;color:var(--text);max-width:160px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${pcasLabel}</td>
        <td style="padding:12px 16px;font-size:12px;color:var(--text);">${menuLabel}</td>
        <td style="padding:12px 8px;text-align:center;">
          <div style="display:flex;gap:4px;justify-content:center;">
            <button onclick="usrAbrirModal(${i})" title="Editar"
              style="width:30px;height:30px;border:1.5px solid var(--border);border-radius:8px;background:none;cursor:pointer;color:var(--text-muted);display:flex;align-items:center;justify-content:center;transition:all .15s;"
              onmouseover="this.style.borderColor='#0ea5e9';this.style.color='#0ea5e9'" onmouseout="this.style.borderColor='var(--border)';this.style.color='var(--text-muted)'">
              <i data-lucide="edit-3" style="width:13px;height:13px;"></i>
            </button>
            <button onclick="usrAbrirModalExcluir(${i})" title="Excluir"
              style="width:30px;height:30px;border:1.5px solid var(--border);border-radius:8px;background:none;cursor:pointer;color:var(--text-muted);display:flex;align-items:center;justify-content:center;transition:all .15s;"
              onmouseover="this.style.borderColor='#dc2626';this.style.color='#dc2626'" onmouseout="this.style.borderColor='var(--border)';this.style.color='var(--text-muted)'">
              <i data-lucide="trash-2" style="width:13px;height:13px;"></i>
            </button>
          </div>
        </td>
      </tr>`
    }).join('')

    if (window.lucide) lucide.createIcons({ nodes: [_usrTbody] })
  }

  function _esc(s) {
    return String(s || '').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;')
  }

  /* ── Popular dropdowns do modal ─────────────────────────── */
  function _popularModalDropdowns() {
    // Repartições
    const selRept = document.getElementById('usrReparticao')
    if (selRept) {
      const reptLista = typeof window.reptGetLista === 'function' ? window.reptGetLista() : []
      selRept.innerHTML = '<option value="">Todas as repartições</option>'
      reptLista.forEach(r => {
        const op = document.createElement('option')
        op.value       = r.codigo
        op.textContent = `${r.codigo} — ${r.nome}`
        selRept.appendChild(op)
      })
    }

    // PCAs — checkboxes
    const pcasDiv = document.getElementById('usrPcasLista')
    if (pcasDiv) {
      const pcaLista = typeof window.pcaGetLista === 'function' ? window.pcaGetLista() : []
      const ativos   = pcaLista.filter(p => p.ativoConfig !== false)
      if (ativos.length === 0) {
        pcasDiv.innerHTML = '<span style="font-size:12px;color:var(--text-muted);">Nenhum PCA configurado.</span>'
      } else {
        pcasDiv.innerHTML = ativos.map(p => `
          <label style="display:flex;align-items:center;gap:9px;cursor:pointer;padding:4px 2px;border-radius:6px;font-size:13px;color:var(--text);" title="${_esc(p.nome)}">
            <input type="checkbox" data-pca-id="${_esc(p.id)}" value="${_esc(p.id)}"
              style="width:15px;height:15px;accent-color:#0ea5e9;cursor:pointer;flex-shrink:0;">
            <span style="font-weight:600;">${_esc(p.nome)}</span>
          </label>`).join('')
      }
      // Atualiza contador ao mudar
      pcasDiv.querySelectorAll('input[type=checkbox]').forEach(cb => {
        cb.addEventListener('change', _atualizarContadorPcas)
      })
    }

    // Menus
    const selMenu = document.getElementById('usrMenu')
    if (selMenu) {
      const menuLista = Array.isArray(window._menListaAtual) ? window._menListaAtual : []
      selMenu.innerHTML = '<option value="">Menu padrão do sistema</option>'
      menuLista.forEach(m => {
        const op = document.createElement('option')
        op.value       = m.id
        op.textContent = m.nome + (m.ativo ? ' (ativo)' : '')
        selMenu.appendChild(op)
      })
    }
  }

  function _atualizarContadorPcas() {
    const cbs = document.querySelectorAll('#usrPcasLista input[type=checkbox]:checked')
    const el  = document.getElementById('usrPcasContador')
    if (el) el.textContent = cbs.length + (cbs.length === 1 ? ' selecionado' : ' selecionados')
  }

  /* ── Abrir / fechar modal ────────────────────────────────── */
  window.usrAbrirModal = function(idx) {
    _editIdx = idx
    _setErroModal('')

    _popularModalDropdowns()
    _atualizarContadorPcas()

    const titulo = document.getElementById('usrModalTitulo')
    const hint   = document.getElementById('usrSenhaHint')
    const btn    = document.getElementById('usrModalSalvarBtn')

    const isEdicao = idx !== null && _lista[idx]

    if (isEdicao) {
      const u = _lista[idx]
      if (titulo) titulo.textContent = 'Editar Usuário'
      if (btn)    btn.textContent    = 'Salvar Alterações'
      if (hint)   hint.style.display = 'block'
      if (window.lucide) lucide.createIcons({ nodes: hint ? [hint.querySelector('[data-lucide]')] : [] })

      _setField('usrMatricula', u.matricula)
      _setField('usrNome',      u.nome)
      _setField('usrEmail',     u.email)
      _setField('usrSenha',     '')
      _setField('usrSenhaConf', '')
      _setField('usrReparticao', u.reparticao)
      _setField('usrMenu',      u.menuId)

      // Marca checkboxes de PCAs
      const cbs = document.querySelectorAll('#usrPcasLista input[type=checkbox]')
      cbs.forEach(cb => { cb.checked = (u.pcas || []).includes(cb.value) })
      _atualizarContadorPcas()

      // Matricula read-only na edição (é a chave primária)
      const mInput = document.getElementById('usrMatricula')
      if (mInput) {
        mInput.readOnly = true
        mInput.style.opacity = '.6'
        mInput.style.cursor  = 'not-allowed'
      }
    } else {
      if (titulo) titulo.textContent = 'Novo Usuário'
      if (btn)    btn.textContent    = 'Salvar Usuário'
      if (hint)   hint.style.display = 'none'

      ;['usrMatricula','usrNome','usrEmail','usrSenha','usrSenhaConf'].forEach(id => _setField(id, ''))
      _setField('usrReparticao', '')
      _setField('usrMenu', '')

      const mInput = document.getElementById('usrMatricula')
      if (mInput) {
        mInput.readOnly = false
        mInput.style.opacity = '1'
        mInput.style.cursor  = ''
      }
    }

    const modal = document.getElementById('usrModal')
    if (modal) {
      modal.style.display = 'flex'
      setTimeout(() => {
        if (window.lucide) lucide.createIcons({ nodes: [modal] })
        if (!isEdicao) document.getElementById('usrMatricula')?.focus()
      }, 30)
    }
  }

  window.usrFecharModal = function() {
    const modal = document.getElementById('usrModal')
    if (modal) modal.style.display = 'none'
  }

  window.usrAbrirModalExcluir = function(idx) {
    _excluirIdx = idx
    const u   = _lista[idx]
    const nom = document.getElementById('usrExcluirNome')
    if (nom) nom.textContent = u ? (u.nome || u.matricula) : ''
    const modal = document.getElementById('usrModalExcluir')
    if (modal) modal.style.display = 'flex'
  }

  window.usrFecharModalExcluir = function() {
    const modal = document.getElementById('usrModalExcluir')
    if (modal) modal.style.display = 'none'
  }

  /* ── Salvar modal ────────────────────────────────────────── */
  window.usrSalvarModal = async function() {
    _setErroModal('')

    const matricula = _getField('usrMatricula').trim()
    const nome      = _getField('usrNome').trim()
    const email     = _getField('usrEmail').trim()
    const senha     = _getField('usrSenha').trim()
    const senhaConf = _getField('usrSenhaConf').trim()
    const reparticao = _getField('usrReparticao').trim()
    const menuId    = _getField('usrMenu').trim()

    // Validações
    if (!matricula) {
      _setErroModal('A matrícula é obrigatória.')
      document.getElementById('usrMatricula')?.focus()
      return
    }

    // Matrícula duplicada em novo cadastro
    const isEdicao = _editIdx !== null && _lista[_editIdx]
    if (!isEdicao && _lista.some(u => u.matricula === matricula)) {
      _setErroModal('Já existe um usuário com esta matrícula.')
      return
    }

    if (senha && senha !== senhaConf) {
      _setErroModal('As senhas não coincidem.')
      document.getElementById('usrSenhaConf')?.focus()
      return
    }

    // PCAs selecionados
    const pcasSelecionados = Array.from(
      document.querySelectorAll('#usrPcasLista input[type=checkbox]:checked')
    ).map(cb => cb.value)

    // Resolve senha: mantém a existente se campo vazio em edição
    let senhaFinal = senha
    if (!senha && isEdicao) {
      senhaFinal = _lista[_editIdx].senha
    }

    const usuario = { matricula, nome, email, senha: senhaFinal, reparticao, pcas: pcasSelecionados, menuId }

    const btn = document.getElementById('usrModalSalvarBtn')
    if (btn) { btn.disabled = true; btn.textContent = 'Salvando...' }

    try {
      if (isEdicao) {
        _lista[_editIdx] = usuario
      } else {
        _lista.push(usuario)
      }

      await _gravarUsuarios(_lista)
      _renderizar()
      usrFecharModal()
      _setStatus(isEdicao ? 'Usuário atualizado com sucesso.' : 'Usuário cadastrado com sucesso.', 'ok')
      mostrarToast(isEdicao ? 'Usuário atualizado.' : 'Usuário cadastrado.', 'ok')
      setTimeout(() => _setStatus('', ''), 4000)
    } catch(e) {
      _setErroModal('Erro ao salvar: ' + e.message)
      mostrarToast('Erro ao salvar usuário: ' + e.message, 'erro')
      // Reverte em memória
      if (isEdicao) { /* mantém o que havia */ }
      else { _lista.pop() }
    } finally {
      if (btn) { btn.disabled = false; btn.textContent = isEdicao ? 'Salvar Alterações' : 'Salvar Usuário' }
    }
  }

  /* ── Confirmar exclusão ─────────────────────────────────── */
  window.usrConfirmarExclusao = async function() {
    if (_excluirIdx === null) return
    const btn = document.getElementById('usrExcluirConfirmarBtn')
    if (btn) { btn.disabled = true; btn.textContent = 'Excluindo...' }

    const backup = _lista.splice(_excluirIdx, 1)[0]
    try {
      await _gravarUsuarios(_lista)
      _renderizar()
      usrFecharModalExcluir()
      _setStatus('Usuário removido com sucesso.', 'ok')
      mostrarToast('Usuário removido.', 'warn')
      setTimeout(() => _setStatus('', ''), 4000)
    } catch(e) {
      _lista.splice(_excluirIdx, 0, backup)   // reverte
      _renderizar()
      mostrarToast('Erro ao remover: ' + e.message, 'erro')
    } finally {
      if (btn) { btn.disabled = false; btn.textContent = 'Excluir' }
    }
  }

  /* ── Toggle visibilidade senha ──────────────────────────── */
  window.usrToggleSenha = function(inputId, iconId) {
    const inp  = document.getElementById(inputId)
    const icon = document.getElementById(iconId)
    if (!inp) return
    const show = inp.type === 'password'
    inp.type = show ? 'text' : 'password'
    if (icon) {
      icon.setAttribute('data-lucide', show ? 'eye-off' : 'eye')
      if (window.lucide) lucide.createIcons({ nodes: [icon] })
    }
  }

  /* ── Carregar da planilha ────────────────────────────────── */
  window.usrCarregar = async function() {
    const btn = document.getElementById('usrRecarregarBtn')
    if (btn) btn.disabled = true
    _setStatus('Carregando usuários...', 'info')
    try {
      _lista     = await _lerUsuarios()
      _carregado = true
      _renderizar()
      _setStatus(_lista.length > 0 ? `${_lista.length} usuário(s) carregado(s).` : '', 'ok')
      setTimeout(() => _setStatus('', ''), 3500)
    } catch(e) {
      _setStatus('Erro ao carregar: ' + e.message, 'erro')
      mostrarToast('Erro ao carregar usuários: ' + e.message, 'erro')
    } finally {
      if (btn) btn.disabled = false
    }
  }

  /* ── Helpers de formulário ───────────────────────────────── */
  function _setField(id, val) {
    const el = document.getElementById(id)
    if (el) el.value = val ?? ''
  }
  function _getField(id) {
    return document.getElementById(id)?.value ?? ''
  }

  /* ── Hook em cfgMostrarSecao ─────────────────────────────── */
  const _cfgMostrarSecaoOrigUsr = cfgMostrarSecao
  cfgMostrarSecao = function(id) {
    _cfgMostrarSecaoOrigUsr(id)
    if (id === 'usuarios' && !_carregado) {
      window.usrCarregar()
    }
  }

})() // fim MÓDULO USUÁRIOS

;(function() {
  'use strict'

  const SESSION_KEY = 'pca-session'

  /* ── Estado ─────────────────────────────────────────────── */
  let _sessao        = null    // null | { matricula, nome, email, menuId, ts }
  let _usuariosCache = null    // cache da planilha durante a sessão
  let _pendente      = false   // banner visível aguardando login

  /* ── Persistência de sessão (sessionStorage) ───────────── */
  function _salvarSessao(u) {
    _sessao = {
      matricula  : u.matricula,
      nome       : u.nome,
      email      : u.email,
      reparticao : u.reparticao || '',
      pcas       : Array.isArray(u.pcas) ? u.pcas : [],
      menuId     : u.menuId     || '',
      ts         : Date.now(),
    }
    try { sessionStorage.setItem(SESSION_KEY, JSON.stringify(_sessao)) } catch(_) {}
  }

  function _lerSessao() {
    try {
      const raw = sessionStorage.getItem(SESSION_KEY)
      if (!raw) return null
      const obj = JSON.parse(raw)
      if (!obj?.matricula) { sessionStorage.removeItem(SESSION_KEY); return null }
      return obj
    } catch(_) { return null }
  }

  /* ── UI helpers ──────────────────────────────────────────── */
  function _setErro(msg) {
    const el  = document.getElementById('loginErro')
    const txt = document.getElementById('loginErroTexto')
    if (!el) return
    if (!msg) { el.classList.remove('ativo'); return }
    if (txt) txt.textContent = msg
    el.classList.add('ativo')
    if (window.lucide) {
      const ic = el.querySelector('[data-lucide]')
      if (ic) lucide.createIcons({ nodes: [ic] })
    }
  }

  function _setBusy(busy) {
    const btn = document.getElementById('loginBtn')
    if (!btn) return
    btn.disabled = busy
    busy ? btn.classList.add('carregando') : btn.classList.remove('carregando')
  }

  /* ── Busca usuários na planilha (lazy, cacheado) ────────── */
  async function _buscarUsuarios() {
    if (_usuariosCache) return _usuariosCache
    const cfgId  = (typeof CONFIG_SHEET_ID !== 'undefined' ? CONFIG_SHEET_ID : '') || ''
    const apiKey = (typeof GS_API_KEY      !== 'undefined' ? GS_API_KEY      : '') || ''
    if (!cfgId || !apiKey) return []
    try {
      const url = `https://sheets.googleapis.com/v4/spreadsheets/${cfgId}/values/Usu%C3%A1rios!A1:G500?valueRenderOption=UNFORMATTED_VALUE&key=${apiKey}`
      const res = await fetch(url)
      if (!res.ok) return []
      const data = await res.json()
      const rows = data.values || []
      const dataRows = rows.length > 0 && String(rows[0][0]).toLowerCase().includes('atrícula')
        ? rows.slice(1) : rows
      _usuariosCache = dataRows
        .filter(r => r && r[0])
        .map(r => ({
          matricula  : String(r[0] ?? '').trim(),
          nome       : String(r[1] ?? '').trim(),
          senha      : String(r[2] ?? '').trim(),
          email      : String(r[3] ?? '').trim(),
          reparticao : String(r[4] ?? '').trim(),
          pcas       : _parsePcasLogin(r[5]),
          menuId     : String(r[6] ?? '').trim(),
        }))
      return _usuariosCache
    } catch(_) { return [] }
  }

  // Parser de PCAs (JSON array ou CSV) — local ao módulo login
  function _parsePcasLogin(raw) {
    if (!raw) return []
    try { return JSON.parse(raw) } catch(_) {
      return String(raw).split(',').map(s => s.trim()).filter(Boolean)
    }
  }

  /* ── Abrir / fechar banner ───────────────────────────────── */
  window.loginAbrirBanner = function() {
    _pendente = true
    _setErro('')
    // Limpa campos ao reabrir
    const m = document.getElementById('loginMatricula')
    const s = document.getElementById('loginSenha')
    if (m) { m.value = ''; }
    if (s) { s.value = ''; s.type = 'password'; }
    // Reseta ícone do olho
    const icon = document.getElementById('loginSenhaIcon')
    if (icon) {
      icon.setAttribute('data-lucide', 'eye')
      if (window.lucide) lucide.createIcons({ nodes: [icon] })
    }
    const banner = document.getElementById('pca-login-banner')
    if (banner) {
      banner.classList.add('ativo')
      setTimeout(() => {
        if (window.lucide) lucide.createIcons({ nodes: [banner] })
        document.getElementById('loginMatricula')?.focus()
      }, 60)
    }
  }

  window.loginFecharBanner = function() {
    _pendente = false
    const banner = document.getElementById('pca-login-banner')
    if (!banner) return
    // Fade-out suave
    banner.style.transition = 'opacity .18s'
    banner.style.opacity    = '0'
    setTimeout(() => {
      banner.classList.remove('ativo')
      banner.style.opacity    = ''
      banner.style.transition = ''
    }, 200)
  }

  /* ── Ação: Entrar ────────────────────────────────────────── */
  window.loginEntrar = async function() {
    _setErro('')
    const matricula = (document.getElementById('loginMatricula')?.value || '').trim()
    const senha     = (document.getElementById('loginSenha')?.value     || '').trim()

    if (!matricula) {
      _setErro('Informe sua matrícula.')
      document.getElementById('loginMatricula')?.focus()
      return
    }
    if (!senha) {
      _setErro('Informe sua senha.')
      document.getElementById('loginSenha')?.focus()
      return
    }

    _setBusy(true)
    try {
      const usuarios = await _buscarUsuarios()

      if (usuarios.length === 0) {
        // Planilha vazia ou CONFIG não configurada: acesso de administrador inicial
        _salvarSessao({ matricula, nome: matricula, email: '', menuId: '' })
        _concluirLogin()
        return
      }

      const usuario = usuarios.find(u =>
        u.matricula.toLowerCase() === matricula.toLowerCase() && u.senha === senha
      )

      if (!usuario) {
        _setErro('Matrícula ou senha incorretos.')
        document.getElementById('loginSenha')?.select()
        return
      }

      _salvarSessao(usuario)
      _concluirLogin()

    } catch(e) {
      _setErro('Erro ao verificar credenciais. Tente novamente.')
      console.error('[LOGIN]', e)
    } finally {
      _setBusy(false)
    }
  }

  function _concluirLogin() {
    _atualizarHeader()
    loginFecharBanner()
    // Abre Configurações após login bem-sucedido
    setTimeout(() => {
      if (typeof _abrirConfiguracoesAutenticado === 'function') {
        _abrirConfiguracoesAutenticado()
      }
    }, 240) // aguarda o fade-out do banner
    document.dispatchEvent(new CustomEvent('pca:login', { detail: { ..._sessao } }))
  }

  /* ── Toggle visibilidade da senha ───────────────────────── */
  window.loginToggleSenha = function() {
    const inp  = document.getElementById('loginSenha')
    const icon = document.getElementById('loginSenhaIcon')
    if (!inp) return
    const show = inp.type === 'password'
    inp.type = show ? 'text' : 'password'
    if (icon) {
      icon.setAttribute('data-lucide', show ? 'eye-off' : 'eye')
      if (window.lucide) lucide.createIcons({ nodes: [icon] })
    }
  }

  /* ── Logout ─────────────────────────────────────────────── */
  window.loginSair = function() {
    // Fecha Configurações se estiver aberta
    if (typeof fecharConfiguracoes === 'function') fecharConfiguracoes()
    _usuariosCache = null
    _sessao        = null
    try { sessionStorage.removeItem(SESSION_KEY) } catch(_) {}
    _atualizarHeader()
    mostrarToast('Sessão encerrada.', 'info')
  }

  /* ── Getter da sessão (uso externo) ─────────────────────── */
  window.loginGetSessao = function() {
    return _sessao ? { ..._sessao } : null
  }

  /* ── Atualiza chip do header principal + chip do topo de Configurações ── */
  function _atualizarHeader() {
    const chip      = document.getElementById('loginUserChip')
    const avatar    = document.getElementById('loginUserAvatar')
    const nomeEl    = document.getElementById('loginUserNome')
    const logoutBtn = document.getElementById('loginLogoutBtn')

    // Chip do topo de Configurações
    const cfgChip       = document.getElementById('cfgUsuarioChip')
    const cfgAvatar     = document.getElementById('cfgUsuarioAvatar')
    const cfgNome       = document.getElementById('cfgUsuarioNome')
    const cfgMatricula  = document.getElementById('cfgUsuarioMatricula')

    if (!_sessao) {
      if (chip)      chip.classList.remove('visivel')
      if (logoutBtn) logoutBtn.classList.remove('visivel')
      if (cfgChip)   cfgChip.classList.remove('visivel')
      return
    }
    const displayNome = _sessao.nome || _sessao.matricula
    const iniciais    = displayNome.split(' ').slice(0, 2).map(w => w[0]).join('').toUpperCase() || '?'

    // Header principal
    if (avatar) avatar.textContent = iniciais
    if (nomeEl) nomeEl.textContent = displayNome.split(' ')[0]
    if (chip)      chip.classList.add('visivel')
    if (logoutBtn) logoutBtn.classList.add('visivel')

    // Chip de Configurações
    if (cfgAvatar)    cfgAvatar.textContent    = iniciais
    if (cfgNome)      cfgNome.textContent      = displayNome
    if (cfgMatricula) cfgMatricula.textContent = _sessao.matricula
    if (cfgChip)      cfgChip.classList.add('visivel')
  }

  /* ── Fechar banner ao pressionar Escape ──────────────────── */
  document.addEventListener('keydown', function(e) {
    if (e.key === 'Escape' && _pendente) {
      loginFecharBanner()
    }
  })

  /* ── Restaura sessão ao carregar ─────────────────────────── */
  // (não bloqueia o app — apenas restaura estado se já logado)
  window._loginVerificarSessao = function() {
    const salva = _lerSessao()
    if (salva) { _sessao = salva; _atualizarHeader(); return true }
    return false
  }

  // Restaura silenciosamente na inicialização
  ;(function _init() {
    const salva = _lerSessao()
    if (salva) { _sessao = salva; _atualizarHeader() }
  })()


/* ══════════════════════════════════════════════════════════════
   MÓDULO CHAT SUPORTE
   Chat de suporte humano direto no painel flutuante.
   Fluxo:
     1. Usuário envia mensagem → Apps Script → aba CHAT_SUPORTE
        na PCA_CONFIG (colunas: SESSION_ID | DATA_HORA | REMETENTE
        | MENSAGEM | LIDA).
     2. Equipe responde adicionando linhas com REMETENTE="SUPORTE"
        diretamente na planilha.
     3. Polling a cada 12 s enquanto a aba Suporte está aberta.
══════════════════════════════════════════════════════════════ */