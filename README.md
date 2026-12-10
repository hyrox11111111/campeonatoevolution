# Cross Evolution · Sistema (versão funcional - fase 1)

Funciona de verdade: login, perfis (aluno/coach/admin), grade, limite de alunos por horário (padrão 12),
agendamento, check-in até 30 min antes, lista de espera automática e painel ao vivo de quem está no check-in.

## 1. Criar o projeto no Firebase
1. https://console.firebase.google.com > Adicionar projeto.
2. Build > Authentication > Começar > ative **E-mail/senha**.
3. Build > Firestore Database > Criar banco de dados (modo produção, região southamerica-east1).
4. Configurações do projeto (engrenagem) > Seus apps > ícone **</>** (Web) > registre o app > copie o `firebaseConfig`.
5. Cole os valores em `public/firebase-config.js`.
6. Coloque o ID do projeto em `.firebaserc`.

## 2. Publicar
```
npm install -g firebase-tools
firebase login
firebase deploy
```
(`firebase deploy` publica o site E as regras de segurança do Firestore.)
Link final: https://SEU-PROJETO.web.app

## 3. Primeiro acesso
1. Abra o site, clique em **Criar conta de aluno** e cadastre você.
2. No Firebase Console > Firestore > coleção `users` > seu documento > mude o campo `role` para `admin`.
3. Recarregue o site. Vá em **Grade e regras** > **Carregar grade Cross Evolution**.
4. Ajuste limite padrão (12) e prazo de check-in (30 min) se quiser; cada horário aceita limite próprio.
5. Alunos criam a conta deles; em **Alunos** você define plano, ciclo e perfil (coach/admin).

## GitHub
Suba a pasta inteira (veja o passo a passo da versão anterior): New repository > upload dos arquivos, ou `git init / add / commit / push`.
NÃO existe segredo no código: a config web do Firebase é pública por design; a segurança está em `firestore.rules`.

## Limitações desta fase
- Limite de vagas e prazo de check-in são validados no app; para blindar 100% (alguém mexendo no navegador) a próxima fase usa Cloud Functions (plano Blaze).
- Ainda não incluso: financeiro/cobrança PIX, contratos, WOD/PRs, aniversários e WhatsApp automático, NPS, loja, comissões.
