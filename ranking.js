import { EVENTO } from "./config.js";

// ---------- Tipos de prova ----------
export const TIPOS = {
  tempo:    { nome: "Tempo",       dica: "menor tempo vence", placeholder: "mm:ss ou CAP+reps" },
  reps:     { nome: "Repetições",  dica: "maior número de repetições vence", placeholder: "reps" },
  complex:  { nome: "Complexes",   dica: "maior número de complexes vence", placeholder: "complexes" },
  carga:    { nome: "Carga (kg)",  dica: "maior carga vence", placeholder: "kg" },
  metros:   { nome: "Metros",      dica: "maior distância em metros vence", placeholder: "metros" },
  calorias: { nome: "Calorias",    dica: "ergômetro: maior quantidade de calorias vence", placeholder: "calorias" }
};

// Unidade mostrada depois do resultado no ranking
const UNIDADE = { reps: "reps", complex: "complexes", carga: "kg", metros: "m", calorias: "cal" };

export function provasPadrao() {
  return EVENTO.provas.map((p) => ({ ...p }));
}

export function normalizarProvas(lista) {
  if (!Array.isArray(lista) || lista.length === 0) lista = provasPadrao();
  return lista
    .filter((p) => p && p.id)
    .map((p) => ({
      id: String(p.id),
      label: String(p.label || p.id),
      tipo: TIPOS[p.tipo] ? p.tipo : "tempo",
      descricao: String(p.descricao || ""),   // movimentos, um por linha
      limite: String(p.limite || ""),         // ex.: "15 min"
      visivel: p.visivel === true,            // aparece na página Provas?
      publicada: p.publicada === true,        // resultado já conta no ranking público?
      publicadaEm: Number(p.publicadaEm) || 0 // quando foi publicada (para as setas ▲▼)
    }));
}

// Provas cujo resultado já foi publicado no ranking do site
export function provasPublicadas(provas) {
  return provas.filter((p) => p.publicada);
}

// A prova publicada mais recentemente (entre as que têm resultado)
export function ultimaPublicada(lancadas) {
  if (!lancadas.length) return null;
  return lancadas.reduce((a, b) => (b.publicadaEm >= a.publicadaEm ? b : a));
}

// ---------- Pontuação ----------
// modo "auto": os pontos vêm da colocação em cada prova (1º = "primeiro", cada posição seguinte perde "passo").
// modo "manual": só valem os pontos digitados. Em qualquer modo, ponto digitado à mão tem prioridade.
export const PONTUACAO_PADRAO = { modo: "auto", primeiro: 100, passo: 1 };

export function normalizarPontuacao(p) {
  const ok = (x, padrao) => (typeof x === "number" && Number.isFinite(x) && x >= 0 ? x : padrao);
  return {
    modo: p && p.modo === "manual" ? "manual" : "auto",
    primeiro: ok(p && p.primeiro, PONTUACAO_PADRAO.primeiro),
    passo: ok(p && p.passo, PONTUACAO_PADRAO.passo)
  };
}

export function pontosPorColocacao(pos, pont) {
  return Math.max(0, Math.round((pont.primeiro - (pos - 1) * pont.passo) * 100) / 100);
}

// ---------- Números ----------
export const arred = (n) => Math.round(n * 100) / 100;

export const fmt = (n) =>
  arred(n).toLocaleString("pt-BR", { maximumFractionDigits: 2 });

// Aceita "87,5", "87.5", "-3", "10"
export function lerNumero(txt) {
  const t = String(txt).trim().replace(/\s/g, "").replace(",", ".");
  if (!/^-?(\d+\.?\d*|\.\d+)$/.test(t)) return NaN;
  return Number(t);
}

// ---------- Time cap ----------
// Equipe que estourou o time cap é gravada como CAP_BASE + reps que faltaram.
// Assim ela fica sempre depois de quem terminou, e entre as que estouraram
// fica na frente quem deixou menos reps para trás. "CAP" sozinho = CAP+0.
export const CAP_BASE = 1e6;
export const ehCap = (v) => Number.isFinite(v) && v >= CAP_BASE;

// Time cap da prova, em segundos, lido do campo "Tempo limite"
// ("15 min", "15 min (time cap)", "15'", "15:00"). Sem número = NaN (sem checagem).
export function capDaProva(p) {
  const t = String((p && p.limite) || "");
  let m = t.match(/(\d+):(\d{2})/);
  if (m) return Number(m[1]) * 60 + Number(m[2]);
  m = t.match(/(\d+(?:[.,]\d+)?)\s*(?:min|'|’|′)/i);
  if (m) return Math.round(Number(m[1].replace(",", ".")) * 60);
  return NaN;
}

// Aceita "12:34", "1:02:03", "12:34,5" e, se estourou o cap, "CAP+12" / "CAP 12" / "CAP".
// Número solto ("12") é recusado, para não virar 12 segundos por engano.
export function lerTempo(txt) {
  const t = String(txt).trim().replace(/\s/g, "").replace(",", ".");
  if (t === "") return NaN;

  const cap = t.toUpperCase().match(/^CAP\+?(\d+)?$/);
  if (cap) return CAP_BASE + Number(cap[1] || 0);

  const partes = t.split(":");
  if (partes.length < 2 || partes.length > 3) return NaN;
  let total = 0;
  for (let i = 0; i < partes.length; i++) {
    const primeira = i === 0;
    const ultima = i === partes.length - 1;
    const padrao = primeira ? /^\d+$/ : ultima ? /^\d{1,2}(\.\d+)?$/ : /^\d{1,2}$/;
    if (!padrao.test(partes[i])) return NaN;
    const v = Number(partes[i]);
    if (!primeira && v >= 60) return NaN; // segundos (e minutos, em h:mm:ss) vão até 59
    total = total * 60 + v;
  }
  return total;
}

export function fmtTempo(seg) {
  if (!Number.isFinite(seg)) return "";
  if (ehCap(seg)) {
    const r = arred(seg - CAP_BASE);
    return r > 0 ? `CAP +${fmt(r)} reps` : "CAP";
  }
  seg = arred(seg);
  const h = Math.floor(seg / 3600);
  const m = Math.floor((seg % 3600) / 60);
  const s = arred(seg - h * 3600 - m * 60);
  let sStr = String(s);
  if (s < 10) sStr = "0" + sStr;
  return h > 0 ? `${h}:${String(m).padStart(2, "0")}:${sStr}` : `${m}:${sStr}`;
}

export function lerResultado(tipo, txt) {
  return tipo === "tempo" ? lerTempo(txt) : lerNumero(txt);
}

// Texto para mostrar no ranking
export function fmtResultado(tipo, v) {
  if (!Number.isFinite(v)) return "";
  if (tipo === "tempo") return fmtTempo(v);
  const u = tipo === "complex" && v === 1 ? "complex" : UNIDADE[tipo] || "";
  return `${fmt(v)} ${u}`.trim();
}

// Texto para preencher o campo de edição
export function paraCampo(tipo, v) {
  if (!Number.isFinite(v)) return "";
  if (tipo === "tempo" && ehCap(v)) {
    const r = arred(v - CAP_BASE);
    return r > 0 ? `CAP+${String(r).replace(".", ",")}` : "CAP";
  }
  if (tipo === "tempo") return fmtTempo(v);
  return String(v).replace(".", ",");
}

// ---------- Ranking ----------
const num = (x) => Number.isFinite(x);

// Colocação em uma prova, pelo resultado: tempo = menor primeiro; os demais tipos = maior primeiro
export function colocacoes(atletas, prova) {
  const com = atletas.filter((a) => num((a.resultados || {})[prova.id]));
  const crescente = prova.tipo === "tempo";
  com.sort((x, y) =>
    crescente
      ? x.resultados[prova.id] - y.resultados[prova.id]
      : y.resultados[prova.id] - x.resultados[prova.id]
  );
  const mapa = new Map();
  let pos = 0, anterior = null;
  com.forEach((a, i) => {
    const v = a.resultados[prova.id];
    if (v !== anterior) { pos = i + 1; anterior = v; }
    mapa.set(a.id, pos);
  });
  return mapa;
}

export function totalDe(atleta, provas) {
  const p = atleta.pontos || {};
  return arred(provas.reduce((soma, pr) => soma + (num(p[pr.id]) ? p[pr.id] : 0), 0));
}

// Provas que já têm algum resultado lançado
export function provasLancadas(atletas, provas) {
  return provas.filter((pr) => atletas.some((a) => num((a.resultados || {})[pr.id])));
}

// Ranking 100% automático, só pelo resultado de cada prova:
// em cada prova a equipe é colocada pelo resultado (tempo: menor vence; reps e calorias: maior vence)
// e recebe pontos pela colocação: 1º = 100, 2º = 99, 3º = 98... (empate divide a mesma colocação).
// A soma dos pontos das provas ordena o ranking. Em caso de empate nos pontos, vale o desempate:
// quem foi melhor na prova escolhida como desempate (se houver) fica na frente.
export function classificar(atletas, provas, desempate) {
  const pont = PONTUACAO_PADRAO;
  const prova_dsp = provas.some((p) => p.id === desempate) ? desempate : "";
  const mapas = {};
  provas.forEach((p) => { mapas[p.id] = colocacoes(atletas, p); });

  const lista = atletas.map((a) => {
    const colocacao = Object.fromEntries(provas.map((p) => [p.id, mapas[p.id].get(a.id)]));
    const pontosEf = {};
    let total = 0;
    provas.forEach((p) => {
      if (colocacao[p.id]) {
        const v = pontosPorColocacao(colocacao[p.id], pont);
        pontosEf[p.id] = v;
        total += v;
      }
    });
    return {
      ...a,
      total: arred(total),
      pontosEf,
      colocacao,
      // pontos na prova de desempate (quem não fez essa prova fica atrás)
      pd: prova_dsp && num(pontosEf[prova_dsp]) ? pontosEf[prova_dsp] : -1,
      temResultado: provas.some((p) => num((a.resultados || {})[p.id]))
    };
  });

  lista.sort(
    (x, y) =>
      Number(y.temResultado) - Number(x.temResultado) ||
      y.total - x.total ||
      y.pd - x.pd ||
      String(x.nome).localeCompare(String(y.nome), "pt-BR")
  );

  // Mesma colocação só se empatar nos pontos E no desempate
  let rank = 0, anteriorTotal = null, anteriorPd = null;
  lista.forEach((a, i) => {
    if (a.total !== anteriorTotal || a.pd !== anteriorPd) { rank = i + 1; anteriorTotal = a.total; anteriorPd = a.pd; }
    a.rank = rank;
  });

  // Marca quem foi separado pelo desempate (mesmos pontos, colocações diferentes)
  lista.forEach((a, i) => {
    const igual = (b) => b && b.temResultado && b.total === a.total && b.rank !== a.rank;
    a.desempatado = !!prova_dsp && a.temResultado && (igual(lista[i - 1]) || igual(lista[i + 1]));
  });
  return lista;
}
