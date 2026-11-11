import {
  collection, doc, addDoc, onSnapshot, serverTimestamp
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";
import { db } from "./firebase.js";
import { EVENTO } from "./config.js";

const $ = (id) => document.getElementById(id);
const limpar = (s) => s.replace(/\s+/g, " ").trim();

$("nome-evento").textContent = EVENTO.nome.toUpperCase();
document.title = `Inscrição · ${EVENTO.nome}`;
if (EVENTO.data) { $("data-evento").textContent = EVENTO.data; $("data-evento").hidden = false; }
if (EVENTO.local) { $("local").textContent = EVENTO.local; $("local").hidden = false; }

const MODELOS = { camiseta: "Camiseta", babylook: "Baby look" };
const escolhido = (nome) => {
  const r = document.querySelector(`input[name="${nome}"]:checked`);
  return r ? r.value : "";
};

let abertas = true;
let enviado = false;
let enviando = false;

// Inscrições abertas ou fechadas (controlado no admin)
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

function atualizarBotao() {
  $("btn").disabled =
    enviando || limpar($("nome").value).length < 3 || !escolhido("modelo") || !escolhido("tamanho");
}
$("form-inscricao").addEventListener("input", atualizarBotao);
$("form-inscricao").addEventListener("change", atualizarBotao);

$("form-inscricao").addEventListener("submit", async (e) => {
  e.preventDefault();
  $("erro").textContent = "";

  const nome = limpar($("nome").value);
  if (nome.length < 3 || nome.split(" ").length < 2) {
    $("erro").textContent = "Digite o nome e o sobrenome.";
    return;
  }
  if (nome.length > 80) {
    $("erro").textContent = "Nome muito longo (máximo 80 caracteres).";
    return;
  }

  const modelo = escolhido("modelo");
  const tamanho = escolhido("tamanho");
  if (!MODELOS[modelo] || !tamanho) {
    $("erro").textContent = "Escolha o modelo e o tamanho da camiseta.";
    return;
  }

  enviando = true;
  $("btn").disabled = true;
  $("btn").textContent = "Enviando…";

  try {
    // Campo escondido preenchido = robô: finge que deu certo e não grava
    if (!$("site").value) {
      await addDoc(collection(db, "inscricoes"), { nome, modelo, tamanho, criadoEm: serverTimestamp() });
    }
    enviado = true;
    $("ok-texto").textContent = `${nome}, sua inscrição foi recebida (${MODELOS[modelo]} ${tamanho}). A organização vai montar os trios e avisar.`;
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
    $("btn").textContent = "Inscrever-me";
    atualizarBotao();
  }
});

$("btn-outra").addEventListener("click", () => {
  enviado = false;
  $("form-inscricao").reset();
  atualizarBotao();
  mostrar();
});
