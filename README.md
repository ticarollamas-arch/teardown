<div align="center">

![TEARDOWN & FORGE — CyberHuntLab](./assets/banner.svg)

# TEARDOWN & FORGE

**Autópsia forense de projeto em ZIP + gerador anti-genérico de especificação de ferramenta de segurança.**

CyberHuntLab · Ana Caroline Lamas · [cyberhuntlab.com.br](https://cyberhuntlab.com.br)

</div>

---

## O que é

Duas ferramentas numa interface só, rodando **local no navegador, sem API e sem chave**:

- **TEARDOWN** — você anexa o ZIP de um projeto e ele faz a autópsia: inventário, códigos de generidade **G01–G22** com evidência `arquivo:linha`, índice de generidade (IG) por módulo, **Score de Utilidade Real (SUR)**, matriz de decisão **KEEP / REWRITE / DELETE / MERGE**, promessa do README vs. realidade, plano de demolição em 5 fases e prompt de reconstrução ancorado nos arquivos que existem de verdade.
- **FORGE** — você descreve a ideia da ferramenta e ele gera a especificação de construção anti-genérica: missão, não-objetivos, fluxo, decisões, stack, contratos de dados, pipeline, regras de evidência, envelope legal, critérios de aceite e riscos.

Também tem as abas **Taxonomia G01–G22** (o que cada código significa) e **Contratos** (contrato anti-genérico e contrato de reconstrução).

## Como usar

### TEARDOWN

1. Abra a aba **Autópsia ZIP**.
2. Escolha o modo: `autopsia` (diagnóstico + prompt de reconstrução), `cirurgico` (só diagnóstico e plano de demolição) ou `salvage` (só o prompt de reconstrução).
3. Anexe o arquivo `.zip` do projeto.
4. Leia o veredito, o SUR e a matriz de decisão.
5. Clique em **Exportar .md** para baixar o artefato em Markdown.

### FORGE

1. Abra a aba **Forja 10/10**.
2. Descreva a ideia: entrada, processamento e saída esperada.
3. Escolha o modo `quick`, `standard` ou `deep` e, se quiser, force um arquétipo.
4. Gere a spec e exporte em `.md` para colar na IA de código da sua escolha.

> O ZIP é analisado no próprio navegador. Nenhum código é enviado para servidor de terceiros e nenhuma chave de API é necessária.

## Rodar local

Pré-requisito: **Node.js**.

```bash
npm install
npm run dev
```

Depois abra `http://localhost:3000`.

## Build e deploy

```bash
npm run build
npm start
```

- `npm run build` gera a pasta `dist/` (site estático).
- `npm start` serve o build na porta `$PORT` (padrão `4173`), pronto para Railway e serviços parecidos.
- Em hospedagem estática (cPanel, Vercel, Netlify), publique o conteúdo de `dist/`.

## Estrutura

```text
src/
├── components/   # Telas: TEARDOWN, FORGE, Taxonomia, Contratos, TopBar
└── engines/      # Motores determinísticos, taxonomia G01–G22 e testes
assets/
└── banner.svg    # Banner deste README
```

## Limites honestos

- Os detectores são heurísticos sobre o código do ZIP: cada achado traz `arquivo:linha` e trecho literal para você conferir antes de decidir.
- O TEARDOWN não executa o projeto analisado; ele classifica o que está no código.
- A spec do FORGE é ponto de partida ancorado: revise as premissas marcadas antes de construir.

---

<div align="center">

**CyberHuntLab** — Hunt. Analyze. Defend.

</div>
