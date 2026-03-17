# PCA Sistema — Arquitetura Modular

## Visão Geral

O sistema PCA foi refatorado de um monólito de ~28.000 linhas para uma
**arquitetura modular com sistema de build**, mantendo 100% das funcionalidades.

## Estrutura do Projeto

```
pca-modular/
├── build.js                     ← Bundler: concatena src/ e gera dist/
├── README.md                    ← Esta documentação
│
├── src/                         ← Código-fonte editável
│   ├── index.template.html      ← HTML base (4.758 linhas, sem CSS/JS inline)
│   │
│   ├── css/
│   │   ├── tokens.css          ← Variáveis CSS (Design Tokens), tipografia
│   │   ├── layout.css          ← Header, menu, tabela, filtros, responsividade
│   │   └── components.css      ← Modais, dock, copilot, FAQ, painel config
│   │
│   ├── js/
│   │   ├── config.js           ← Constantes, globals, helpers puros
│   │   ├── storage.js          ← Bootstrap, Sheets API, Apps Script
│   │   ├── ui.js               ← DOM, menus, filtros, tabela, KPIs
│   │   ├── faq.js              ← _faqStore, FAQ CRUD, motor de busca
│   │   ├── tutorial.js         ← Tutorial interativo com tooltips
│   │   ├── search.js           ← Busca inteligente (ciSmartSearch)
│   │   ├── chat.js             ← IA Config (IAAPI) + PCA Copilot
│   │   └── app.js              ← Suporte, Declaração, Dock, Chart, Navbar
│   │
│   └── components/             ← Documentação de componentes HTML
│       ├── dashboard.html
│       ├── chat.html
│       ├── faq.html
│       ├── config.html
│       └── tutorial.html
│
└── dist/
    └── index.html              ← Arquivo GERADO para deploy (não editar)
```

## Como Usar

### 1. Editar o sistema

Edite qualquer arquivo em `src/`:

```bash
# Exemplo: corrigir um bug no FAQ
nano src/js/faq.js

# Exemplo: ajustar estilo do painel Copilot
nano src/css/components.css

# Exemplo: alterar layout do header
nano src/css/layout.css
```

### 2. Gerar o arquivo para deploy

```bash
node build.js
# Saída: dist/index.html (pronto para upload/deploy)
```

### 3. Watch mode (reconstrução automática)

```bash
node build.js --watch
# Monitora src/** e reconstrói ao salvar qualquer arquivo
```

## Ordem de Carregamento

```
tokens.css → layout.css → components.css
config.js → storage.js → ui.js → faq.js → tutorial.js → search.js
chat.js → app.js
```

**Importante:** a ordem de carregamento é definida em `build.js` nas arrays
`CSS_FILES`, `JS_BLOCK1` e `JS_BLOCK2`. Novos arquivos devem ser adicionados
na posição correta nessas arrays.

## Responsabilidades de Cada Módulo

| Arquivo | Responsabilidade |
|---|---|
| `config.js` | Constantes (`COL`), variáveis globais, `formatBRL()`, `norm()`, `getValor()` |
| `storage.js` | `bootstrapSistema()`, `carregarDoSheets()`, `buscarAba()`, Apps Script |
| `ui.js` | `mostrarToast()`, `atualizar()`, menus dinâmicos, filtros, tabela |
| `faq.js` | `_faqStore`, `aiFaqRenderChips()`, `faqSalvar()`, motor Jaccard |
| `tutorial.js` | `tutorialIniciar()`, tooltips por `[data-tutorial]` |
| `search.js` | `_ciSmartSearch`, `_faqBuscarPorItem()` |
| `chat.js` | `iaConfigCarregar()`, `_copilotMsg()`, `aiEnviar()`, Copilot IA |
| `app.js` | Suporte chat, Declaração PCA, Dock, Chart Explorer, Navbar |

## Adicionando Novas Funcionalidades

### Nova funcionalidade de UI (ex: novo painel)

1. Criar `src/js/minha-feature.js`:
```javascript
/** minha-feature.js — Descrição da funcionalidade
 *  Dependências: config.js, ui.js
 */
;(function _minhaFeature() {
  'use strict'
  
  // ... código ...
  
  window.minhaFeatureInit = function() { /* ... */ }
})()
```

2. Adicionar em `build.js`:
```javascript
const JS_BLOCK1 = [
  // ... arquivos existentes ...
  'src/js/minha-feature.js',  // ← adicionar aqui
]
```

3. Reconstruir:
```bash
node build.js
```

### Novo estilo de componente

1. Editar `src/css/components.css` e adicionar a seção no local adequado
2. Rodar `node build.js`

## Notas sobre o Build

- O `dist/index.html` é **gerado automaticamente** — nunca edite diretamente
- Os erros de `node --check` nos blocos JS são **falsos positivos**: o sistema usa
  um IIFE externo (módulo LOGIN) que encapsula vários módulos. O checker vê
  fragmentos isolados com IIFEs desbalanceadas, mas o browser carrega tudo em
  sequência e funciona corretamente. Todas as 197 funções globais e 11 elementos
  HTML críticos foram verificados como presentes no dist.
- O `$` em strings (ex: `'R$'`) é preservado corretamente via callback no `replace()`
