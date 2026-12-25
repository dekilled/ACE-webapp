# Ovitrampa

Sistema para a equipe de endemias de Botumirim/MG: mapa de calor da proliferação, dados gerais e histórico por área.
Prioridade absoluta: **não perder dados**.

- **PC (fase 1):** Electron + Vue 3 + SQLite (Windows 10)
- **Celular (fase 2):** Capacitor + Vue 3 + SQLite (Android 10+), 100% offline
- **Código compartilhado:** `packages/core` (modelo, índices, georreferência, ciclos, validações, importação do mapa)
- **Editor de mapas:** `apps/editor-mapas/index.html`. Abra com `npm run editor` (http://localhost:5174) ou dando dois cliques no arquivo. Desenha ruas, quarteirões e bairros sobre o satélite e exporta o SVG que o app importa com `importarMapaSvg()`. Formato em `docs/formato-svg-editor.md`.

## Etapas
1. [x] Modelo de dados, índices e testes unitários (`packages/core`)
2. [~] Banco, mapa, georreferência e áreas: telas básicas em `apps/ovitrampa` (dados no aparelho, mapa do editor, áreas de 200 m)
3. [~] Visitas e leituras: cadastro/instalação, coleta, contagem de ovos e identificação de espécie (básico)
4. [ ] Mapa de calor, painel geral e ranking
5. [ ] Backup, restauração, PDF e CSV

## Decisões
- Posições guardadas em **latitude/longitude**. O mapa base vem do Editor de mapas (SVG com coordenadas exatas, sem pontos de controle); o PNG com pontos de controle continua como alternativa offline.
- Armadilha perdida/quebrada/seca = **sem dado** (nunca zero). Área sem leitura = roxa.
- Ciclo configurável (provisório: 14 dias). Faixas de cor configuráveis (a confirmar com a equipe).
- Histórico nunca é apagado: ovitrampas são desativadas, instalações são encerradas.

## App (telas de preenchimento)
```
npm install
npm run app        # abre em http://localhost:5173
npm run app:build  # gera apps/ovitrampa/dist
```
Telas: Resumo (IPO, IDO, IMO por ciclo e por bairro), Armadilhas (cadastro, mudança de imóvel, histórico), Coleta, Laboratório, Mapa e Ajustes (ciclo, prazo da palheta, cópia de segurança).
Os dados ficam no aparelho (IndexedDB) até a troca por SQLite no Electron; a cópia de segurança junta registros sem apagar nada.

## Testes
```
npm install
npm test
```
