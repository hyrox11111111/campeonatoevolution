import { doc, onSnapshot } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";
import { db } from "./firebase.js";
import { EVENTO } from "./config.js";
import { TIPOS, normalizarProvas } from "./ranking.js";

const $ = (id) => document.getElementById(id);
const el = (tag, cls, texto) => {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (texto !== undefined) e.textContent = texto;
  return e;
};

$("nome-evento").textContent = EVENTO.nome;
document.title = `Provas · ${EVENTO.nome}`;
if (EVENTO.data) { $("data-evento").textContent = EVENTO.data; $("data-evento").hidden = false; }
if (EVENTO.local) { $("local").textContent = EVENTO.local; $("local").hidden = false; }

const ROTULO_TIPO = {
  tempo: "Por tempo", reps: "Por repetições", complex: "Por complexes",
  carga: "Por carga", metros: "Por metros", calorias: "Por calorias"
};
const maiuscula = (t) => t.charAt(0).toUpperCase() + t.slice(1);

// "3x 400 m de corrida" -> destaque "3x" + texto. Linhas sem número ficam só com o texto.
function linhaMovimento(txt) {
  const li = el("li");
  const m = txt.match(/^(\d+(?:[.,]\d+)?\s?(?:x|min|m|km|s)?)\s+(.+)$/i);
  if (m) {
    li.appendChild(el("b", "", m[1]));
    li.appendChild(el("span", "", m[2]));
  } else {
    li.appendChild(el("span", "", txt));
  }
  return li;
}

function cartao(p) {
  const w = el("article", "pv");
  const topo = el("div", "pv-top");
  topo.append(el("span", "pv-nome", p.label), el("span", "pv-tag", ROTULO_TIPO[p.tipo] || "Prova"));
  w.appendChild(topo);
  w.appendChild(el("div", "pv-regra", maiuscula(TIPOS[p.tipo].dica)));

  const linhas = p.descricao.split("\n").map((t) => t.trim()).filter(Boolean);
  if (linhas.length) {
    const ul = el("ul", "pv-lista");
    linhas.forEach((t) => ul.appendChild(linhaMovimento(t)));
    w.appendChild(ul);
  }
  if (p.limite.trim()) w.appendChild(el("span", "pv-limite", "Tempo limite: " + p.limite.trim()));
  return w;
}

function bloqueado(p) {
  const w = el("article", "pv pv-lock");
  w.appendChild(el("div", "pv-nome", p.label));
  w.appendChild(el("p", "", "Será revelado no dia do campeonato"));
  return w;
}

function desenhar(provas) {
  const box = $("lista-provas");
  box.innerHTML = "";
  if (!provas.some((p) => p.visivel)) {
    box.appendChild(el("p", "muted vazio", "As provas serão divulgadas em breve."));
    return;
  }
  provas.forEach((p) => box.appendChild(p.visivel ? cartao(p) : bloqueado(p)));
}

desenhar(normalizarProvas(null));
onSnapshot(
  doc(db, "config", "evento"),
  (snap) => desenhar(normalizarProvas(snap.exists() ? snap.data().provas : null)),
  () => desenhar(normalizarProvas(null))
);
