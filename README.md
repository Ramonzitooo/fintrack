# FinTrack Blueprint — Plataforma de Controle Financeiro & Gestão Patrimonial

> **Ecossistema completo de inteligência financeira pessoal, orçamento 50/30/20, gestão de caixinhas com juros compostos, contracheque CLT, cartões de crédito e planejamento de aposentadoria FIRE.**
>
> **100% Client-Side, Zero-Knowledge e Offline-First — inicia com saldo limpo (`R$ 0,00`) e nenhum dado sai do seu dispositivo.**

[![Live Demo](https://img.shields.io/badge/Live_Demo-GitHub_Pages-006D44?style=for-the-badge&logo=githubpages&logoColor=white)](https://ramonzitooo.github.io/fintrack/)
[![Release](https://img.shields.io/badge/Download-Standalone_HTML-3D6373?style=for-the-badge&logo=github&logoColor=white)](https://github.com/Ramonzitooo/fintrack/releases/latest)
![React 19](https://img.shields.io/badge/React_19-TypeScript_%2B_Vite_8-61DAFB?style=for-the-badge&logo=react&logoColor=black)
![Tailwind v4](https://img.shields.io/badge/Tailwind_CSS-v4_M3_Tokens-06B6D4?style=for-the-badge&logo=tailwindcss&logoColor=white)
![Zero Knowledge](https://img.shields.io/badge/Privacy-Zero_Knowledge-15803D?style=for-the-badge)

---

## 🌐 Acesso Online & Downloads Diretos

| Recurso | Descrição | Link Direto |
| :--- | :--- | :--- |
| **Aplicação Web (GitHub Pages)** | Acesse direto no navegador sem instalar nada | [Abrir FinTrack Online](https://ramonzitooo.github.io/fintrack/) |
| **Download Direto — App Standalone (`app.html`)** | Bundle React 19 completo em **1 único arquivo HTML** autocontido com Cofre AES-256-GCM e zero fontes externas (abra offline no navegador) | [Download fintrack-standalone.html](https://github.com/Ramonzitooo/fintrack/releases/latest/download/fintrack-standalone.html) |
| **Download Direto — Versão Clássica Zero-Knowledge (`public/app.html`)** | Monólito v3.4 com cofre criptográfico AES-GCM 256-bit (PBKDF2 600k iterações) | [Download fintrack-legacy-vault.html](https://github.com/Ramonzitooo/fintrack/releases/latest/download/fintrack-legacy-vault.html) |
| **Todas as Versões & Pacotes** | Pacote ZIP completo para uso local e histórico de releases | [Ver Releases no GitHub](https://github.com/Ramonzitooo/fintrack/releases) |

---

## 🧩 Ferramentas e Módulos do FinTrack

O **FinTrack** organiza sua vida financeira em **6 abas operacionais** (mais a **7ª aba opcional de Impostos & Reforma Tributária — RTC**), uma central de **Diagnóstico Técnico**, **Command Palette (`Ctrl + K`)**, **Guia de Atalhos (`?`)** e **Modo Privacidade (`P`)**:

### 1. 📊 Visão Geral (Cockpit Executivo, Assistente de Bolso & Orçamento 50/30/20)
- **KPIs em Tempo Real**: Saldo Livre Real (bancos menos contas pendentes), Patrimônio Líquido Consolidado, Cobertura de Reserva (em meses) e **Teto Antifrágil da Diária Segura** até o próximo pagamento.
- **Assistente de Bolso**: **Bolso Rápido (1-Toque)** por linguagem natural ou chips de rotina + **FAB Mobile** (`56x56px`), avaliador determinístico **"Posso Comprar Isso Hoje?"** (impacto em Saldo Livre, Diária Segura, Horas de Vida e fôlego do melhor cartão) e resumo das **Últimas Movimentações do Extrato**.
- **Orçamento 50/30/20 Real**: Classificação automática entre *Essenciais (50%)*, *Estilo de Vida (30%)* e *Investimentos/Futuro (20%)*.
- **Distribuição Empilhada & Bússola FIRE**: Acompanhamento visual de liquidez livre vs. reservas custodiadas vs. contas pendentes.
- **Projeção de Fim de Mês & Próximos Pagamentos**: Estimativa determinística do saldo no último dia do mês (ritmo atual + contas pendentes + orçamento disponível) e radar de vencimentos com próximos pagamentos, status e ação rápida.

### 2. 🏦 Bancos & Custódia de Liquidez
- **Gestão Multi-Contas (CRUD Inline)**: Contas digitais, correntes, investimentos e dinheiro físico, com edição inline de instituição, modalidade, saldo e remuneração em **% do CDI** (conversão composta exata $(1+i)^{1/12}-1$ com desconto regressivo de IR).
- **Extrato de Movimentações Recentes**: Histórico auditável local (até 500 registros) de pagamentos, estornos, salários, receitas extras, Pix e aportes/resgates em caixinhas, com filtros por direção, busca por descrição, filtro por conta e paginação.
- **Importar Extrato ou Fatura (OFX / CSV)**: leitura 100% offline de extratos de conta e de faturas de cartão (até 2 MB e 500 lançamentos por arquivo), com categoria sugerida, revisão de possíveis duplicatas e de categoria antes de confirmar, ajuste de saldo opcional e desfazer. Sem o ajuste de saldo o lançamento entra sem conta vinculada, então excluir, desfazer ou editar não mexe no saldo.
- **Relatório do Mês para Impressão**: versão limpa em A4, com os valores ocultos quando o Modo Privacidade está ativo.
- **Transferências Internas (Pix)** e edição instantânea de saldos com suporte a desfazer (`Undo`).

### 3. 🎯 Caixinhas, Metas & Planejamento FIRE
- **Potes Segregados (CRUD Inline)**: Reserva de Emergência, metas de viagem/objetivos e **Independência Financeira (FIRE)** com edição inline de meta/aporte e cálculo logarítmico de prazo acelerado por juros compostos.
- **Aportes & Resgates Simétricos**: Transferências diretas entre conta bancária e caixinha com atualização imediata de liquidez.

### 4. 💼 Contracheque CLT & Calculadora Anti-Impulso
- **Folha de Pagamento Editável & Trava de Salário**: Proventos, descontos, histórico mensal de holerites, distribuição direta do salário líquido para conta + caixinhas e **trava/alerta visual de salário já creditado na competência** contra duplicidade acidental.
- **Cálculo Oficial Automático 2026 (1 Clique)**: Tabelas progressivas oficiais de **INSS e IRRF 2026 (Lei 15.270/2025)** com suporte a dependentes (`calculateOfficialPayrollTaxes`).
- **Simulador CLT 2026: 13º e Férias**: estima o 13º proporcional aos meses trabalhados (1ª e 2ª parcela) e as férias com 1/3 constitucional, com a opção de vender 10 dias (abono pecuniário sem tributação), e lança o resultado como receita prevista da competência, com desfazer.
- **Calculadora Anti-Impulso ("Horas de Vida")**: Converte o preço de qualquer compra em horas/dias reais de trabalho líquido antes de decidir gastar.

### 5. 💳 Cartões de Crédito & Simulador À Vista vs. Parcelado
- **Melhor Cartão Hoje & CRUD Inline**: Cadastro e edição inline de cartões (corte, vencimento, limite), calculando dinamicamente os dias reais de fôlego entre fechamento e vencimento.
- **Fatura que monta sozinha**: a compra no cartão é lançada pela data da compra e entra como pendente na competência em que a fatura vence; a aba mostra a fatura em abertura (compras, total e prazo de fechamento), a fatura fechada a pagar e a conferência com o valor informado no app do banco. **Pagar Fatura** debita a conta escolhida uma única vez e permite desfazer.
- **Simulador Matemático À Vista vs. Parcelado + CDI**: Compara o desconto à vista contra manter o valor investido a % do CDI enquanto quita as parcelas.

### 6. 🧾 Despesas, Limites por Categoria & Quitador de Dívidas
- **Molde de Contas Recorrentes, Parcelas Multi-Mês, Busca/Filtros & CRUD Inline**: Clona despesas fixas automaticamente por competência, suporta **parcelamento multi-mês (1x a 48x)** distribuído automaticamente nas competências futuras, **busca textual, filtros de status/categoria, badges de vencimento (Vencida / Vence em breve / Paga)**, edição inline de lançamentos e quitação/estorno contábil simétrico.
- **Receitas Avulsas**: Controle mensal de entradas extras (freelances, bônus, reembolsos) com marcação de recebimento e reconciliação no fluxo de caixa: receber, cancelar o recebimento ou excluir ajusta o saldo da conta de destino em centavos exatos.
- **Ações em Lote**: selecione vários lançamentos para quitar em uma conta, recategorizar ou remover, com um único desfazer que restaura tudo de uma vez.
- **Fluxo Futuro: Parcelas, Recorrentes & Liquidez**: projeção dos próximos meses a partir da liquidez atual, somando a renda esperada e descontando o que já está lançado, os moldes recorrentes, as parcelas restantes e os aportes planejados.
- **Limites por Categoria**: teto mensal para qualquer categoria de despesa, comparado aos lançamentos reais do mês, com cadência semanal, quinzenal, mensal ou de fim de semana; avisa na hora quando um gasto faz a categoria estourar, e os envelopes fixos antigos são migrados automaticamente.
- **Simulador de Quitação de Dívidas (*Avalanche* vs. *Bola de Neve*) com Edição Inline**: Compara matematicamente *Avalanche* (maior taxa de juros) contra *Bola de Neve* (menor saldo), exibindo prazo total, ordem de quitação, economia de juros e **edição inline de dívidas** com validação defensiva.
- **Command Palette (`Ctrl + K`)**: Lançamento rápido por linguagem natural (ex.: `"almoço 45,90 pix"`).

### 7. ⚖️ Impostos & Reforma Tributária (RTC) — Aba Opcional
- **Regime Regular (CBS / IBS / IS 2026–2033)**: Simulador determinístico da transição da Reforma Tributária do Consumo com alíquotas por ano-calendário, regimes diferenciados e apuração líquida de débitos/créditos.
- **Simples Nacional (Anexos I–V + Fator R)**: Cálculo progressivo de faixa, alíquota efetiva e enquadramento automático entre Anexo III e Anexo V via **Fator R** ($\ge 28\%$).
- **Leitor de XML NFS-e / DANFSe (100% Offline)**: Parser local de documentos fiscais eletrônicos direto no navegador, sem envio de dados a servidores externos.
- **Conector Local Opt-In (Receita Federal MIT)**: Integração estritamente opcional com os 3 repositórios oficiais MIT da Receita Federal executados localmente em `http://localhost:8080`, `http://localhost:8081` e `http://localhost:8082` (liberados na CSP apenas para `localhost` / `127.0.0.1`, mantendo bloqueio total a domínios externos).
- **Lançamento Direto em Despesas**: Converte a guia ou tributo apurado em lançamento na aba **Despesas** em 1 clique.

### 8. 🔒 Privacidade & Blindagem Zero-Knowledge
- **Cofre Zero-Knowledge AES-256-GCM (Ativo na v4 React)**: Cifragem em repouso no `localStorage` via WebCrypto API (PBKDF2-HMAC-SHA256 com 600.000 iterações, chaves `extractable: false`, Recovery Key de 120 bits e auto-lock por inatividade), com exportação/importação `.vault` interoperável com a versão v3.4 (`public/app.html`).
- **PWA Offline-First Blindado**: Instalável offline via Service Worker + Manifesto, protegido por **Content Security Policy (CSP)** estrita (`connect-src 'self' http://localhost:* http://127.0.0.1:*; object-src 'none'; base-uri 'none'; form-action 'none'`) — bloqueio total a domínios externos e **zero fontes externas**.
- **Modo Privacidade (atalho `P`)**: Borra todos os valores monetários com desfoque óptico (`Quick-Peek` ao passar o mouse) e troca por "valor oculto" os valores nos rótulos lidos por leitores de tela (gráficos e botões).
- **Diagnóstico Técnico ao Vivo**: uso do armazenamento local e auditoria de integridade dos dados (contas com saldo negativo, contas vencidas, vínculos ausentes, moldes duplicados, backup desatualizado, cofre desativado, receitas pendentes, saldo sem rendimento), com atalhos para corrigir cada ponto.
- **Backups Seguros**: Exportação/importação `.json`, `.csv` e `.vault` com proteção contra **Prototype Pollution** e **CSV Formula Injection (CWE-1236)**.

---

## System Overview

O **FinTrack** é uma aplicação de planejamento financeiro e gestão patrimonial construída sob arquitetura *Zero-Knowledge* e *PWA Offline-First* (CSP estrita + zero fontes externas). Opera em duas frentes sincronizadas:
1. **Aplicação Modular (v4.0 — React 19 + TypeScript + Vite 8 + Tailwind CSS v4):** Orquestrada em `./src/README.md` com componentes reativos, Cofre Zero-Knowledge AES-256-GCM interoperável com `.vault` v3.4, física fluida inspirada no Apple HIG / Material Design 3 e matemática financeira determinística.
2. **Aplicação Monolítica Standalone (v3.4 / Bundle Autocontido):** Preservada em `./public/app.html`, além do artefato compilado `./app.html` gerado por `./scripts/README.md`.

---

## Local Interface & Invariants

- `[vite.config.ts:default]`: Exporta a configuração do Vite (`defineConfig`) com `base: './'`, integrando `@vitejs/plugin-react` e `@tailwindcss/vite`, resolvendo o alias `'@'` para a raiz do repositório.
- `[vite.config.ts:server]`: Desativa HMR (`hmr: process.env.DISABLE_HMR !== 'true'`) e observação de arquivos (`watch: null`) quando `process.env.DISABLE_HMR === 'true'`.
- `[vite.config.ts:build.rollupOptions.output]`: Quando `process.env.STANDALONE_BUILD === 'true'`, desativa code-splitting (`codeSplitting: false`) para geração de bundle único; caso contrário, particiona dependências de `node_modules` via `manualChunks` (`'vendor-react'`, `'vendor-motion'`, `'vendor-icons'`, `'vendor-core'`).

---

## Subdirectories & System Boundaries

- **Aplicação React (`src`)**: [`./src/README.md`](./src/README.md) — Orquestrador central (`App.tsx`), roteamento acessível entre as 6 abas canônicas e a 7ª aba opcional **Impostos & RTC**, atalhos globais de teclado e sincronização de estado.
  - **Componentes de Interface (`src/components`)**: [`./src/components/README.md`](./src/components/README.md) — Views modulares das abas financeiras (`OverviewTab`, `BanksTab`, `GoalsTab`, `PayrollTab`, `CardsTab`, `ExpensesTab` e a 7ª aba opcional **Impostos & RTC**), diagnóstico técnico (`AuditDiagnosticView`) e os modais interativos (`AppModals`).
  - **Utilitários, Criptografia & Matemática (`src/utils`)**: [`./src/utils/README.md`](./src/utils/README.md) — Motor determinístico de matemática financeira (`financeMath.ts`), Cofre Zero-Knowledge AES-256-GCM (`cryptoVault.ts`), física de gestos e camada de persistência blindada (`storage.ts`).
- **Scripts de Empacotamento (`scripts`)**: [`./scripts/README.md`](./scripts/README.md) — Compilador pós-build (`build-standalone.js`) que embute CSS e JS do Vite em um único arquivo HTML autocontido (`./app.html` e `dist/standalone.html`).

---

## Global Invariants

- **Potes Segregados de Liquidez (`[src/utils/financeMath.ts:executeGoalTransfer]`, `[src/components/OverviewTab.tsx:OverviewTab]`)**: Saldos bancários (`bancos`) sofrem débito imediato nos aportes e representam liquidez livre de giro (`saldoLivre = totalBancos - contasPendentes`), enquanto `caixinhas` operam como custódia segregada (`patrimonioLiquido = totalBancos + totalCaixinhas - contasPendentes - totalDividas`).
- **Teto Antifrágil da Diária Segura (`[src/components/OverviewTab.tsx:OverviewTab]`)**: A base da Diária Segura nunca excede o menor valor entre a sobra orçamentária projetada do mês e o saldo livre real físico nos bancos (`Math.min(sobraPrevistaMes, Math.max(0, saldoLivre))`).
- **Simetria Contábil em Despesas (`[src/utils/financeMath.ts:payExpenseInList]`, `[src/utils/financeMath.ts:refundExpenseInList]`, `[src/utils/financeMath.ts:editExpenseAmountInList]`, `[src/utils/financeMath.ts:deleteExpenseFromList]`)**: Toda quitação, estorno, edição ou exclusão de despesa paga reconcilia simetricamente o saldo da conta bancária de origem e armazena snapshot via `structuredClone` para desfazer (`undo`).
- **Blindagem contra Prototype Pollution e CSV Injection (`[src/utils/storage.ts:safeJsonParse]`, `[src/utils/storage.ts:sanitizeCsvCell]`)**: Todo JSON importado ou lido do armazenamento local remove chaves `__proto__`, `constructor` e `prototype`; toda célula CSV iniciada por `=`, `+`, `-`, `@`, `\t`, `\r` ou `|` recebe prefixo `'`.

---

## Global Side Effects

- **Armazenamento Local (`localStorage`)**: Leitura e escrita da chave principal `'APP_FINANCEIRO_V2_DATA'` (`[src/utils/storage.ts:STORAGE_KEY]`), além das preferências visuais `'FINTRACK_PRIVACIDADE'` e `'FINTRACK_M3_THEME'` (`[src/App.tsx:useEffect]`).
- **Mutação de Classes no DOM Raiz (`[src/App.tsx:useEffect]`)**: Aplicação dinâmica de `'privacy-mode'` em `document.body` e `'dark'` + `data-theme` em `document.documentElement`.
- **I/O de Arquivos no Cliente (`[src/App.tsx:handleExportJSON]`, `[src/App.tsx:handleExportCSV]`, `[src/App.tsx:AppModals.onImportJSON]`)**: Exportação de backups `.json` e planilhas `.csv` via `Blob` + `URL.createObjectURL` e leitura local via `FileReader.readAsText` (zero tráfego de rede).

---

## System Verification

- Run: `npm test` (123 testes unitários TS: 67 `financeMath` + 5 `navigation` + 5 `monthlyComparison` + 16 `cryptoVault` + 18 `taxRtcMath` + 8 `statementImport` + 4 `diagnostics`)
- Typecheck: `npm run lint` (`tsc --noEmit` em modo `strict`)
- Build & Standalone Bundle: `npm run build`
- Legacy & Integration Suite:
  ```bash
  node tests/audit.js; node tests/backup_structure.test.js; node tests/financial_math.test.js; node tests/integration_ui.test.js; node tests/refatoracao_etapas.test.js; node tests/verify_theme_css.test.js
  ```

---

## 🚀 Como Executar Localmente

### Opção 1 — Uso Direto Sem Instalação (Standalone)
Baixe `fintrack-standalone.html` nos [Releases](https://github.com/Ramonzitooo/fintrack/releases/latest) (ou abra `./app.html` diretamente no navegador).

### Opção 2 — Ambiente de Desenvolvimento React 19
```bash
# 1. Instalar dependências
npm install

# 2. Iniciar servidor de desenvolvimento (porta 3000)
npm run dev

# 3. Verificação de tipos TypeScript
npm run lint

# 4. Executar os 123 testes unitários TS (67 financeMath + 5 navigation + 5 monthlyComparison + 16 cryptoVault + 18 taxRtcMath + 8 statementImport + 4 diagnostics)
npm test

# 5. Build de produção e geração do standalone (saída em dist/ e ./app.html)
npm run build
```

Acesse no navegador: `http://localhost:3000`

---

## 🛡️ Onda 1 — Melhorias Web Modernas (P1)

Quick wins de experiência web moderna aplicados ao projeto (referência: guias `pwa`, `forms` e `security` do [modern-web-guidance](https://github.com/GoogleChrome/modern-web-guidance)):

1. **Manifest PWA completo** — `id` estável, descrição, `lang`, `categories` e ícones PNG 192/512 nos propósitos `any` e `maskable` (zona de segurança de 80%), além de `apple-touch-icon` para iOS. Regeneráveis via `python3 scripts/generate-icons.py` (requer `cairosvg`).
2. **Fluxo de instalação próprio** — o app captura `beforeinstallprompt`, oferece "Instalar aplicativo" na sidebar (desktop), na barra de ações (tablet) e na aba Mais (mobile), reage a `appinstalled` e, no iOS/Safari (que não dispara o evento), orienta o fluxo "Compartilhar → Adicionar à Tela de Início".
3. **Campos monetários com `inputMode="decimal"`** — os 52 inputs `type="number"` foram migrados para `type="text" inputMode="decimal|numeric"` com `pattern`, eliminando setas de spinner, rolagem acidental de valor e travas de `e`/vírgula. O novo parser `parseDecimalBR()` (com testes) aceita `38,50`, `1500.50` e `1.500,50` com precisão de centavos.
4. **IME-safe nos atalhos** — o handler do Ctrl+K e o Enter da Central de Comandos agora respeitam `isComposing`, evitando que a confirmação de um teclado preditivo/IME dispare comandos por engano.
5. **CSP endurecida em produção** — `scripts/apply-csp.js` (encadeado no `build`) substitui `script-src 'unsafe-inline'` pelos hashes SHA-256 dos scripts inline no `dist/index.html`; o standalone embute os hashes do tema + bundle. `style-src` mantém `'unsafe-inline'` de forma deliberada (a lib `motion` injeta `<style>` escopados em runtime). Verificação: `node scripts/verify-csp.mjs dist/index.html`.
6. **Armazenamento persistente** — `navigator.storage.persist()` é solicitado no primeiro carregamento, protegendo o localStorage (única fonte de verdade do cofre zero-knowledge) contra descarte sob pressão de disco, com toast informativo único por sessão.

**Validação da onda:** `npm run lint` + `npm test` + suíte do CI + smoke test do build (`scripts/smoke-dist.mjs` e `scripts/smoke-onda1.mjs`) com zero erros de console sob a CSP endurecida, incluindo lançamento de despesa com vírgula e fluxo completo de instalação.

> *Correção (09/12/2026): este texto afirmava "146 testes e2e Playwright verdes". Esse número não foi verificado na entrega da Onda 1 e estava incorreto. O estado atual da suíte e2e está na seção da Onda 2.*

---

## 🧾 Onda 2 — Fatura de Cartão Automática & Limites por Categoria

Fechamento do ciclo do cartão e orçamento por categoria, sem novo dado manual para preencher:

1. **Compra vinculada ao cartão** — o formulário "Registrar Gasto" ganhou "Forma de pagamento". Escolhendo o cartão, o campo de vencimento vira "Data da compra" e o lançamento entra como pendente na competência em que a fatura vence, pela regra de fechamento que o simulador já usava. O banco só é debitado quando a fatura é paga. No Ctrl+K, escrever "cartão" vincula a compra ao cartão (com mais de um cadastrado, o app oferece um lançamento por cartão).
2. **Fatura calculada** — a aba Cartões mostra a fatura em abertura (compras, total e prazo de fechamento), a fatura fechada a pagar e a conferência com o valor informado no app do banco. O limite responde ao maior dos dois valores. Cada compra pertence à fatura do mês em que vence, então corrigir o dia de vencimento do cartão não tira da fatura o que já foi lançado.
3. **Pagar Fatura** — a fatura fechada é quitada com um único débito na conta escolhida, marcando cada compra como paga nessa conta e registrando uma única movimentação no extrato, com desfazer.
4. **Limites por categoria** — os três envelopes fixos viraram um limite por categoria de despesa (qualquer uma da lista), com cadência que divide o limite em metas por ciclo. Um gasto que faz a categoria cruzar o limite é avisado na hora. Valores acima do teto aceito pelo app são recusados no formulário, com orientação.
5. **Acessibilidade** — grupos nomeados da navegação principal restaurados; o foco volta para um lugar previsível quando o botão acionado sai da tela (pagar fatura, primeira compra, remover limite); contraste e alvos de toque revisados nos componentes da onda; o botão "Desfazer" dos avisos passou a ter 44 px e os avisos com desfazer duram 9 s.

**Compatibilidade dos dados:** estados e backups antigos abrem normalmente, e os envelopes fixos migram para categorias na primeira leitura. O caminho inverso não é seguro: uma versão anterior a esta onda, ao abrir um estado gravado por ela, descarta os vínculos de cartão e **zera os limites por categoria**. Exporte um backup antes de alternar entre versões.

**Validação da onda:** tudo o que o CI roda (`npm run lint`, 101 testes unitários, `tests/audit.js`, `tests/backup_structure.test.js`, `tests/financial_math.test.js`, `npm audit`, `npm run build` e `tests/verify_theme_css.test.js`), mais os smoke tests do build e a suíte e2e Playwright: 190 testes, 190 passando. A `DESKTOP-08` tinha ficado para trás do conteúdo: o teto de altura da aba Hoje (3000 px) foi definido antes de a aba ganhar as seções "Projeção" e "Próximos pagamentos", e passou a 3300 px. O CI roda a suíte e2e em um job informativo, que não bloqueia a publicação; localmente o comando é `npm run test:e2e`.

**Revisão independente:** a onda foi revisada por um revisor de segurança (aprovou, com dois avisos) e por um revisor de acessibilidade (reprovou com três vetos: contraste de 4,33:1 no texto de limite estourado, foco perdido ao pagar fatura e foco perdido ao remover limite). Os vetos, os avisos de segurança (valores sem teto) e a correção da fatura nasceram de testes que falhavam antes de cada correção e passam depois dela.

## 📥 Onda 3 — Extrato, Lote e Fechamento do Mês

O que antes era lançamento por lançamento passa a aceitar o arquivo do banco e a agir em vários registros de uma vez:

1. **Importar extrato ou fatura (OFX / CSV)** — leitura local, até 2 MB e 500 linhas, com sugestão de categoria, marcação de duplicatas (com o motivo ao lado do selo), destino em conta ou cartão e ajuste de saldo opcional. Lançamento importado só fica vinculado à conta quando o saldo é ajustado; sem isso, excluir, desfazer ou editar não mexe no saldo, porque nada foi debitado. Um lote que lota o extrato avisa quantas movimentações antigas saíram.
2. **Extrato de movimentações** — busca, filtro por conta e paginação, mais um relatório do mês para impressão (valores ocultos se o Modo Privacidade estiver ligado).
3. **Ações em lote em Despesas** — quitar em uma conta, recategorizar e remover. A remoção pede confirmação. Quando a barra sai da tela, o foco vai para o título da aba.
4. **Fluxo futuro e patrimônio** — projeção dos meses seguintes a partir da liquidez atual, e um ponto de patrimônio por mês que também volta com o Desfazer.
5. **Simulador CLT 2026 e guia de atalhos** — 13º e férias com abono, lançáveis como receita prevista; a tecla `?` abre o guia de atalhos.
6. **Diagnóstico ao vivo** — uso do armazenamento e auditoria de integridade. Se o navegador não deixar ler o armazenamento, o painel diz que não mediu em vez de mostrar "estável".

**Compatibilidade dos dados:** o estado ganhou `historicoPatrimonio` e `configuracoes.jornadaHorasMensais`. Estados e backups antigos abrem normalmente. Uma versão anterior a esta onda, ao abrir um estado gravado por ela, descarta esses dois campos.

**Validação da onda:** tudo o que o CI roda (124 testes unitários: 67 `financeMath`, 5 `navigation`, 5 `monthlyComparison`, 16 `cryptoVault`, 18 `taxRtcMath`, 8 `statementImport`, 4 `diagnostics`), mais os smoke tests e a suíte e2e Playwright: 217 testes em seis tamanhos de tela. Contraste medido no navegador no build final, nos dois temas: nenhum texto dos componentes novos abaixo de 4,5:1 (menor: 4,53).

**Revisão independente:** a onda passou por duas rodadas com um revisor de segurança e um de acessibilidade. Na primeira os dois reprovaram. Segurança: o seletor de conta do importador mostrava o saldo real com o Modo Privacidade ligado. Acessibilidade: o grupo Conta/Cartão não respondia às setas, o foco caía no `body` após ações em lote e exclusão, o motivo da duplicata só existia como tooltip e cerca de 40 controles novos tinham 44 px em vez de 48 px no celular. Corrigidos, junto com os avisos: parser que transformava `1,234,56` em R$ 1,23, extrato registrando estorno sem conta, valores ambíguos e rótulos pouco claros. Na revalidação os dois aprovaram, e o revisor de segurança achou um erro na correção anterior: o aviso de extrato lotado superestimava as movimentações perdidas. Também corrigido (`REV-11`). Depois da aprovação, a edição inline de despesa e dívida passou a apontar o campo que causou o erro (`REV-12`), e os dois revisores aprovaram esses ajustes em nova rodada. Cada correção tem um teste que falhava antes dela (`REV-01` a `REV-12`, `IMPORT-01`, unitários 8 e 9). Os dois revisores aprovaram igualmente o commit `0fa31be` da onda 2, que estava sem revalidação. Não foi acatado o aviso de aceitar backups parciais só com `configuracoes`: o reconhecedor estreito é o que impede importar por engano um JSON de outro app, e o revisor concordou.

**Dependências:** o Vite foi de 8.3.4 para 8.3.8 por causa de um aviso crítico publicado em dezembro de 2026 (servidor de desenvolvimento exposto à rede). O servidor do projeto só escuta em `127.0.0.1`, e o build publicado não inclui o servidor, mas o CI roda `npm audit`.

---

## 👤 Autor

**Ramon Cavalcanti** (`@Ramonzitooo`)
