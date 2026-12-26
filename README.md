# pipeline-templates

Biblioteca híbrida e versionada de templates de **GitHub Actions** para padronizar automações de CI/CD entre projetos sem perder autonomia de gatilhos nem quebrar repositórios antigos.

## Como funciona a arquitetura híbrida

Este repositório oferece **dois modos de uso** no mesmo catálogo:

1. **Reusable Workflows (`.github/workflows/*.yml`) — recomendado para a maioria dos projetos**
   - Você cria um arquivo enxuto (~15–30 linhas) no seu repositório chamando o workflow via `uses: ApenasGabs/pipeline-templates/.github/workflows/<template>.yml@<versão>`.
   - **Você controla o gatilho (`on:`)** em cada projeto (merge na `main`, tag `v*`, agendamento `schedule`, `pull_request`, `workflow_dispatch`, etc.).
   - **Você controla o isolamento por versão** usando tags semânticas (`@v1.0.0` para congelar ou `@v1` para receber apenas melhorias compatíveis). Alterações neste repositório **nunca quebram** projetos já apontados para uma tag anterior.
2. **Starters copiáveis (`starters/`)**
   - `starters/callers/`: modelos mínimos já prontos para colar em `.github/workflows/` e chamar os Reusable Workflows (incluindo combos encadeados com `semantic-release`).
   - `starters/standalone/`: versões 100% independentes de cada pipeline para projetos altamente customizados onde você quer editar cada passo livremente.

---

## Estrutura do repositório

```text
pipeline-templates/
├── .github/workflows/
│   ├── ci.yml                      # Validação de sintaxe, contratos e actionlint
│   ├── release.yml                 # Semantic Release + tag major móvel (v1) + tag CalVer por data
│   ├── semantic-release.yml        # [Reusable] Commits semânticos -> tag, CHANGELOG, GitHub Release e alias CalVer opcional
│   ├── calver-release.yml          # [Reusable] Release por data CalVer (ex: v2026.12.26.42) + GitHub Release
│   ├── electron-build.yml          # [Reusable] Build multiplataforma Windows, macOS e Linux
│   ├── android-capacitor.yml       # [Reusable] Build Android (APK/AAB) para apps Web/PWA via Capacitor
│   ├── android-native.yml          # [Reusable] Testes e build Android (APK/AAB) nativo com Gradle
│   ├── docker-ghcr.yml             # [Reusable] Build e push de imagem Docker multi-arch no GHCR
│   └── npm-publish.yml             # [Reusable] Validação, build e publicação de pacote no NPM
├── starters/
│   ├── callers/                    # Chamadores enxutos para copiar para o projeto alvo
│   │   ├── semantic-release.yml
│   │   ├── calver-release.yml
│   │   ├── electron-on-release.yml
│   │   ├── electron-nightly.yml
│   │   ├── android-capacitor-release.yml
│   │   ├── android-native-release.yml
│   │   ├── docker-ghcr.yml
│   │   └── npm-publish.yml
│   └── standalone/                 # Versões completas independentes dos 7 pipelines
│       ├── semantic-release.yml
│       ├── calver-release.yml
│       ├── electron-build.yml
│       ├── android-capacitor.yml
│       ├── android-native.yml
│       ├── docker-ghcr.yml
│       └── npm-publish.yml
├── configs/
│   └── .releaserc.json             # Configuração padrão de Conventional Commits + CHANGELOG
└── scripts/
    └── validate-workflows.mjs      # Validador automático de contratos, permissões e segurança
```

---

## Versionamento e segurança contra quebras

Este repositório usa **Semantic Release** e publica **três referências** para cada release:

| Referência | Comportamento | Quando usar |
| --- | --- | --- |
| `@v1.0.0` *(tag SemVer exata)* | Congelado para sempre naquela versão específica. | Projetos críticos onde nenhuma mudança externa deve entrar sem PR explícito. |
| `@v1` *(tag major móvel)* | Recebe automaticamente correções e melhorias sem breaking changes da linha `1.x`. | Projetos ativos que querem correções de actions/runners automaticamente. |
| `@v2026.12.26.42` *(tag CalVer por data)* | Snapshot imutável identificado pela data UTC + número do build (`vYYYY.MM.DD.<run>`). | Quando preferir rastrear visualmente pela data exata da release (sem conflitar com SemVer). |

> **Regra de ouro:** nunca aponte um projeto de produção para `@main`. Use sempre `@v1`, `@v1.0.0` ou uma tag de data `@vYYYY.MM.DD.<run>`.

---

## Personalizando o gatilho (`on:`) no seu projeto

Um Reusable Workflow (`on: workflow_call`) **não define quando rodar** — quem decide o momento exato é o arquivo no seu repositório:

```yaml
# Exemplo A: rodar ao fazer merge na main
on:
  push:
    branches: [main]
```

```yaml
# Exemplo B: rodar todos os dias à meia-noite (BRT) e sob demanda
on:
  schedule:
    - cron: "0 3 * * *"
  workflow_dispatch:
```

```yaml
# Exemplo C: rodar apenas ao publicar tags v*
on:
  push:
    tags: ["v*"]
```

---

## Catálogo dos Pipelines

| Pipeline | Reusable Workflow | Caller Starter | Standalone Starter |
| --- | --- | --- | --- |
| Semantic Release (SemVer) | `.github/workflows/semantic-release.yml` | `starters/callers/semantic-release.yml` | `starters/standalone/semantic-release.yml` |
| CalVer Date Release (Data) | `.github/workflows/calver-release.yml` | `starters/callers/calver-release.yml` | `starters/standalone/calver-release.yml` |
| Electron (Win/Mac/Linux) | `.github/workflows/electron-build.yml` | `starters/callers/electron-on-release.yml` / `electron-nightly.yml` | `starters/standalone/electron-build.yml` |
| Android (Capacitor) | `.github/workflows/android-capacitor.yml` | `starters/callers/android-capacitor-release.yml` | `starters/standalone/android-capacitor.yml` |
| Android (Nativo Gradle) | `.github/workflows/android-native.yml` | `starters/callers/android-native-release.yml` | `starters/standalone/android-native.yml` |
| Docker (GHCR Multi-Arch) | `.github/workflows/docker-ghcr.yml` | `starters/callers/docker-ghcr.yml` | `starters/standalone/docker-ghcr.yml` |
| Publicação NPM | `.github/workflows/npm-publish.yml` | `starters/callers/npm-publish.yml` | `starters/standalone/npm-publish.yml` |

---

### 1. Semantic Release (`semantic-release.yml`)

Analisa commits no padrão Conventional Commits, gera nova tag semântica, atualiza `CHANGELOG.md`, cria a GitHub Release e expõe `outputs` para encadear builds ou deploys apenas quando uma nova versão realmente for publicada.

* **Pré-requisito opcional:** copie `configs/.releaserc.json` para a raiz do projeto alvo (ou use o seu próprio `.releaserc.json`).
* **Permissões necessárias no caller:** `contents: write`, `issues: write`, `pull-requests: write`.

#### Inputs
| Input | Tipo | Padrão | Descrição |
| --- | --- | --- | --- |
| `node-version` | `string` | `"24"` | Versão do Node.js |
| `install-dependencies` | `boolean` | `false` | Executa `install-command` antes do release (útil se o projeto usa plugins locais) |
| `install-command` | `string` | `"npm ci --legacy-peer-deps"` | Comando de instalação quando `install-dependencies: true` |
| `validate-command` | `string` | `""` | Comando opcional de validação pré-release (ex.: `npm test`) |
| `dry-run` | `boolean` | `false` | Simula a análise sem publicar tag ou release |
| `extra-plugins` | `string` | `changelog@6`, `git@10`, `conventionalcommits@9` | Plugins extras instalados automaticamente |
| `working-directory` | `string` | `"."` | Diretório de trabalho |
| `create-calver-tag` | `boolean` | `false` | Cria também uma tag alias CalVer de 4 segmentos (`vYYYY.MM.DD.<run>`) apontando para a mesma release |
| `calver-tag-prefix` | `string` | `"v"` | Prefixo usado na tag CalVer quando `create-calver-tag: true` |

#### Secrets
| Secret | Obrigatório | Descrição |
| --- | --- | --- |
| `NPM_TOKEN` | Não | Token NPM caso o `.releaserc.json` também publique no NPM |
| `RELEASE_TOKEN` | Não | PAT/App token opcional para branches protegidas (fallback para `GITHUB_TOKEN`) |

#### Outputs
| Output | Descrição |
| --- | --- |
| `published` | `'true'` quando uma nova versão foi publicada, `'false'` caso contrário |
| `version` | Versão semântica sem prefixo `v` (ex.: `1.4.0`) |
| `tag` | Tag completa com prefixo `v` (ex.: `v1.4.0`), vazio se não houve release |
| `calver-tag` | Tag CalVer alias (ex.: `v2026.12.26.42`) quando `create-calver-tag: true`, vazio caso contrário |

---

### 2. CalVer Date Release (`calver-release.yml`)

Gera releases versionadas por **data UTC** (ex.: `v2026.12.26.42`), ideal para apps com entrega contínua, builds noturnos ou dispositivos onde a data do build importa mais do que SemVer. Expõe os mesmos outputs (`published`, `version`, `tag`) do `semantic-release.yml` — basta trocar a linha `uses:` em qualquer caller para alternar entre SemVer e CalVer.

* **Permissões necessárias no caller:** `contents: write`.
* **Coexistência com `semantic-release` no mesmo repositório:** mantenha `suffix-mode: run-number` ou `daily-counter` (4 segmentos, ex.: `v2026.12.26.42`), pois formatos de 3 segmentos (`none` ou `short-sha` como `v2026.12.26`) são SemVer 2.0.0 válidos e interfeririam no cálculo do `semantic-release`.

#### Inputs
| Input | Tipo | Padrão | Descrição |
| --- | --- | --- | --- |
| `tag-prefix` | `string` | `"v"` | Prefixo da tag (ex.: `v` ➔ `v2026.12.26.42`) |
| `date-format` | `string` | `"%Y.%m.%d"` | Formato de data UTC (`date -u +<formato>`) |
| `suffix-mode` | `string` | `"run-number"` | Sufixo: `run-number` (`vYYYY.MM.DD.<run>`), `daily-counter` (`.1`, `.2` por dia), `short-sha` (`-abc1234`) ou `none` |
| `custom-tag` | `string` | `""` | Override manual de tag (ex.: vindo de `workflow_dispatch`) |
| `node-version` | `string` | `""` | Versão opcional do Node.js (vazio pula o setup) |
| `install-command` | `string` | `""` | Comando opcional de instalação antes da validação |
| `validate-command` | `string` | `""` | Comando opcional de validação pré-release (ex.: `npm test`) |
| `create-github-release` | `boolean` | `true` | Cria a GitHub Release para a tag resolvida (mantém existente se já criada) |
| `generate-release-notes` | `boolean` | `true` | Gera notas automáticas na GitHub Release |
| `prerelease` | `boolean` | `false` | Marca a release como prerelease (também auto-detectado para sufixos `-alpha`, `-beta`, `-rc`, `-pre`, `-dev`, `-nightly`) |
| `dry-run` | `boolean` | `false` | Resolve e valida a tag sem fazer push nem criar GitHub Release |
| `working-directory` | `string` | `"."` | Diretório para comandos opcionais de instalação/validação |

#### Secrets
| Secret | Obrigatório | Descrição |
| --- | --- | --- |
| `RELEASE_TOKEN` | Não | PAT/App token opcional para criar tags/releases (fallback para `GITHUB_TOKEN`) |

#### Outputs
| Output | Descrição |
| --- | --- |
| `published` | `'true'` quando a tag/release foi publicada (`'false'` em `dry-run`) |
| `version` | Versão sem prefixo (ex.: `2026.12.26.42`) |
| `tag` | Tag completa resolvida (ex.: `v2026.12.26.42`) |
| `short-sha` | Hash curto de 7 caracteres do commit da release |

---

### 3. Electron Multi-OS (`electron-build.yml`)

Compila aplicações Electron em paralelo na matriz **Ubuntu, macOS e Windows**, publica os artefatos de cada sistema operacional e, opcionalmente, anexa os instaladores (`.exe`, `.msi`, `.dmg`, `.zip`, `.AppImage`, `.deb`, `.rpm`) em uma GitHub Release usando uma tag dinâmica.

* **Permissões necessárias no caller:** `contents: write`.
* **Starters inclusos:** `starters/callers/electron-on-release.yml` (encadeado com `semantic-release`) e `starters/callers/electron-nightly.yml` (agendado à meia-noite sem publicar release).

#### Inputs
| Input | Tipo | Padrão | Descrição |
| --- | --- | --- | --- |
| `node-version` | `string` | `"22"` | Versão do Node.js |
| `os-matrix` | `string` | `'["ubuntu-latest", "macos-latest", "windows-latest"]'` | Array JSON com os runners desejados |
| `install-command` | `string` | `"npm ci"` | Comando de instalação de dependências |
| `test-command` | `string` | `""` | Comando opcional de testes antes do build |
| `build-command` | `string` | `"npm run build"` | Comando de empacotamento Electron |
| `output-dir` | `string` | `"release"` | Pasta onde os instaladores são gerados |
| `artifact-prefix` | `string` | `"electron-build"` | Prefixo dos artefatos do workflow |
| `retention-days` | `number` | `7` | Dias de retenção dos artefatos |
| `publish-release` | `boolean` | `false` | Se `true`, anexa os instaladores na GitHub Release de `release-tag` |
| `release-tag` | `string` | `""` | Tag da release (ex.: `${{ needs.release.outputs.tag }}`) |
| `generate-release-notes` | `boolean` | `false` | Gera notas automáticas no GitHub Release (mantenha `false` ao encadear com `semantic-release`) |
| `release-files` | `string` | Globs `.exe/.msi/.dmg/.zip/.AppImage/.deb/.rpm` | Padrões de arquivos a anexar na release |
| `working-directory` | `string` | `"."` | Diretório da aplicação Electron |

#### Secrets
| Secret | Obrigatório | Descrição |
| --- | --- | --- |
| `GH_TOKEN` | Não | Token opcional para `electron-builder` / GitHub Release (fallback `GITHUB_TOKEN`) |
| `CSC_LINK` | Não | Certificado opcional de assinatura de código (macOS/Windows) |
| `CSC_KEY_PASSWORD` | Não | Senha do certificado de assinatura |

---

### 4. Android Capacitor (`android-capacitor.yml`)

Executa build web, sincroniza com `npx cap sync android` e gera **APK ou AAB** via Gradle (com cache automático). Funciona sem nenhum secret em modo `debug` e suporta assinatura automática em modo `release` via keystore em base64 (com limpeza garantida do arquivo temporário).

* **Permissões necessárias no caller:** `contents: write`.

#### Inputs
| Input | Tipo | Padrão | Descrição |
| --- | --- | --- | --- |
| `node-version` | `string` | `"22"` | Versão do Node.js |
| `java-version` | `string` | `"21"` | Versão do JDK Temurin |
| `install-command` | `string` | `"npm ci"` | Comando de instalação JS |
| `test-command` | `string` | `""` | Comando opcional de testes antes do build web |
| `web-build-command` | `string` | `"npm run build"` | Comando de build do bundle web |
| `android-dir` | `string` | `"android"` | Caminho do projeto Android do Capacitor |
| `build-type` | `string` | `"debug"` | Variante do build: `debug` ou `release` |
| `output-format` | `string` | `"apk"` | Formato de saída: `apk` ou `aab` (`aab` requer `build-type: release`) |
| `artifact-name` | `string` | `"app-android"` | Nome base do arquivo exportado |
| `retention-days` | `number` | `7` | Dias de retenção do artefato |
| `publish-release` | `boolean` | `false` | Se `true`, anexa o APK/AAB à GitHub Release de `release-tag` |
| `release-tag` | `string` | `""` | Tag alvo da release |
| `generate-release-notes` | `boolean` | `false` | Gera notas automáticas no GitHub Release (mantenha `false` ao encadear com `semantic-release`) |
| `working-directory` | `string` | `"."` | Diretório raiz do projeto Capacitor |

#### Secrets
| Secret | Obrigatório | Descrição |
| --- | --- | --- |
| `ANDROID_KEYSTORE_BASE64` | Não | Keystore `.jks`/`.keystore` codificada em base64 para assinatura `release` |
| `ANDROID_KEYSTORE_PASSWORD` | Não | Senha da keystore |
| `ANDROID_KEY_ALIAS` | Não | Alias da chave de assinatura |
| `ANDROID_KEY_PASSWORD` | Não | Senha da chave de assinatura |

---

### 5. Android Nativo (`android-native.yml`)

Pipeline para aplicações Android nativas (Kotlin/Java + Gradle): configura JDK Temurin + cache Gradle, roda testes unitários opcionais, gera **APK ou AAB** (`debug` ou `release` assinado via keystore opcional) e publica como artefato e/ou anexo na GitHub Release.

* **Permissões necessárias no caller:** `contents: write`.

#### Inputs
| Input | Tipo | Padrão | Descrição |
| --- | --- | --- | --- |
| `java-version` | `string` | `"17"` | Versão do JDK Temurin |
| `run-tests` | `boolean` | `true` | Executa testes Gradle antes do build |
| `test-task` | `string` | `"test"` | Task Gradle de testes |
| `build-type` | `string` | `"debug"` | Variante do build: `debug` ou `release` |
| `output-format` | `string` | `"apk"` | Formato de saída: `apk` ou `aab` (`aab` requer `build-type: release`) |
| `artifact-name` | `string` | `"app-android"` | Nome base do arquivo exportado |
| `retention-days` | `number` | `7` | Dias de retenção do artefato |
| `publish-release` | `boolean` | `false` | Se `true`, anexa o APK/AAB à GitHub Release de `release-tag` |
| `release-tag` | `string` | `""` | Tag alvo da release |
| `generate-release-notes` | `boolean` | `false` | Gera notas automáticas no GitHub Release (mantenha `false` ao encadear com `semantic-release`) |
| `working-directory` | `string` | `"."` | Diretório contendo `gradlew` e `app/` |

#### Secrets
| Secret | Obrigatório | Descrição |
| --- | --- | --- |
| `ANDROID_KEYSTORE_BASE64` | Não | Keystore `.jks`/`.keystore` em base64 para assinatura `release` |
| `ANDROID_KEYSTORE_PASSWORD` | Não | Senha da keystore |
| `ANDROID_KEY_ALIAS` | Não | Alias da chave de assinatura |
| `ANDROID_KEY_PASSWORD` | Não | Senha da chave de assinatura |

---

### 6. Docker GHCR Multi-Arch (`docker-ghcr.yml`)

Constrói imagens Docker multiplataforma (`linux/amd64,linux/arm64`) com QEMU + Buildx + cache nativo do GitHub Actions (`type=gha`), extrai tags semânticas/branch/SHA automaticamente e publica no **GitHub Container Registry (`ghcr.io`)**.

* **Permissões necessárias no caller:** `contents: read`, `packages: write`.

#### Inputs
| Input | Tipo | Padrão | Descrição |
| --- | --- | --- | --- |
| `image-name` | `string` | `""` *(usa `github.repository` em minúsculas)* | Nome da imagem sem o prefixo `ghcr.io/` |
| `context` | `string` | `"."` | Contexto de build Docker |
| `dockerfile` | `string` | `"./Dockerfile"` | Caminho do Dockerfile |
| `platforms` | `string` | `"linux/amd64,linux/arm64"` | Arquiteturas alvo separadas por vírgula |
| `push` | `boolean` | `true` | Envia a imagem ao registro (`false` para validação em PRs) |
| `extra-tags` | `string` | `""` | Regras extras para `docker/metadata-action` |
| `build-args` | `string` | `""` | Build args no formato `KEY=VALUE` (um por linha) |

#### Secrets
| Secret | Obrigatório | Descrição |
| --- | --- | --- |
| `REGISTRY_TOKEN` | Não | Token opcional para o GHCR (fallback `GITHUB_TOKEN`) |

#### Outputs
| Output | Descrição |
| --- | --- |
| `digest` | Digest SHA256 da imagem publicada |
| `tags` | Lista de tags geradas |

---

### 7. Publicação NPM (`npm-publish.yml`)

Instala dependências, executa testes e build configuráveis e publica o pacote no registro oficial do NPM com suporte a `provenance` e `dry-run`.

* **Permissões necessárias no caller:** `contents: read`, `id-token: write`.
* **Nota sobre encadeamento com `semantic-release`:** releases criadas pelo `GITHUB_TOKEN` padrão não disparam outro workflow via `on: release` (proteção anti-recursão do GitHub Actions). Para publicar no NPM automaticamente após o `semantic-release`, encadeie o job no mesmo workflow usando `needs: release` ou forneça `RELEASE_TOKEN` (PAT/GitHub App) ao `semantic-release`.

#### Inputs
| Input | Tipo | Padrão | Descrição |
| --- | --- | --- | --- |
| `node-version` | `string` | `"22"` | Versão do Node.js |
| `install-command` | `string` | `"npm ci"` | Comando de instalação |
| `test-command` | `string` | `"npm test"` | Comando de testes (vazio para pular) |
| `build-command` | `string` | `"npm run build"` | Comando de build (vazio para pular) |
| `access` | `string` | `"public"` | Visibilidade do pacote (`public` ou `restricted`) |
| `dist-tag` | `string` | `"latest"` | Tag de distribuição NPM (`latest`, `next`, `beta`, etc.) |
| `provenance` | `boolean` | `true` | Gera atestação de proveniência NPM (requer repo público e `id-token: write`) |
| `dry-run` | `boolean` | `false` | Valida o empacotamento com `--dry-run` sem publicar |
| `working-directory` | `string` | `"."` | Diretório contendo o `package.json` |

#### Secrets
| Secret | Obrigatório | Descrição |
| --- | --- | --- |
| `NPM_TOKEN` | Sim | Token de automação do NPM com permissão de publicação |

---

## Validação local

Para validar sintaxe YAML, contratos `workflow_call`, consistência entre `starters/callers/` e `.github/workflows/`, permissões e boas práticas de segurança:

```bash
npm ci --include=dev
npm test
```
