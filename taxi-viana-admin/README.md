# Taxi Viana — Painel de Administração

Sistema web de administração completa do Taxi Viana. Liga-se **ao mesmo projeto
Firebase da aplicação móvel** (`taxi-viana-v3-novo`) e usa as mesmas regras de
segurança, por isso não há uma segunda base de dados nem um servidor a manter.

---

## Quem consegue entrar

O sistema tem quatro perfis: `passageiro`, `motorista`, `cobrador` e **`gestor`**.
O perfil administrativo é o **`gestor`** — é esse o valor que as `firestore.rules`
da app reconhecem (`role() == 'gestor'`), além do e-mail de arranque
`admin@taxiviana.com`.

O painel só deixa entrar contas nessas condições. Qualquer outra autentica-se com
sucesso no Firebase, mas vê o ecrã "Acesso restrito" em vez do painel.

> **Atenção ao valor exato.** Um documento com `tipo: "admin"` **não** serve: as
> regras do Firestore comparam o texto literal `"gestor"`. O painel recusa a
> entrada nesses casos e explica porquê, em vez de deixar entrar e falhar em
> todas as escritas.

Para promover alguém a gestor: **Utilizadores → Editar → Perfil: Gestor**. Para o
primeiro gestor de um projeto novo, entra com `admin@taxiviana.com` — as regras
dão-lhe privilégio de arranque para poder criar os restantes.

---

## Instalação

```bash
cd taxi-viana-admin
npm install
npm run dev        # http://localhost:5174
```

A configuração do Firebase já vem preenchida (`.env` e valores de reserva em
`src/lib/firebase.ts`). Para apontar para outro projeto — staging, testes —
copia `.env.example` para `.env` e preenche as variáveis `VITE_FIREBASE_*`.

> A `apiKey` do Firebase Web é um identificador público, não um segredo. Quem
> protege os dados são as `firestore.rules` e a autenticação.

## Publicar

```bash
npm run build      # gera dist/
```

O `dist/` é estático e usa caminhos relativos, por isso funciona em qualquer sítio:

| Destino | Como |
|---|---|
| **XAMPP / Apache** | Copia `dist/` para `C:\xampp\htdocs\admin` e abre `http://localhost/admin/` |
| **Firebase Hosting** | `firebase deploy --only hosting` com `"public": "taxi-viana-admin/dist"` |
| **Qualquer servidor estático** | Serve a pasta `dist/` tal como está |

As rotas usam `#/` (hash), o que evita ter de configurar reescritas no servidor:
recarregar `#/utilizadores` funciona sem `.htaccess` nem regras de rewrite.

---

## O que o painel faz

### Ecrãs dedicados

| Ecrã | O que resolve |
|---|---|
| **Painel** | Operação do dia em tempo real: viagens, receita, chamadas em espera, alertas. |
| **Utilizadores** | CRUD completo de contas: criar (Auth + perfil), editar, mudar perfil, bloquear, reativar, eliminar perfil, exportar. |
| **Aprovações** | Validar contas registadas na app. Aprovar um motorista cria a viatura que ele submeteu. |
| **Tempo real** | Táxis em serviço, presença online e chamadas pendentes, com posição no mapa. |
| **Relatórios** | Receita, despesas, desempenho por motorista, ligações mais procuradas, por período. |

### CRUD genérico (19 coleções)

Cada coleção do Firestore é descrita em [`src/lib/schemas.ts`](src/lib/schemas.ts)
e o mesmo motor ([`src/pages/CollectionPage.tsx`](src/pages/CollectionPage.tsx))
desenha o ecrã: listagem com pesquisa, criação, edição, eliminação individual e em
massa, detalhe do documento em bruto e exportação CSV/JSON.

- **Operação** — dias operacionais, escalas, turnos, chamadas, viagens, avaliações
- **Frota & Rede** — viaturas, paragens, rotas fixas, paragens por rota
- **Financeiro** — pagamentos, caixas, despesas, códigos de pagamento
- **Segurança** — ocorrências, emergências, inspeções, eventos de viagem, auditoria
- **Sistema** — empresas, definições, categorias, notificações, posições GPS

**Acrescentar uma coleção ao painel** é acrescentar uma entrada a `schemas.ts` —
não é preciso escrever um ecrã.

---

## Interface

**Sem emojis.** Todos os símbolos são SVG traçado (`src/components/Icon.tsx`) com
`stroke="currentColor"`: herdam a cor do texto, alinham-se de forma previsível e
mantêm-se iguais em Windows, macOS e Android — ao contrário dos emojis, que cada
sistema desenha à sua maneira. Os botões de exportação levam o ícone de ficheiro
na cor convencional do formato: verde para CSV, âmbar para JSON.

**Menu lateral.** Em ecrã largo o botão RECOLHE a barra para uma faixa de ícones
e o conteúdo ganha o espaço; em ecrã estreito vira gaveta sobreposta com fundo
escurecido, que fecha ao navegar ou ao clicar fora. As 19 coleções estão
agrupadas em secções recolhíveis — o grupo da página atual abre-se sozinho, e a
preferência de cada um fica guardada no navegador.

**Marca.** O logótipo é o mesmo ficheiro da app móvel
(`assets/images/Logo_TaxiViana.png` e `app-icon.png`), copiado para `public/`.

## Decisões que vale a pena conhecer

**Criar utilizadores não expulsa o gestor.** O SDK Web autentica automaticamente a
conta acabada de criar. Por isso a criação corre numa instância Firebase
secundária e isolada, destruída no fim (`withSecondaryApp` em `src/lib/firebase.ts`)
— exatamente a mesma solução da app móvel.

**"Bloquear" não é o mesmo que "Eliminar".** O SDK cliente **não consegue** apagar
contas do Firebase Authentication (só o Admin SDK, no servidor). Apagar apenas o
documento `users/{uid}` deixaria a conta a conseguir autenticar-se e, sem perfil, a
app recriá-la-ia como passageiro. Quem bloqueia o acesso é `status: "inativo"` — o
`AuthContext` da app termina a sessão dessas contas. O painel diz isto no diálogo.

**"Associar conta existente"** resolve o caso da conta que existe no Authentication
mas ficou sem documento em `users`: consegue entrar, mas é invisível para a gestão.
Precisa da senha atual porque o SDK cliente não consulta o Authentication por e-mail.

**Tripulação e viatura ligam-se nos dois sentidos.** Atribuir um motorista a uma
viatura escreve em `vehicles` **e** em `users` — sem o segundo lado, a app do
motorista não encontraria a viatura do turno.

**Uma subscrição por coleção, partilhada.** Todos os ecrãs leem do mesmo store
(`src/lib/store.tsx`), que mantém um único `onSnapshot` por coleção. Antes, o
painel e a barra lateral escutavam ambos `users` — duas ligações e dois instantes
diferentes de verdade. Agora o que chega do Firestore é escrito uma vez e todos os
ecrãs que o usam voltam a desenhar no mesmo instante. Os dados ficam em cache
durante a sessão, por isso voltar a um ecrã já visitado é imediato.

**Arranque instantâneo.** Ao recarregar a página havia duas esperas em série antes
de aparecer seja o que for: o Firebase restaurar a sessão e o Firestore devolver o
perfil. A última sessão validada fica guardada no navegador, o painel desenha-se
já com ela e a verificação real corre em paralelo — se a desmentir (conta
despromovida, bloqueada, sessão expirada), o acesso cai nesse instante. Nada de
sensível vem da cache: quem autoriza cada leitura continua a ser o Firestore, com
o token real.

**Identificadores nunca aparecem em bruto.** As colunas e cartões que referem
outro documento mostram o NOME, resolvido em tempo real
(`src/lib/relations.ts`). A ordem de recurso é sempre nome atual → cópia gravada
no registo → identificador, para que um motorista eliminado continue a aparecer
pelo nome que tinha.

**Alterações propagam-se.** O Firestore não tem chaves estrangeiras: uma viatura
guarda o `motoristaId` e uma cópia do nome. Mudar o nome de um motorista reescreve
essa cópia em todas as viaturas, escalas e paragens de rota onde apareça, numa só
escrita em lote — e o painel diz quantos registos sincronizou. Os registos
históricos (`trips`, `payments`, `trip_events`) ficam de fora de propósito: uma
viagem concluída é o relato do que aconteceu naquele dia, e reescrever-lhe o nome
do motorista falsificaria o histórico. Aí o ecrã mostra o nome atual, mas o
documento guarda o que foi gravado.

**Agregações no cliente.** Os relatórios somam em memória em vez de usarem funções
na nuvem ou índices dedicados — o volume de uma frota municipal cabe folgadamente,
e evita infraestrutura extra.

**Auditoria automática.** Cada criação, alteração e eliminação feita no painel
grava um documento em `audit_logs` com o autor, a ação e `origem: "painel_web"`.

---

## Regras do Firestore

**Não é preciso alterar nada.** Todas as coleções que o painel lê e escreve já
estão declaradas em `taxi-viana-mobile/firestore.rules` com permissão total para o
gestor. Se acrescentares uma coleção nova a `schemas.ts`, tens de a declarar
também nessas regras — não há regra global de fallback e tudo o que não está
declarado é negado.

Para publicar as regras:

```bash
cd ../taxi-viana-mobile
firebase deploy --only firestore:rules
```

---

## Estrutura

```
src/
  lib/
    firebase.ts        ligação ao projeto + instância secundária isolada
    auth.tsx           sessão e restrição de acesso ao perfil gestor
    db.ts              leitura/escrita no Firestore, lotes e auditoria
    users.service.ts   criar, aprovar, bloquear contas e ligar tripulação
    schemas.ts         descrição declarativa das 19 coleções (ponto de extensão)
    relations.ts       ligações entre coleções: nomes resolvidos e propagação
    store.tsx          subscrição partilhada em tempo real + pesquisa
    format.ts          Kwanzas, datas, CSV/JSON
  components/          layout, tabela, formulários, modais, avisos
    Icon.tsx           conjunto de ícones SVG (substitui emojis)
    RefName.tsx        nome de um documento referido, em tempo real
  pages/               Painel, Utilizadores, Aprovações, Tempo real, Relatórios, CRUD
```
