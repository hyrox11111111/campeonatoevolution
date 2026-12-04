// =====================================================
//  CONFIGURAÇÕES — edite somente este arquivo
// =====================================================

// 1) Cole aqui a configuração do seu projeto Firebase
//    (Console Firebase > Configurações do projeto > Seus apps > Web)
export const firebaseConfig = {
  apiKey: "AIzaSyCE2w_eCfkZvRImBzj9eSePmNekN4JK8UY",
  authDomain: "hyrox-749a6.firebaseapp.com",
  projectId: "hyrox-749a6",
  storageBucket: "hyrox-749a6.firebasestorage.app",
  messagingSenderId: "191560500597",
  appId: "1:191560500597:web:e2af1ecde64d11a7acff3c"
};

// 2) Dados do evento
export const EVENTO = {
  nome: "Campeonato",          // título grande da página
  modalidade: "",              // texto pequeno acima do título (deixe "" para esconder)
  data: "Domingo, 06/12/2026",   // ex.: "Sábado, 14/11/2026" (deixe "" para esconder)
  local: "",                   // ex.: "Box Central" (deixe "" para esconder)

  // Provas do campeonato. Cada prova com duas pontuações vira duas linhas (A e B).
  // tipo: "tempo" (menor tempo vence) | "reps" (mais repetições) | "complex" (mais complexes)
  //       "carga" (maior carga em kg) | "metros" (mais metros) | "calorias" (mais calorias)
  // Depois de mudar aqui, use o botão "Carregar provas do config.js" no painel admin.
  provas: [
    {
      id: "p1a", label: "Prova 1A", tipo: "complex", limite: "6 min (AMRAP)", visivel: true,
      descricao: "AMRAP 6' – máximo de complexes:\n2 Power Clean\n2 Hang Clean\n1 STOH (Shoulder to Overhead)"
    },
    {
      id: "p1b", label: "Prova 1B", tipo: "carga", limite: "7 min", visivel: true,
      descricao: "Começa após 2' de descanso (rest) da Parte A\nRM – 4 Clean\nEncontrar a maior carga possível para 4 repetições de Clean dentro de 7 minutos"
    },
    {
      id: "p2a", label: "Prova 2A", tipo: "metros", limite: "15 min", visivel: true,
      descricao: "Máximo de metros no remo em 15'\nTroca livre entre os integrantes"
    },
    {
      id: "p2b", label: "Prova 2B", tipo: "tempo", limite: "15 min (time cap)", visivel: true,
      descricao: "For time:\n10 cal bike\n40 wall balls\n60 m sled push (50 kg)\n40 m burpee broad jump\n20 shuffle run (sincronizado)\n40 m burpee broad jump\n60 m sled pull (40 kg)\n40 wall balls\n10 cal bike"
    },
    {
      id: "p3", label: "Prova 3", tipo: "tempo", limite: "15 min (time cap)", visivel: true,
      descricao: "For time – Trios\n2 rounds – todos sincronizados:\n15 Snatch\n15 Box Jump Over\n15 Release Push Up\n15 Front Squat\nFinalização – 1 round por atleta:\n10 Snatch\n10 Box Jump Over\n10 Front Squat"
    }
  ]
};
