import {
  collection, doc, addDoc, onSnapshot, serverTimestamp
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";
import { db } from "./firebase.js";
import { EVENTO } from "./config.js";

const $ = (id) => document.getElementById(id);
const limpar = (s) => s.replace(/\s+/g, " ").trim();
const ROTULO = { dupla: "dupla", trio: "trio" };
const tipoEscolhido = () => {
  const r = document.querySelector('input[name="tipo"]:checked');
  return r ? r.value : "";
};

$("nome-evento").textContent = EVENTO.nome.toUpperCase();
document.title = `Inscrição · ${EVENTO.nome}`;
if (EVENTO.data) { $("data-evento").textContent = EVENTO.data; $("data-evento").hidden = false; }
if (EVENTO.local) { $("local").textContent = EVENTO.local; $("local").hidden = false; }

let abertas = true;
let enviado = false;
let enviando = false;

onSnapshot(
  doc(db, "config", "evento"),
  (snap) => {
    abertas = snap.exists() ? snap.data().inscricoesAbertas !== false : true;
    mostrar();
  },
  () => mostrar()
);

function mostrar() {
  $("card-form").hidden = enviado || !abertas;
  $("fechado").hidden = enviado || abertas;
  $("ok").hidden = !enviado;
}

function nomesPreenchidos() {
  const tipo = tipoEscolhido();
  const lista = [limpar($("m1").value), limpar($("m2").value)];
  if (tipo === "trio") lista.push(limpar($("m3").value));
  return lista;
}

function atualizarForm() {
  const tipo = tipoEscolhido();
  $("lm3").hidden = tipo !== "trio";
  $("btn").disabled =
    enviando ||
    !tipo ||
    limpar($("equipe").value).length < 2 ||
    nomesPreenchidos().some((n) => n.length < 3);
}
$("form-inscricao").addEventListener("input", atualizarForm);
$("form-inscricao").addEventListener("change", atualizarForm);

$("form-inscricao").addEventListener("submit", async (e) => {
  e.preventDefault();
  $("erro").textContent = "";

  const tipo = tipoEscolhido();
  const equipe = limpar($("equipe").value);
  const integrantes = nomesPreenchidos();

  if (!tipo) { $("erro").textContent = "Escolha dupla ou trio."; return; }
  if (equipe.length < 2) { $("erro").textContent = "Dê um nome para a equipe."; return; }
  if (integrantes.some((n) => n.length < 3 || n.split(" ").length < 2)) {
    $("erro").textContent = "Digite nome e sobrenome de todos os integrantes.";
    return;
  }
  const unicos = new Set(integrantes.map((n) => n.toLowerCase()));
  if (unicos.size !== integrantes.length) {
    $("erro").textContent = "Os integrantes precisam ser pessoas diferentes.";
    return;
  }

  enviando = true;
  $("btn").disabled = true;
  $("btn").textContent = "Enviando…";

  try {
    // Campo escondido preenchido = robô: finge que deu certo e não grava
    if (!$("site").value) {
      await addDoc(collection(db, "atletas"), {
        nome: equipe,
        tipo,
        integrantes,
        origem: "inscricao",
        resultados: {},
        pontos: {},
        criadoEm: serverTimestamp()
      });
    }
    enviado = true;
    $("ok-texto").textContent = `A ${ROTULO[tipo]} ${equipe} está inscrita e já aparece no ranking.`;
    mostrar();
    window.scrollTo({ top: 0, behavior: "smooth" });
  } catch (err) {
    console.error(err);
    $("erro").textContent =
      err.code === "permission-denied"
        ? "As inscrições estão encerradas."
        : "Não foi possível enviar. Tente novamente.";
  } finally {
    enviando = false;
    $("btn").textContent = "Inscrever equipe";
    atualizarForm();
  }
});

$("btn-outra").addEventListener("click", () => {
  enviado = false;
  $("form-inscricao").reset();
  atualizarForm();
  mostrar();
});

atualizarForm();
