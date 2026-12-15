# Cross Evolution Gestão

MVP inicial de gestão para um box de CrossFit: painel administrativo, professores e área do aluno, agenda, reservas, planos, financeiro e WODs.

## 1. Instalação
```bash
npm install
cp .env.example .env
npm run dev
```

## 2. Firebase
1. Crie um projeto em https://console.firebase.google.com/
2. Ative Authentication > Email/Password.
3. Crie o Firestore Database.
4. Copie as credenciais do app Web para `.env`.
5. Publique as regras: `firebase deploy --only firestore:rules`.

## 3. Primeiro administrador
Cadastre um usuário pela tela de cadastro. No Firestore, abra `users/{UID}` e altere `role` para `admin`. Os papéis disponíveis são `admin`, `coach` e `student`.

## 4. Publicar
```bash
npm run build
npm install -g firebase-tools
firebase login
firebase init hosting
firebase deploy
```
Use a pasta `dist` como diretório público e configure rewrite para `index.html`.

## 5. Pagamentos
O sistema já permite registrar cobranças e controlar status/forma (Pix ou cartão) manualmente. Para cobrar de verdade e confirmar automaticamente, será necessário escolher e integrar um gateway (ex.: Mercado Pago ou Asaas), configurar credenciais no backend/Cloud Functions e validar webhooks. Nunca coloque chave secreta no frontend.

## Segurança
Revise as regras e os fluxos de autorização antes de usar com dados reais. O cadastro inicial de usuários cria perfil de aluno; somente um administrador pode promover professores ou outros administradores.
