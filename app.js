import {
  collection, doc, onSnapshot
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";
import { db } from "./firebase.js";
import { EVENTO } from "./config.js";
import {
  classificar, provasLancadas, normalizarProvas, provasPublicadas, ultimaPublicada,
  PONTUACAO_PADRAO, fmt, fmtResultado
} from "./ranking.js";

const $ = (id) => document.getElementById(id);
const el = (tag, cls, texto) => {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (texto !== undefined) e.textContent = texto;
  return e;
};
const num = (x) => Number.isFinite(x);
const norm = (s) =>
  String(s || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
const medalha = (rank) => ["ouro", "prata", "bronze"][Math.min(rank, 3) - 1];
const ROTULO = { dupla: "Dupla", trio: "Trio" };
const tipoDe = (a) =>
  a.tipo === "dupla" || a.tipo === "trio"
    ? a.tipo
    : Array.isArray(a.integrantes) && a.integrantes.length === 2 ? "dupla" : "trio";
const integrantesDe = (a) => (Array.isArray(a.integrantes) ? a.integrantes : []);
const iniciais = (nome) => {
  const p = String(nome || "").trim().split(/\s+/).filter(Boolean);
  if (!p.length) return "?";
  return (p[0][0] + (p.length > 1 ? p[p.length - 1][0] : "")).toUpperCase();
};
const tom = (i) => "k" + ((i % 4) + 1); // cor de cada prova nas barras

// ---------- Cabeçalho ----------
$("modalidade").textContent = EVENTO.modalidade || "";
$("modalidade").hidden = !EVENTO.modalidade;
$("nome-evento").textContent = EVENTO.nome.toUpperCase();
document.title = `Ranking · ${EVENTO.nome}`;
if (EVENTO.data) { $("data-evento").textContent = EVENTO.data; $("data-evento").hidden = false; }
if (EVENTO.local) { $("local").textContent = EVENTO.local; $("local").hidden = false; }

let atletas = [];
let provas = normalizarProvas(null);
let desempate = "";
let filtro = "";
const daHash = () => (location.hash === "#duplas" ? "dupla" : location.hash === "#trios" ? "trio" : "");
let tipoSel = daHash(); // categoria mostrada: dupla | trio (duplas e trios têm ranking separado)
const abertos = new Map(); // id -> detalhe aberto

// ---------- Dados em tempo real ----------
onSnapshot(
  doc(db, "config", "evento"),
  (snap) => {
    provas = normalizarProvas(snap.exists() ? snap.data().provas : null);
    desempate = snap.exists() ? String(snap.data().desempate || "") : "";
    $("link-inscricao").hidden = snap.exists() && snap.data().inscricoesAbertas === false;
    render();
  },
  () => { /* sem config: usa as provas padrão */ }
);

onSnapshot(
  collection(db, "atletas"),
  (snap) => {
    atletas = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
    render();
  },
  () => {
    $("status").textContent = "Não foi possível carregar o ranking. Atualize a página.";
  }
);

$("busca").addEventListener("input", (e) => {
  filtro = norm(e.target.value.trim());
  render();
});

$("filtros").addEventListener("click", (e) => {
  const b = e.target.closest("button[data-t]");
  if (!b) return;
  tipoSel = b.dataset.t;
  history.replaceState(null, "", tipoSel === "dupla" ? "#duplas" : "#trios");
  render();
});

// Link direto para uma categoria: .../#duplas ou .../#trios
window.addEventListener("hashchange", () => {
  const t = daHash();
  if (t) { tipoSel = t; render(); }
});

// ---------- Subiu ou desceu desde a última prova publicada ----------
function movimentos(grupo, pub, lancadas) {
  const mapa = new Map();
  if (lancadas.length < 2) return mapa;
  const ultima = ultimaPublicada(lancadas);
  const antes = pub.filter((p) => p.id !== ultima.id);
  const anterior = new Map(classificar(grupo, antes, desempate).map((a) => [a.id, a]));
  classificar(grupo, pub, desempate).forEach((a) => {
    const p = anterior.get(a.id);
    if (a.temResultado && p && p.temResultado) mapa.set(a.id, p.rank - a.rank);
  });
  return mapa;
}

// ---------- Desenho ----------
function render() {
  const base = atletas.map((a) => ({ ...a, tipo: tipoDe(a) }));
  const nDuplas = base.filter((a) => a.tipo === "dupla").length;
  const nTrios = base.length - nDuplas;

  // Duplas e trios são categorias separadas, cada uma com o seu ranking
  const seg = $("filtros");
  const cats = [["dupla", "Duplas", nDuplas], ["trio", "Trios", nTrios]].filter((c) => c[2] > 0);
  if (!cats.some((c) => c[0] === tipoSel)) {
    // sem escolha válida: abre a categoria com mais equipes (empate: trios)
    tipoSel = cats.length === 0 ? "" : cats.length === 1 ? cats[0][0] : nDuplas > nTrios ? "dupla" : "trio";
  }
  seg.hidden = cats.length < 2;
  seg.innerHTML = "";
  cats.forEach(([valor, texto, n]) => {
    const b = el("button", valor === tipoSel ? "on" : "", texto);
    b.type = "button";
    b.dataset.t = valor;
    b.appendChild(el("span", "", n));
    seg.appendChild(b);
  });

  // Só as provas publicadas pelo organizador contam no ranking do site
  const pub = provasPublicadas(provas);
  const grupo = base.filter((a) => a.tipo === tipoSel);
  const todos = classificar(grupo, pub, desempate);
  const lancadas = provasLancadas(grupo, pub);
  const mov = movimentos(grupo, pub, lancadas);
  const lider = todos.length ? todos[0].total : 0;

  // Resumo no topo
  const stats = $("stats");
  stats.innerHTML = "";
  [
    [grupo.length, tipoSel === "dupla" ? (grupo.length === 1 ? "Dupla" : "Duplas") : tipoSel === "trio" ? (grupo.length === 1 ? "Trio" : "Trios") : "Equipes"],
    [`${lancadas.length}/${provas.length}`, "Provas"],
    [todos.length && todos[0].temResultado ? fmt(lider) : "—", "Pts do líder"]
  ].forEach(([valor, rotulo]) => {
    const c = el("div", "ar-st");
    c.append(el("b", "", valor), el("span", "", rotulo));
    stats.appendChild(c);
  });

  $("link-provas").hidden = !provas.some((p) => p.visivel);
  $("status").textContent = lancadas.length
    ? `Ao vivo · após ${ultimaPublicada(lancadas).label}`
    : "Aguardando resultados";
  const provaDsp = provas.find((p) => p.id === desempate);
  const comoPontua =
    `Pontos pela colocação em cada prova: 1º lugar ${fmt(PONTUACAO_PADRAO.primeiro)} pts, ` +
    `−${fmt(PONTUACAO_PADRAO.passo)} por posição.` +
    (provaDsp ? ` Em caso de empate, vale o desempate na prova ${provaDsp.label}.` : "");
  $("regra").textContent = todos.length
    ? `Toque em uma equipe para ver o resultado de cada prova. ${comoPontua}`
    : "";

  const podio = $("podio");
  const lista = $("lista");
  const leg = $("legenda");
  podio.innerHTML = "";
  lista.innerHTML = "";
  leg.innerHTML = "";
  leg.hidden = true;

  if (todos.length === 0) {
    lista.appendChild(el("p", "muted small vazio", "Nenhuma equipe inscrita ainda."));
    return;
  }

  const comResultado = todos.filter((a) => a.temResultado);
  let linhas = todos;

  if (filtro) {
    linhas = todos.filter(
      (a) => norm(a.nome).includes(filtro) || norm(integrantesDe(a).join(" ")).includes(filtro)
    );
  } else if (comResultado.length >= 3) {
    [todos[1], todos[0], todos[2]].forEach((a, i) => podio.appendChild(colunaPodio(a, i)));
  }

  if (linhas.length === 0) {
    lista.appendChild(el("p", "muted small vazio", "Nenhuma equipe encontrada."));
    return;
  }

  // Legenda das cores das barras
  provas.forEach((p, i) => {
    if (!p.publicada) return;
    const item = el("span");
    item.append(el("i", tom(i)), document.createTextNode(p.label));
    leg.appendChild(item);
  });
  leg.hidden = !leg.childElementCount;

  linhas.forEach((a, i) => lista.appendChild(linhaEquipe(a, lider, mov, i)));
}

// Pódio em degraus: 2º à esquerda, 1º no meio (mais alto), 3º à direita
function colunaPodio(a, i) {
  const medal = medalha(a.rank);
  const col = el("div", "ar-col " + medal);
  col.style.setProperty("--i", i);

  if (a.rank === 1) {
    const coroa = el("span", "crown");
    coroa.innerHTML =
      '<svg viewBox="0 0 24 18" width="30" height="22" fill="currentColor" aria-hidden="true"><path d="M2 15 1 4l5.5 5L12 1l5.5 8L23 4l-1 11z"/><rect x="2" y="16" width="20" height="2" rx="1"/></svg>';
    col.appendChild(coroa);
  }

  const membros = el("div", "ar-pm");
  integrantesDe(a).forEach((n) => membros.appendChild(el("span", "", n)));

  const pontos = el("div", "ar-pp", fmt(a.total));
  col.append(
    el("span", "ar-av", iniciais(a.nome)),
    el("div", "ar-pn", a.nome),
    el("span", "tp", ROTULO[a.tipo]),
    membros,
    pontos,
    el("div", "ar-base", a.rank)
  );
  return col;
}

// Detalhe por prova: resultado, colocação na prova e pontos
function detalhe(a) {
  const d = el("div", "det");
  provas.forEach((p) => {
    const pt = (a.pontosEf || {})[p.id];
    const res = (a.resultados || {})[p.id];
    const col = (a.colocacao || {})[p.id];
    // Prova ainda não publicada: não mostra resultado nem colocação
    if (!p.publicada) {
      const r = el("div", "dr");
      r.append(el("span", "dl", p.label), el("span", "dm", "Aguardando"), el("strong", "dp", "—"));
      d.appendChild(r);
      return;
    }
    const r = el("div", "dr" + (col === 1 ? " g1" : col === 2 ? " g2" : col === 3 ? " g3" : ""));
    const meio = [num(res) ? fmtResultado(p.tipo, res) : "", col ? col + "º" : ""]
      .filter(Boolean)
      .join(" · ");
    r.append(
      el("span", "dl", p.label),
      el("span", "dm", meio || "—"),
      el("strong", "dp", num(pt) ? fmt(pt) : "—")
    );
    d.appendChild(r);
  });
  return d;
}

// Barra empilhada: cada pedaço é o que uma prova rendeu em pontos
function barra(a, lider) {
  const caixa = el("div", "ar-bar");
  const partes = provas.map((p, i) => ({ i, v: Number((a.pontosEf || {})[p.id]) })).filter((x) => x.v > 0);
  const soma = partes.reduce((s, x) => s + x.v, 0);
  if (soma > 0 && lider > 0) {
    caixa.style.width = Math.max(4, Math.min(100, (soma / lider) * 100)) + "%";
    partes.forEach((x) => {
      const seg = el("i", tom(x.i));
      seg.style.width = (x.v / soma) * 100 + "%";
      caixa.appendChild(seg);
    });
  }
  return caixa;
}

function linhaEquipe(a, lider, mov, i) {
  const medal = a.temResultado && a.rank <= 3 ? medalha(a.rank) : "";
  const card = el("article", "ar-row" + (medal ? " " + medal : ""));
  card.style.setProperty("--i", Math.min(i, 12));

  const aberto = abertos.get(a.id) === true;
  card.classList.toggle("aberto", aberto);

  const head = el("div", "ar-head");
  head.setAttribute("role", "button");
  head.tabIndex = 0;
  head.setAttribute("aria-expanded", String(aberto));

  const topo = el("div", "ar-top");

  const rk = el("div", "ar-rk", a.temResultado ? a.rank : "—");
  if (mov.has(a.id)) {
    const d = mov.get(a.id);
    rk.appendChild(
      el("span", "ar-mv " + (d > 0 ? "mv-up" : d < 0 ? "mv-dn" : "mv-ig"),
        d > 0 ? "▲ " + d : d < 0 ? "▼ " + Math.abs(d) : "–")
    );
  }

  const info = el("div", "ar-info");
  const nome = el("div", "ar-nome", a.nome);
  nome.appendChild(el("span", "tp", ROTULO[a.tipo]));
  if (a.desempatado) nome.appendChild(el("span", "tp tp-d", "Desempate"));
  info.appendChild(nome);
  if (integrantesDe(a).length) info.appendChild(el("div", "ar-mem", integrantesDe(a).join(" · ")));

  const tot = el("div", "ar-tot");
  tot.append(el("b", "", fmt(a.total)), el("span", "", "pts"));

  topo.append(rk, info, tot);
  head.append(topo, barra(a, lider));

  const alternar = () => {
    const novo = !card.classList.contains("aberto");
    card.classList.toggle("aberto", novo);
    abertos.set(a.id, novo);
    head.setAttribute("aria-expanded", String(novo));
  };
  head.addEventListener("click", alternar);
  head.addEventListener("keydown", (e) => {
    if (e.key === "Enter" || e.key === " ") { e.preventDefault(); alternar(); }
  });

  card.append(head, detalhe(a));
  return card;
}
