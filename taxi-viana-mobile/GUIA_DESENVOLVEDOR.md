# 📘 Guia de Formação & Configuração do Desenvolvedor — Taxi Viana v3

Este documento foi elaborado para orientar qualquer novo desenvolvedor ou colaborador que venha a assumir a manutenção e evolução do projeto **Taxi Viana v3**.

---

## 📚 1. O que estudar para compreender 100% o sistema

Para dominar a arquitetura e a lógica deste aplicativo, é essencial estudar as seguintes linguagens, conceitos e ferramentas:

### A. Linguagens & Fundamentos
- **TypeScript:** Tipagem estrita (`interface`, `type`, generics), tratamento de exceções e assincronia (`async/await`, Promises).
- **React (Hooks & Context API):** `useState`, `useEffect`, `useCallback`, `useContext` para gestão do estado global da sessão (`AuthContext`, `LocationContext`).

### B. Frameworks & Plataforma Mobile
- **React Native:** Componentes nativos, estilização com `StyleSheet`, layout Flexbox e responsividade mobile.
- **Expo (SDK 54):** Ecossistema Expo, builds nativas, geolocalização (`expo-location`) e autenticação social (`expo-auth-session`).
- **Expo Router (File-based Routing):** Sistema de rotas por ficheiros e pastas com navegação por papéis (*roles*):
  - `/(auth)` ➔ Autenticação (Login / Registo / Recuperação de Senha)
  - `/(passenger)` ➔ Painel do Passageiro & Solicitação de Corridas Fixas
  - `/(motorista)` ➔ Painel do Motorista & GPS em Tempo Real
  - `/(cobrador)` ➔ Painel do Cobrador & Registo de Incidente
  - `/(gestor)` ➔ Painel de Administração & Gestão de Tarifas de Viana

### C. Backend Cloud & Segurança
- **Firebase Auth:** Autenticação por E-mail/Senha e Provedor Google OAuth 2.0.
- **Cloud Firestore:** Base de dados NoSQL em tempo real (`doc`, `collection`, `onSnapshot`, `setDoc`, `updateDoc`).
- **Firestore Security Rules:** Regras de segurança baseadas no campo `tipo` do utilizador (`users/{uid}`).

---

## 📺 2. Cursos & Vídeo-Aulas Recomendadas em PORTUGUÊS (YouTube)

Todas as vídeo-aulas indicadas abaixo são **100% em Português** e gratuitas no YouTube:

1. **Curso Completo de TypeScript em Português:**
   - *Canal:* Sujeito Programador / Matheus Battisti
   - 🔗 [Assistir Curso de TypeScript em Português no YouTube](https://www.youtube.com/watch?v=0mYq5LyFQxc)
2. **React Native com Expo Router em Português:**
   - *Canal:* Sujeito Programador / Rocketseat
   - 🔗 [Assistir Aulas de React Native + Expo Router em Português](https://www.youtube.com/results?search_query=react+native+expo+router+curso+completo+em+portugues)
3. **Firebase Auth & Firestore em Tempo Real para React Native em Português:**
   - *Canal:* Sujeito Programador / Dev Samurai
   - 🔗 [Assistir Aulas de Firebase Firestore React Native em Português](https://www.youtube.com/results?search_query=react+native+firebase+firestore+onSnapshot+em+portugues)
4. **Arquitetura & Organização de Projetos React Native em Português:**
   - *Canal:* Rocketseat
   - 🔗 [Assistir Aulas de Arquitetura React Native em Português](https://www.youtube.com/results?search_query=arquitetura+react+native+em+portugues)

---

## 💻 3. Requisitos para Instalação no Computador

Antes de rodar a aplicação, instala os seguintes programas no teu PC:

1. **Node.js (Versão 20 LTS ou superior):**
   - Download oficial: [nodejs.org](https://nodejs.org/)
   - *Verificar no terminal:* `node -v` e `npm -v`
2. **Git:**
   - Download oficial: [git-scm.com](https://git-scm.com/)
3. **Visual Studio Code (VS Code):**
   - Download oficial: [code.visualstudio.com](https://code.visualstudio.com/)
   - **Extensões Recomendadas:**
     - *Expo Tools*
     - *ES7+ React/Redux/React-Native snippets*
     - *ESLint*
     - *Prettier - Code formatter*
4. **Para Testar a Aplicação:**
   - **Dispositivo Físico:** Instala a aplicação **Expo Go** no telemóvel (Android ou iOS).
   - **Emulador PC:** Instala o **Android Studio** para criar um dispositivo virtual Android.

---

## 🚀 4. Passo a Passo para Executar o Projeto Localmente

### Passo 1: Abrir o projeto no VS Code
Abre a pasta `taxi-viana-mobile` no VS Code.

### Passo 2: Criar o ficheiro `.env`
Na raiz do projeto (`taxi-viana-mobile/`), cria o ficheiro `.env` com a seguinte configuração:

```env
EXPO_PUBLIC_FIREBASE_API_KEY=AIzaSyBMig19ccIyuKaoFS7XOduCEnNppVKDRMM
EXPO_PUBLIC_FIREBASE_AUTH_DOMAIN=taxi-viana-c6a72.firebaseapp.com
EXPO_PUBLIC_FIREBASE_PROJECT_ID=taxi-viana-c6a72
EXPO_PUBLIC_FIREBASE_STORAGE_BUCKET=taxi-viana-c6a72.firebasestorage.app
EXPO_PUBLIC_FIREBASE_MESSAGING_SENDER_ID=282323825698
EXPO_PUBLIC_FIREBASE_APP_ID=1:282323825698:web:6e8942dea32c85b2c5867b
EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID=422594236682-21bblbqcmih21s3cl5faveh0cm7h00m5.apps.googleusercontent.com
```

### Passo 3: Instalar as dependências
Abre o terminal integrado do VS Code (`Ctrl + ~`) e executa:
```bash
npm install
```

### Passo 4: Validar se a compilação está 100% limpa
```bash
npx tsc --noEmit
```

### Passo 5: Iniciar o servidor Expo
```bash
npx expo start
```

### Passo 6: Visualizar a aplicação
- **No Telemóvel:** Abre o **Expo Go** e escaneia o QR Code do terminal.
- **No Emulador Android:** Pressiona a tecla `a` no terminal.
- **Na Web:** Pressiona a tecla `w` no terminal.
