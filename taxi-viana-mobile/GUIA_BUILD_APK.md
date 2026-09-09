# Guia de Build e Operação — Taxi Viana

---

## 1. Identidade da aplicação (já configurada)

| Item | Valor |
| --- | --- |
| Nome | `Taxi Viana` |
| Package Android | `com.taxiviana.mobile` |
| Bundle ID iOS | `com.taxiviana.mobile` |
| Versão | `1.4.1` (`versionCode` 6) |
| Ícone | `assets/images/app-icon.png` (1024×1024, quadrado) |

> Sempre que publicares uma versão nova, incrementa `android.versionCode` em `app.json`.

---

## 2. Configuração do Firebase

**Não é preciso configurar nada para compilar.** A configuração do projeto
`taxi-viana-v3-novo` está embebida no build, em `app.config.js` → `extra.firebase`,
e o APK liga-se sempre à base de dados certa.

> A `apiKey` do Firebase Web é um identificador público, não um segredo — quem
> protege os dados são as regras do Firestore (secção 4) e a autenticação.
> Isto está documentado pela Google e é a razão pela qual pode viajar no build.

### Apontar para outro projeto (staging, testes)

As variáveis de ambiente têm prioridade sobre a configuração embebida:

| Variável | Para quê |
| --- | --- |
| `EXPO_PUBLIC_FIREBASE_API_KEY` | Ligação ao Firebase |
| `EXPO_PUBLIC_FIREBASE_AUTH_DOMAIN` | Autenticação |
| `EXPO_PUBLIC_FIREBASE_PROJECT_ID` | Base de dados |
| `EXPO_PUBLIC_FIREBASE_STORAGE_BUCKET` | Ficheiros |
| `EXPO_PUBLIC_FIREBASE_MESSAGING_SENDER_ID` | Mensagens |
| `EXPO_PUBLIC_FIREBASE_APP_ID` | Identificação da app |
| `EAS_PROJECT_ID` | Só para notificações push |

Localmente basta preencher o `.env`. Para o EAS Build (onde o `.env` não chega,
por estar no `.gitignore`):

```bash
npx eas login
node scripts/setup_eas_env.mjs            # pré-visualiza
node scripts/setup_eas_env.mjs --apply    # regista no EAS
```

Se alguma vez faltar configuração, a app arranca num **ecrã de diagnóstico** que
lista exatamente o que falta, em vez de falhar em silêncio.

---

## 3. Gerar o APK

```bash
npm install
npx eas login              # apenas na primeira vez
npx eas build:configure    # apenas na primeira vez

npm run build:apk          # APK instalável (perfil "preview")
npm run build:aab          # AAB para a Play Store (perfil "production")
```

| Perfil | Formato | Uso |
| --- | --- | --- |
| `development` | APK | Development build com dev-client |
| `preview` | APK | Testes internos / instalação direta |
| `production-apk` | APK | Versão final fora da Play Store |
| `production` | AAB | Publicação na Google Play |

---

## 4. Firestore — regras e índices

```bash
firebase deploy --only firestore:rules,firestore:indexes
```

### Modelo de permissões

As regras (`firestore.rules`) **não têm regra global de fallback**: tudo o que não
estiver declarado é negado. O papel de cada utilizador vem de `users/{uid}.tipo`.

| Área | Passageiro | Motorista / Cobrador | Gestor |
| --- | --- | --- | --- |
| Catálogo (viaturas, rotas, paragens) | ler | ler | ler + escrever |
| Chamadas e viagens | criar/ver **só as suas** | ver as em espera e operar | tudo |
| Caixa e pagamentos | — | só os seus | tudo |
| Ocorrências | as suas | as suas | tudo + resolver |
| Auditoria (`trip_events`, `audit_logs`) | criar | criar | ler |
| Perfil próprio | editar nome/telefone | idem | editar tudo |
| **Alterar o próprio `tipo`/`status`** | **negado** | **negado** | permitido |
| **Criar / promover a Gestor** | **negado** | **negado** | permitido |

O arranque do sistema depende do e-mail `admin@taxiviana.com`, reconhecido pelas
regras como Gestor — é o que permite criar o primeiro perfil de gestão.

### Testes automáticos das regras

As regras têm uma suite de testes que corre contra o emulador do Firestore:

```bash
npm run test:rules   # 92 testes das regras de segurança
```

São **92 testes**: 60 fluxos legítimos que têm de funcionar (o passageiro cria a
chamada, o motorista aceita, o cobrador fecha a caixa, o Gestor aprova contas e
cria outro Gestor…) e 32 tentativas de abuso que têm de ser negadas (promover-se
a gestor, um motorista criar uma conta de gestor, um cobrador aprovar contas,
ler a caixa de outro cobrador, listar ocorrências ou chamadas alheias…).

O emulador precisa de **Java 21**. Nesta máquina está em
`C:\Program Files\Eclipse Adoptium\jdk-21.0.3.9-hotspot`; se o `java` do PATH
for outra versão, define primeiro:

```bash
export JAVA_HOME="/c/Program Files/Eclipse Adoptium/jdk-21.0.3.9-hotspot"
export PATH="$JAVA_HOME/bin:$PATH"
```

Sempre que mexeres nas regras: corre `npm run test:rules` **antes** de publicar.
Se acrescentares uma coleção nova à app, tens de a declarar em `firestore.rules`
— não existe regra global de fallback, tudo o que não está declarado é negado.

---

## 5. Verificações antes de publicar

```bash
npm run typecheck   # TypeScript sem erros
npm run lint        # ESLint sem erros
npm run doctor      # 18/18 verificações do Expo
npm run test:rules  # 92/92 testes das regras de segurança
npx expo export --platform android
```

---

## 6. Primeiro acesso e configuração inicial

### Conta de Gestor (já criada)

| Campo | Valor |
| --- | --- |
| E-mail | `admin@taxiviana.com` |
| Perfil | Gestor (`users/admin_gestor_viana`, `tipo: gestor`, `status: ativo`) |
| Senha | entregue em separado — **troca-a no primeiro acesso** |

Para trocar a senha: entra na app → ícone 👤 → **Definições do Perfil** →
🔑 Alterar Senha de Acesso.

> O e-mail `admin@taxiviana.com` é reconhecido pelas regras do Firestore como
> Gestor. É esse o mecanismo de arranque do sistema; qualquer outro gestor passa
> a ser criado por este, em Gestão de Utilizadores.

### Passos seguintes

Depois do primeiro login como Gestor:

1. **Viaturas & Tripulação** → registar as viaturas da frota.
2. **Gestão de Utilizadores** → criar motoristas e cobradores, ou **aprovar** quem
   se registou sozinho. Ao aprovar um motorista que submeteu dados de viatura, a
   viatura é criada e ligada automaticamente.
3. **Viaturas & Tripulação → Gerir Tripulação** → associar motorista **e** cobrador a
   cada viatura. Este passo é essencial: é o que liga a viagem ao painel do cobrador.
4. **Rotas e Tarifas Fixas** / **Terminais & Paragens** → as rotas e paragens
   oficiais de Viana são semeadas na primeira abertura pelo Gestor e podem ser
   editadas. Só o Gestor as pode criar; os restantes perfis leem-nas.

---

## 7. Notas de arquitetura

- **Escolha por paragens, não por mapa.** O passageiro seleciona paragens em
  listas pesquisáveis, como num táxi de lotação — o mapa é só para *visualizar*
  quem está online, nunca para escolher o destino.
- **Mapas gratuitos.** OpenStreetMap + Leaflet numa WebView, sem chave de API e
  sem SDK do Google Maps (ver secção 9).
- **Sem login Google.** Autenticação exclusivamente por e-mail/senha, com
  persistência de sessão em `AsyncStorage`.
- **Emergências.** Existe uma única via (`sendEmergencyAlert`) que escreve em
  `emergencies`, `ocorrencias` (para o Gestor ver) e `audit_logs`.

---

## 8. Estado atual do ambiente

| Item | Estado |
| --- | --- |
| Projeto Firebase | `taxi-viana-v3-novo` (embebido no build) |
| Regras do Firestore | publicadas · 92/92 testes a passar |
| Índices do Firestore | publicados |
| Conta de Gestor | criada e validada (login testado) |
| Frota, rotas, utilizadores | por registar pelo Gestor (passo 6) |

---

## 9. Navegação e ecrãs por perfil

Todos os ecrãs têm o mesmo cabeçalho, com **☰ menu**, ← voltar (quando aplicável),
🔔 notificações e 👤 perfil. O menu ☰ mostra apenas as opções do perfil de quem
está autenticado — o RBAC do layout raiz e as regras do Firestore garantem que
não há acesso cruzado.

| Perfil | Ecrãs |
| --- | --- |
| **Gestor** (14) | Dashboard · Mapa da Frota ao Vivo · Frota ao Vivo (lista) · Utilizadores · **Validação de Contas** · Viaturas & Tripulação · Atribuições · Rotas · Paragens · Corridas · Dia Operacional · Relatórios & SOS · **Relatórios em Excel** · Perfil |
| **Motorista** (8) | Painel do Turno · Chamadas · **Passageiros no Mapa** · Estado da Viatura · Histórico · Ocorrências · Emergência · Perfil |
| **Cobrador** (8) | Painel do Turno · Passageiros & Lotação · **Passageiros no Mapa** · Cobranças · Caixa Diária · Histórico · Ocorrências · Perfil |
| **Passageiro** (8) | Início · Pedir Táxi · **Táxis no Mapa** · Táxis Ativos · Histórico · Ocorrências / SOS · Acompanhar Viagem · Perfil |

### Mapas

Os mapas usam **OpenStreetMap + Leaflet** dentro de uma WebView
(`components/ui/LiveMap.tsx`): serviço gratuito, **sem chave de API e sem custos**.
A app não depende do SDK do Google Maps nem dos Google Play Services.

| Marcador | Significado |
| --- | --- |
| 🚖 | Táxi em serviço (posição de `active_taxis`) |
| 🧍 | Passageiro à espera (GPS da chamada, `trip_requests.passengerGps`) |
| 📍 | A tua própria posição |

Um passageiro sem GPS autorizado continua a aparecer na **lista** — a paragem
escolhida é sempre a referência oficial da chamada.

---

## 10. Gestão de utilizadores

### Validação de contas novas

Motoristas e cobradores que se registam sozinhos entram como
`pendente_aprovacao` e **não conseguem entrar na aplicação** até serem validados
em **Validação de Contas**. Ao aprovar:

- um **motorista** que submeteu dados de viatura no registo → a viatura é criada
  na frota e ligada a ele (só o Gestor tem permissão de escrita em `vehicles`);
- um **cobrador** que indicou um motorista → fica associado à viatura desse motorista.

### Criar contas a partir da aplicação

O Gestor cria contas em **Gestão de Utilizadores → + Novo**. A conta é criada
numa app Firebase secundária, para a sessão do Gestor não ser terminada.

| Situação | O que acontece |
| --- | --- |
| E-mail livre | Conta criada normalmente |
| **E-mail já existe** | A app propõe **associar o perfil** à conta existente, se a senha indicada for a dessa conta |
| Senha errada na associação | Mensagem a pedir a senha correta ou a recuperação pelo próprio |

**Só um Gestor cria outro Gestor** — imposto pelas regras do Firestore, não
apenas pela interface (testes `admin cria admin` e `motorista cria gestor`).

### Desativar em vez de eliminar

O botão da lista **desativa** a conta em vez de apagar o documento. O SDK cliente
do Firebase não consegue eliminar contas do Authentication; apagar só o documento
deixava o utilizador a conseguir entrar (sem perfil, era tratado como passageiro).
Desativar bloqueia mesmo — o `AuthContext` termina a sessão de contas inativas.

### Recuperação de senha

O Gestor nunca vê nem define senhas de terceiros. O botão **Senha** envia ao
utilizador um link de redefinição por e-mail.

---

## 11. Relatórios em Excel

Em **Relatórios em Excel** o Gestor escolhe o período — **semanal, mensal, anual
ou todo o histórico** — e exporta:

| Ficheiro | Folhas |
| --- | --- |
| Corridas | Resumo · Por Rota · Por Motorista · Corridas (detalhe) |
| Utilizadores | Resumo · Utilizadores |

Os ficheiros são `.xlsx` reais (SheetJS), gerados no telemóvel e entregues pela
folha de partilha do sistema — abrem no Excel, Google Sheets e LibreOffice.
Há também um botão **Exportar Excel** no topo da Gestão de Utilizadores.
