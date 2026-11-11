import {
  collection, doc, onSnapshot
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";
import { db } from "./firebase.js";
import { EVENTO } from "./config.js";
import {
  classificar, provasLancadas, normalizarProvas, fmt, fmtResultado
} from "./ranking.js";

const $ = (id) => document.getElementById(id);
const el = (tag, cls, texto) => {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (texto !== undefined) e.textContent = texto;
  return e;
};
const iniciais = (nome) => {
  const p = String(nome || "").trim().split(/\s+/).filter(Boolean);
  if (!p.length) return "?";
  return (p[0][0] + (p.length > 1 ? p[p.length - 1][0] : "")).toUpperCase();
};
const medalha = (rank) => ["ouro", "prata", "bronze"][Math.min(rank, 3) - 1];
const norm = (s) =>
  String(s || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
const num = (x) => Number.isFinite(x);
const subtitulo = (a) =>
  Array.isArray(a.integrantes) && a.integrantes.length ? a.integrantes.join(" · ") : "";

// ---------- Cabeçalho ----------
$("modalidade").textContent = EVENTO.modalidade || "";
$("modalidade").hidden = !EVENTO.modalidade;
$("nome-evento").textContent = EVENTO.nome.toUpperCase();
document.title = `Ranking · ${EVENTO.nome}`;
if (EVENTO.data) { $("data-evento").textContent = EVENTO.data; $("data-evento").hidden = false; }
if (EVENTO.local) { $("local").textContent = EVENTO.local; $("local").hidden = false; }

let atletas = [];
let provas = normalizarProvas(null);
let filtro = "";

// ---------- Dados em tempo real ----------
onSnapshot(
  doc(db, "config", "evento"),
  (snap) => {
    provas = normalizarProvas(snap.exists() ? snap.data().provas : null);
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

// ---------- Desenho ----------
function render() {
  const todos = classificar(atletas, provas);
  const lancadas = provasLancadas(atletas, provas);
  $("status").textContent = lancadas.length
    ? `Ao vivo · após ${lancadas[lancadas.length - 1].label} · ${todos.length} trios`
    : "Aguardando resultados";
  $("regra").textContent =
    `Pontos somados em ${provas.length} ${provas.length === 1 ? "prova" : "provas"}`;

  const podio = $("podio");
  const lista = $("lista");
  podio.innerHTML = "";
  lista.innerHTML = "";
  $("bloco-podio").hidden = true;
  $("card-lista").hidden = false;
  $("titulo-lista").textContent = "Classificação geral";

  if (todos.length === 0) {
    lista.appendChild(el("p", "muted small vazio", "Nenhum trio cadastrado ainda."));
    return;
  }

  const lider = todos[0].total;
  const comResultado = todos.filter((a) => a.temResultado);
  let linhas = todos;

  if (filtro) {
    linhas = todos.filter((a) => norm(a.nome).includes(filtro) || norm(subtitulo(a)).includes(filtro));
  } else if (comResultado.length >= 3) {
    montarPodio(podio, todos.slice(0, 3));
    $("bloco-podio").hidden = false;
    $("titulo-lista").textContent = "Demais trios";
    linhas = todos.slice(3);
    if (linhas.length === 0) $("card-lista").hidden = true;
  }

  if (linhas.length === 0) {
    lista.appendChild(el("p", "muted small vazio", "Nenhum trio encontrado."));
    return;
  }
  linhas.forEach((a, i) => lista.appendChild(montarLinha(a, lider, i)));
}

// Um quadradinho por prova: pontos em destaque, resultado e colocação embaixo
function montarChips(a) {
  const chips = el("div", "chips");
  chips.style.setProperty("--n", Math.min(Math.max(provas.length, 1), 4));
  provas.forEach((p) => {
    const pt = (a.pontos || {})[p.id];
    const res = (a.resultados || {})[p.id];
    const col = (a.colocacao || {})[p.id];
    const cls = "chip" + (col === 1 ? " c1" : col === 2 ? " c2" : col === 3 ? " c3" : "");
    const chip = el("div", cls);
    chip.append(
      el("span", "cl", p.label),
      el("strong", "cp", num(pt) ? fmt(pt) : "—"),
      el("small", "cr", num(res) ? fmtResultado(p.tipo, res) : " "),
      el("small", "cpos", col ? col + "º" : " ")
    );
    chips.appendChild(chip);
  });
  return chips;
}

// Pódio: um cartão grande por atleta, com o nome completo
function montarPodio(container, top3) {
  top3.forEach((a, i) => {
    const card = el("div", "big " + medalha(a.rank));
    card.style.setProperty("--i", i);

    if (i === 0) {
      const coroa = el("span", "crown");
      coroa.innerHTML =
        '<svg viewBox="0 0 24 18" width="32" height="24" fill="currentColor" aria-hidden="true"><path d="M2 15 1 4l5.5 5L12 1l5.5 8L23 4l-1 11z"/><rect x="2" y="16" width="20" height="2" rx="1"/></svg>';
      card.appendChild(coroa);
    }

    const topo = el("div", "top");
    const nomes = el("div", "nmw");
    nomes.appendChild(el("div", "nm", a.nome));
    if (subtitulo(a)) nomes.appendChild(el("div", "bx", subtitulo(a)));
    const tot = el("div", "tot");
    tot.append(el("b", "", fmt(a.total)), el("span", "", "pts"));
    topo.append(el("span", "badge", a.rank), el("span", "avb", iniciais(a.nome)), nomes, tot);

    card.append(topo, montarChips(a));
    container.appendChild(card);
  });
}

function montarLinha(a, lider, i) {
  const r = el("div", "linha");
  r.style.setProperty("--i", Math.min(i, 12));

  const n = el("div", "n" + (a.temResultado && a.rank <= 3 ? " " + medalha(a.rank) : ""), a.temResultado ? a.rank : "—");
  const av = el("span", "avatar-l", iniciais(a.nome));

  const info = el("div", "info");
  info.appendChild(el("div", "nome", a.nome));
  if (subtitulo(a)) info.appendChild(el("div", "box", subtitulo(a)));

  const prog = el("div", "prog");
  const fill = document.createElement("span");
  const pct = lider > 0 ? Math.min(100, Math.max(0, Math.round((a.total / lider) * 100))) : 0;
  fill.style.width = pct + "%";
  prog.appendChild(fill);
  info.appendChild(prog);
  info.appendChild(montarChips(a));

  const pts = el("div", "pts");
  pts.appendChild(el("div", "t", fmt(a.total)));
  pts.appendChild(el("div", "u", "pts"));
  if (a.temResultado && a.total < lider) pts.appendChild(el("div", "gap", "−" + fmt(lider - a.total)));

  r.append(n, av, info, pts);
  return r;
}
