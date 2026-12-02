import {
  collection, doc, onSnapshot, addDoc, setDoc, updateDoc, deleteDoc, deleteField, serverTimestamp
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";
import {
  signInWithEmailAndPassword, onAuthStateChanged, signOut
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";
import { db, auth } from "./firebase.js";
import {
  TIPOS, normalizarProvas, provasPadrao, classificar, provasLancadas, provasPublicadas,
  lerNumero, lerResultado, paraCampo, fmt, fmtResultado, fmtTempo, ehCap, capDaProva
} from "./ranking.js";

const $ = (id) => document.getElementById(id);
const el = (tag, cls, texto) => {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (texto !== undefined) e.textContent = texto;
  return e;
};
const num = (x) => Number.isFinite(x);
const norm = (t) =>
  String(t || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
const ROTULO = { dupla: "Dupla", trio: "Trio" };
const tipoDe = (a) =>
  a.tipo === "dupla" || a.tipo === "trio"
    ? a.tipo
    : Array.isArray(a.integrantes) && a.integrantes.length === 2 ? "dupla" : "trio";
const subtitulo = (a) =>
  Array.isArray(a.integrantes) && a.integrantes.length ? a.integrantes.join(" · ") : "";
const lerIntegrantes = (txt) =>
  String(txt || "").split(",").map((t) => t.trim().replace(/\s+/g, " ")).filter(Boolean).slice(0, 6);
// Duplas e trios são categorias separadas: cada uma tem o seu ranking
// lista = quais provas contam (padrão: todas, para você ver colocação e pontos antes de publicar)
function rankingPorCategoria(lista = provas) {
  const duplas = classificar(atletas.filter((a) => tipoDe(a) === "dupla"), lista, desempate);
  const trios = classificar(atletas.filter((a) => tipoDe(a) !== "dupla"), lista, desempate);
  return { duplas, trios, todos: [...duplas, ...trios] };
}
const iniciais = (nome) => {
  const p = String(nome || "").trim().split(/\s+/).filter(Boolean);
  if (!p.length) return "?";
  return (p[0][0] + (p.length > 1 ? p[p.length - 1][0] : "")).toUpperCase();
};

let atletas = [];
let provas = normalizarProvas(null);
let desempate = "";
let abertas = true;
let unsubs = [];
let filtroAdmin = "";
// Categoria mostrada na lista do admin (duplas e trios separados para não misturar na hora de lançar)
let catAdmin = (() => { try { return localStorage.getItem("catAdmin") || ""; } catch { return ""; } })();
const NOME_CAT = { dupla: ["Dupla", "Duplas"], trio: ["Trio", "Trios"] };
const lerLocal = (k, padrao) => { try { return localStorage.getItem(k) || padrao; } catch { return padrao; } };
const gravarLocal = (k, v) => { try { localStorage.setItem(k, v); } catch {} };
// Modo da lista: "prova" (lançar todas as equipes de uma prova) ou "equipe" (um card por equipe)
let modoAdmin = lerLocal("modoAdmin", "prova");
let provaLancar = lerLocal("provaLancar", ""); // id da prova ou das partes juntas ("p1a+p1b")
const lancarRows = new Map(); // id da equipe -> linha da tela "Lançar por prova"
let lancarChave = "";
let pendentes = 0; // equipes com lançamento ainda não enviado ao servidor
let chaveProvas = "";
const cards = new Map(); // id -> { root, nome, tags, box, avatar, total, linhas }

// ---------- Login ----------
$("form-login").addEventListener("submit", async (e) => {
  e.preventDefault();
  $("erro-login").textContent = "";
  try {
    await signInWithEmailAndPassword(auth, $("email").value.trim(), $("senha").value);
  } catch {
    $("erro-login").textContent = "E-mail ou senha inválidos.";
  }
});

$("btn-sair").addEventListener("click", () => signOut(auth));

onAuthStateChanged(auth, (user) => {
  unsubs.forEach((u) => u());
  unsubs = [];
  $("tela-login").hidden = !!user;
  $("tela-painel").hidden = !user;
  if (!user) return;

  $("usuario").textContent = `Conectada como ${user.email}`;
  renderProvas();

  unsubs.push(
    onSnapshot(
      doc(db, "config", "evento"),
      (snap) => {
        provas = normalizarProvas(snap.exists() ? snap.data().provas : null);
        abertas = snap.exists() ? snap.data().inscricoesAbertas !== false : true;
        desempate = snap.exists() ? String(snap.data().desempate || "") : "";
        renderDesempate();
        renderProvas();
        render();
      },
      () => {
        $("msg-admin").textContent =
          "Sem permissão para ler as provas. Publique as regras novas do Firestore.";
        renderProvas();
        render();
      }
    )
  );

  unsubs.push(
    onSnapshot(
      collection(db, "atletas"),
      { includeMetadataChanges: true },
      (snap) => {
        atletas = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
        pendentes = snap.docs.filter((d) => d.metadata && d.metadata.hasPendingWrites).length;
        $("msg-admin").textContent = "";
        atualizarConexao();
        render();
      },
      () => {
        $("msg-admin").textContent =
          "Sem permissão para ver as equipes. Confira se o seu e-mail está nas regras do Firestore.";
      }
    )
  );
});

// =====================================================
//  Inscrições abertas / fechadas
// =====================================================
function renderInsc() {
  $("insc-contador").textContent = atletas.filter((a) => a.origem === "inscricao").length;
  const b = $("btn-abrir");
  b.textContent = abertas ? "Inscrições abertas · tocar para fechar" : "Inscrições fechadas · tocar para abrir";
  b.classList.toggle("on", abertas);
}

$("btn-abrir").addEventListener("click", async () => {
  try {
    await setDoc(doc(db, "config", "evento"), { inscricoesAbertas: !abertas }, { merge: true });
  } catch (e) {
    console.error(e);
    alert("Não foi possível alterar: " + (e.code || e.message));
  }
});

$("btn-copiar").addEventListener("click", async () => {
  const link = new URL("inscricao.html", location.href).href;
  try {
    await navigator.clipboard.writeText(link);
    $("btn-copiar").textContent = "Link copiado!";
    setTimeout(() => ($("btn-copiar").textContent = "Copiar link"), 2000);
  } catch {
    prompt("Copie o link de inscrição:", link);
  }
});

// =====================================================
//  Provas (nome, tipo, ordem)
// =====================================================
async function salvarProvas(lista) {
  try {
    await setDoc(doc(db, "config", "evento"), { provas: lista }, { merge: true });
  } catch (e) {
    console.error(e);
    alert("Não foi possível salvar as provas: " + (e.code || e.message));
  }
}

function renderProvas() {
  const box = $("lista-provas");
  const ativo = document.activeElement;
  if (ativo && box.contains(ativo) && ["INPUT", "SELECT", "TEXTAREA"].includes(ativo.tagName)) return;
  box.innerHTML = "";

  provas.forEach((p, i) => {
    const linha = el("div", "prova-edit");

    const nome = document.createElement("input");
    nome.value = p.label;
    nome.maxLength = 30;
    nome.setAttribute("aria-label", "Nome da prova");
    nome.addEventListener("change", () => {
      const v = nome.value.trim();
      if (!v) { nome.value = p.label; return; }
      salvarProvas(provas.map((x) => (x.id === p.id ? { ...x, label: v } : x)));
    });

    const tipo = document.createElement("select");
    tipo.setAttribute("aria-label", "Tipo da prova");
    Object.entries(TIPOS).forEach(([valor, t]) => {
      const o = document.createElement("option");
      o.value = valor;
      o.textContent = `${t.nome} (${t.dica})`;
      if (valor === p.tipo) o.selected = true;
      tipo.appendChild(o);
    });
    tipo.addEventListener("change", () => {
      salvarProvas(provas.map((x) => (x.id === p.id ? { ...x, tipo: tipo.value } : x)));
    });

    // Descrição que aparece na página Provas
    const desc = document.createElement("textarea");
    desc.rows = 4;
    desc.value = p.descricao || "";
    desc.maxLength = 600;
    desc.placeholder = "Movimentos, um por linha. Ex.:\n3x 400 m de corrida\n30 wall balls\n20 burpees";
    desc.setAttribute("aria-label", "Descrição da prova");
    desc.addEventListener("change", () => {
      salvarProvas(provas.map((x) => (x.id === p.id ? { ...x, descricao: desc.value.trim() } : x)));
    });

    const extra = el("div", "prova-extra");
    const lim = document.createElement("input");
    lim.value = p.limite || "";
    lim.maxLength = 30;
    lim.placeholder = "Tempo limite (ex.: 15 min)";
    lim.setAttribute("aria-label", "Tempo limite");
    lim.addEventListener("change", () => {
      salvarProvas(provas.map((x) => (x.id === p.id ? { ...x, limite: lim.value.trim() } : x)));
    });
    const mostrar = el("label", "pv-check");
    const cb = document.createElement("input");
    cb.type = "checkbox";
    cb.checked = p.visivel === true;
    cb.addEventListener("change", () => {
      salvarProvas(provas.map((x) => (x.id === p.id ? { ...x, visivel: cb.checked } : x)));
    });
    mostrar.append(cb, document.createTextNode("Mostrar no site"));

    // Publicar o resultado: só depois disso a prova conta no ranking do site
    const publicar = el("label", "pv-check pv-pub" + (p.publicada ? " on" : ""));
    const cbPub = document.createElement("input");
    cbPub.type = "checkbox";
    cbPub.checked = p.publicada === true;
    cbPub.addEventListener("change", () => publicarProva([p], cbPub));
    publicar.append(cbPub, document.createTextNode("Resultado publicado no ranking"));
    extra.append(lim, mostrar, publicar);

    const acoes = el("div", "prova-acoes");
    const sobe = el("button", "btn btn-ghost", "↑");
    const desce = el("button", "btn btn-ghost", "↓");
    const apaga = el("button", "btn-excluir", "Excluir");
    [sobe, desce, apaga].forEach((b) => (b.type = "button"));
    sobe.disabled = i === 0;
    desce.disabled = i === provas.length - 1;
    sobe.setAttribute("aria-label", "Mover para cima");
    desce.setAttribute("aria-label", "Mover para baixo");
    sobe.addEventListener("click", () => mover(i, -1));
    desce.addEventListener("click", () => mover(i, 1));
    apaga.addEventListener("click", () => excluirProva(p));
    acoes.append(sobe, desce, apaga);

    linha.append(nome, tipo, desc, extra, acoes);
    box.appendChild(linha);
  });
}

function mover(i, delta) {
  const lista = provas.map((p) => ({ ...p }));
  const j = i + delta;
  if (j < 0 || j >= lista.length) return;
  [lista[i], lista[j]] = [lista[j], lista[i]];
  salvarProvas(lista);
}

function excluirProva(p) {
  if (provas.length <= 1) { alert("O campeonato precisa de pelo menos uma prova."); return; }
  if (!confirm(`Excluir a prova "${p.label}"? Os pontos e resultados dela deixam de contar no ranking.`)) return;
  salvarProvas(provas.filter((x) => x.id !== p.id));
}

// ---------- Prova de desempate ----------
function renderDesempate() {
  const sel = $("sel-desempate");
  if (document.activeElement === sel) return;
  sel.innerHTML = "";
  const nenhum = document.createElement("option");
  nenhum.value = "";
  nenhum.textContent = "Sem desempate (equipes empatadas dividem a colocação)";
  sel.appendChild(nenhum);
  provas.forEach((p) => {
    const o = document.createElement("option");
    o.value = p.id;
    o.textContent = `Desempatar por ${p.label}`;
    sel.appendChild(o);
  });
  sel.value = provas.some((p) => p.id === desempate) ? desempate : "";
}

$("sel-desempate").addEventListener("change", async () => {
  try {
    await setDoc(doc(db, "config", "evento"), { desempate: $("sel-desempate").value }, { merge: true });
  } catch (e) {
    console.error(e);
    alert("Não foi possível salvar o desempate: " + (e.code || e.message));
  }
});

// Substitui as provas do site pelas que estão no config.js
$("btn-carregar-provas").addEventListener("click", () => {
  const novas = provasPadrao();
  const nomes = novas.map((p) => p.label).join(", ");
  const resp = prompt(
    `ATENÇÃO: isso troca TODAS as provas do site por estas do config.js:\n${nomes}\n\n` +
    "Resultados em provas que não estão nessa lista deixam de contar e as provas voltam a ficar não publicadas.\n\n" +
    "Para confirmar, digite TROCAR:"
  );
  if (resp === null) return;
  if (resp.trim().toUpperCase() !== "TROCAR") { alert("Nada foi alterado."); return; }
  const ids = new Set(novas.map((p) => p.id));
  salvarProvas(novas);
  if (!ids.has(desempate)) {
    setDoc(doc(db, "config", "evento"), { desempate: "" }, { merge: true }).catch(console.error);
  }
});

$("btn-add-prova").addEventListener("click", () => {
  const n = provas.length + 1;
  salvarProvas([...provas, { id: "p" + Date.now(), label: "WOD " + n, tipo: "tempo" }]);
});

// =====================================================
//  Lista de equipes (atualiza sem perder o foco dos campos)
// =====================================================
function render() {
  const grid = $("lista-admin");

  const chave = JSON.stringify(provas);
  if (chave !== chaveProvas) {
    chaveProvas = chave;
    cards.forEach((c) => c.root.remove());
    cards.clear();
  }

  const cat = rankingPorCategoria();
  const porId = new Map(cat.todos.map((a) => [a.id, a]));
  // Total igual ao do site: só provas publicadas
  const porIdSite = new Map(rankingPorCategoria(provasPublicadas(provas)).todos.map((a) => [a.id, a]));
  const ordenados = [...atletas].sort((a, b) =>
    String(a.nome).localeCompare(String(b.nome), "pt-BR")
  );
  const ids = new Set(ordenados.map((a) => a.id));

  for (const [id, c] of cards) {
    if (!ids.has(id)) { c.root.remove(); cards.delete(id); }
  }

  ordenados.forEach((a, i) => {
    let c = cards.get(a.id);
    if (!c) { c = criarCard(a.id); cards.set(a.id, c); }
    atualizarCard(c, porId.get(a.id), porIdSite.get(a.id));
    if (grid.children[i] !== c.root) grid.insertBefore(c.root, grid.children[i] || null);
  });

  // Abas Duplas | Trios
  const nD = cat.duplas.length, nT = cat.trios.length;
  if (catAdmin !== "dupla" && catAdmin !== "trio") catAdmin = nD > nT ? "dupla" : "trio";
  if (!render.tipoNovoOk && atletas.length) { $("novo-tipo").value = catAdmin; render.tipoNovoOk = true; }
  const seg = $("filtro-cat");
  seg.innerHTML = "";
  [["dupla", nD], ["trio", nT]].forEach(([valor, n]) => {
    const b = el("button", valor === catAdmin ? "on" : "", NOME_CAT[valor][1]);
    b.type = "button";
    b.dataset.t = valor;
    b.setAttribute("role", "tab");
    b.setAttribute("aria-selected", String(valor === catAdmin));
    b.appendChild(el("span", "", n));
    seg.appendChild(b);
  });
  seg.hidden = atletas.length === 0;

  // Mostra só a categoria escolhida (e, se houver busca, só quem bate com ela)
  const bate = (a) => !filtroAdmin || norm(a.nome).includes(filtroAdmin) || norm(subtitulo(a)).includes(filtroAdmin);
  let visiveis = 0, naOutra = 0;
  ordenados.forEach((a) => {
    const c = cards.get(a.id);
    const mesmaCat = tipoDe(a) === catAdmin;
    const ok = mesmaCat && bate(a);
    c.root.hidden = !ok;
    c.root.classList.toggle("cat-dupla", tipoDe(a) === "dupla");
    if (ok) visiveis++;
    else if (!mesmaCat && filtroAdmin && bate(a)) naOutra++;
  });

  const outra = catAdmin === "dupla" ? "trio" : "dupla";
  const aviso = $("aviso-cat");
  if (ordenados.length && !visiveis) {
    aviso.textContent = naOutra
      ? `Nenhuma equipe encontrada em ${NOME_CAT[catAdmin][1]}. Tem ${naOutra} em ${NOME_CAT[outra][1]}: toque na aba ${NOME_CAT[outra][1]}.`
      : filtroAdmin ? "Nenhuma equipe encontrada." : `Nenhuma ${NOME_CAT[catAdmin][0].toLowerCase()} ainda.`;
    aviso.hidden = false;
  } else {
    aviso.hidden = true;
  }

  // Lançar por prova x ver por equipe
  document.querySelectorAll("#modo-admin button").forEach((b) => {
    const on = b.dataset.m === modoAdmin;
    b.classList.toggle("on", on);
    b.setAttribute("aria-selected", String(on));
  });
  $("modo-admin").hidden = atletas.length === 0;
  $("lista-admin").hidden = modoAdmin === "prova";
  $("painel-lancar").hidden = modoAdmin !== "prova" || !visiveis;
  if (modoAdmin === "prova") {
    const daCat = ordenados.filter((a) => tipoDe(a) === catAdmin);
    renderLancar(daCat.filter(bate), daCat, porId);
  }

  $("vazio").hidden = ordenados.length > 0;
  $("st-duplas").textContent = cat.duplas.length;
  $("st-trios").textContent = cat.trios.length;
  $("st-provas").textContent = `${provasLancadas(atletas, provas).length}/${provas.length}`;
  $("st-publicadas").textContent = `${provas.filter((p) => p.publicada).length}/${provas.length}`;
  renderInsc();
}

$("filtro-cat").addEventListener("click", (e) => {
  const b = e.target.closest("button[data-t]");
  if (!b || b.dataset.t === catAdmin) return;
  catAdmin = b.dataset.t;
  try { localStorage.setItem("catAdmin", catAdmin); } catch {}
  $("novo-tipo").value = catAdmin; // "Adicionar equipe" já vem na categoria da aba
  render();
});

$("busca-admin").addEventListener("input", (e) => {
  filtroAdmin = norm(e.target.value.trim());
  render();
});

function criarCard(id) {
  const root = el("section", "card atleta");

  const topo = el("div", "topo-atleta");
  const avatar = el("span", "avatar");
  const textos = el("div", "textos");
  const nome = el("span", "nome-atleta");
  const tags = el("div", "tags-eq");
  const box = el("span", "box-atleta");
  textos.append(nome, tags, box);
  const total = el("span", "contador");
  const pend = el("span", "total-pend");
  const totalBox = el("div", "total-box");
  totalBox.append(total, pend);
  topo.append(avatar, textos, totalBox);

  const provasBox = el("div", "provas-lista");
  const linhas = {};
  provas.forEach((p) => {
    const linha = el("div", "prova-linha");

    const cab = el("div", "pl-topo");
    const pnome = el("span", "pl-nome", p.label);
    const ptipo = el("span", "pl-tipo", TIPOS[p.tipo].nome);
    const pcol = el("span", "pl-col");
    cab.append(pnome, ptipo);
    if (!p.publicada) cab.appendChild(el("span", "pl-tipo pl-pend", "Não publicada"));
    cab.appendChild(pcol);

    const campoRes = el("label", "pl-campo");
    campoRes.appendChild(el("span", "", "Resultado"));
    const inRes = document.createElement("input");
    inRes.type = "text";
    inRes.inputMode = p.tipo === "tempo" ? "text" : "decimal";
    inRes.placeholder = TIPOS[p.tipo].placeholder;
    inRes.setAttribute("aria-label", `Resultado no ${p.label}`);
    inRes.addEventListener("input", () => inRes.classList.toggle("ok", inRes.value.trim() !== ""));
    inRes.addEventListener("change", () => salvarCampo(id, "resultados", p, inRes));
    campoRes.appendChild(inRes);

    const campoPts = el("div", "pl-campo");
    campoPts.appendChild(el("span", "", "Pontos (automático)"));
    const auto = el("div", "pl-auto", "—");
    campoPts.appendChild(auto);

    linha.append(cab, campoRes, campoPts);
    provasBox.appendChild(linha);
    linhas[p.id] = { inRes, auto, pcol };
  });

  const acoes = el("div", "toolbar-btns");
  const editar = el("button", "btn btn-ghost", "Editar");
  editar.type = "button";
  editar.addEventListener("click", () => editarAtleta(id));
  const excluir = el("button", "btn-excluir", "Excluir equipe");
  excluir.type = "button";
  excluir.addEventListener("click", () => excluirAtleta(id));
  acoes.append(editar, excluir);

  root.append(topo, provasBox, acoes);
  return { root, nome, tags, box, avatar, total, pend, linhas };
}

function atualizarCard(c, a, site) {
  if (!a) return;
  c.nome.textContent = a.nome;
  c.avatar.textContent = iniciais(a.nome);
  c.box.textContent = subtitulo(a) || "Sem integrantes";
  const noSite = site ? site.total : 0;
  c.total.textContent = `${fmt(noSite)} pts`;
  c.total.title = "Total que aparece no site (só provas publicadas)";
  const falta = Math.round((a.total - noSite) * 100) / 100;
  c.pend.textContent = falta > 0 ? `+${fmt(falta)} a publicar` : "";

  c.tags.innerHTML = "";
  c.tags.appendChild(el("span", "tag-eq", ROTULO[tipoDe(a)]));
  if (a.origem === "inscricao") c.tags.appendChild(el("span", "tag-eq on", "Inscrição online"));

  provas.forEach((p) => {
    const l = c.linhas[p.id];
    if (!l) return;
    const res = (a.resultados || {})[p.id];
    const ef = (a.pontosEf || {})[p.id];
    if (document.activeElement !== l.inRes) l.inRes.value = num(res) ? paraCampo(p.tipo, res) : "";
    l.inRes.classList.toggle("ok", num(res));
    // Resultado antigo acima do time cap: destaca em laranja para corrigir
    const cap = capDaProva(p);
    const acima = p.tipo === "tempo" && num(res) && !ehCap(res) && num(cap) && res > cap;
    l.inRes.classList.toggle("acima-cap", acima);
    l.inRes.title = acima ? "Passou do time cap: corrija para CAP+reps" : "";
    l.auto.textContent = num(ef) ? `${fmt(ef)} pts` : "—";
    l.auto.classList.toggle("on", num(ef));
    const col = a.colocacao?.[p.id];
    l.pcol.textContent = col ? `${col}º` : "";
  });
}

// ---------- Lançar resultado / pontos ----------
async function salvarCampo(id, campo, prova, input) {
  const raw = input.value.trim();
  const ref = doc(db, "atletas", id);
  const caminho = `${campo}.${prova.id}`;

  const reverter = () => {
    const atual = (atletas.find((a) => a.id === id) || {})[campo]?.[prova.id];
    input.value = num(atual)
      ? campo === "resultados" ? paraCampo(prova.tipo, atual) : String(atual).replace(".", ",")
      : "";
    input.classList.toggle("ok", num(atual));
  };

  try {
    if (raw === "") {
      await updateDoc(ref, { [caminho]: deleteField() });
      return;
    }
    const v = campo === "resultados" ? lerResultado(prova.tipo, raw) : lerNumero(raw);
    if (!num(v) || (campo === "resultados" && v < 0)) {
      alert(
        campo === "resultados" && prova.tipo === "tempo"
          ? "Digite o tempo assim: 12:34 (minutos:segundos) ou 1:02:03.\n" +
            "Se a equipe estourou o time cap, digite CAP+ e as reps que faltaram (ex.: CAP+12)."
          : "Digite um número (pode usar vírgula, ex.: 87,5)."
      );
      reverter();
      return;
    }
    // Tempo acima do time cap: a equipe não terminou, então tem que ser CAP+reps
    const cap = capDaProva(prova);
    if (campo === "resultados" && prova.tipo === "tempo" && !ehCap(v) && num(cap) && v > cap) {
      alert(
        `${fmtTempo(v)} passou do time cap da ${prova.label} (${fmtTempo(cap)}).\n` +
        "Se a equipe não terminou, digite CAP+ e as reps que faltaram (ex.: CAP+12)."
      );
      reverter();
      return;
    }
    await updateDoc(ref, { [caminho]: v });
  } catch (e) {
    console.error(e);
    alert("Não foi possível salvar: " + (e.code || e.message));
  }
}

// ---------- Adicionar / editar / excluir equipe ----------
$("form-novo").addEventListener("submit", async (e) => {
  e.preventDefault();
  const nome = $("novo-nome").value.trim().replace(/\s+/g, " ");
  const integrantes = lerIntegrantes($("novo-integrantes").value);
  const tipo = $("novo-tipo").value === "dupla" ? "dupla" : "trio";
  if (!nome) return;
  try {
    await addDoc(collection(db, "atletas"), {
      nome,
      tipo,
      integrantes,
      resultados: {},
      pontos: {},
      criadoEm: serverTimestamp()
    });
    $("novo-nome").value = "";
    $("novo-integrantes").value = "";
    $("novo-nome").focus();
  } catch (err) {
    console.error(err);
    alert("Não foi possível adicionar: " + (err.code || err.message));
  }
});

async function editarAtleta(id) {
  const a = atletas.find((x) => x.id === id);
  if (!a) return;
  const nome = (prompt("Nome da equipe:", a.nome) || "").trim();
  if (!nome) return;
  const atual = (Array.isArray(a.integrantes) ? a.integrantes : []).join(", ");
  const txt = prompt("Integrantes (separe por vírgula):", atual);
  const integrantes = txt === null ? (a.integrantes || []) : lerIntegrantes(txt);
  const n = integrantes.length;
  const tipo = n === 2 ? "dupla" : n >= 3 ? "trio" : tipoDe(a);
  try {
    await updateDoc(doc(db, "atletas", id), { nome, integrantes, tipo });
  } catch (err) {
    console.error(err);
    alert("Erro: " + (err.code || err.message));
  }
}

async function excluirAtleta(id) {
  const a = atletas.find((x) => x.id === id);
  if (!a) return;
  if (!confirm(`Excluir a equipe ${a.nome}? Os resultados dela também serão apagados.`)) return;
  try {
    await deleteDoc(doc(db, "atletas", id));
  } catch (err) {
    console.error(err);
    alert("Erro: " + (err.code || err.message));
  }
}

// ---------- Exportar CSV (abre no Excel) ----------
$("btn-csv").addEventListener("click", () => {
  const esc = (s) => {
    let t = String(s ?? "");
    if (/^[=+\-@\t\r]/.test(t)) t = "'" + t; // evita fórmulas no Excel
    return `"${t.replace(/"/g, '""')}"`;
  };
  const cab = ["Posição", "Equipe", "Tipo", "Integrantes"];
  provas.forEach((p) => cab.push(`${p.label} (resultado)`, `${p.label} (pontos)`));
  cab.push("Total de pontos");

  const linhas = [cab];
  rankingPorCategoria().todos.forEach((a) => {
    const l = [
      a.temResultado ? a.rank : "",
      a.nome,
      ROTULO[tipoDe(a)],
      (a.integrantes || []).join(" / ")
    ];
    provas.forEach((p) => {
      const res = (a.resultados || {})[p.id];
      const pts = (a.pontosEf || {})[p.id];
      l.push(num(res) ? fmtResultado(p.tipo, res) : "", num(pts) ? fmt(pts) : "");
    });
    l.push(fmt(a.total));
    linhas.push(l);
  });

  const csv = "\ufeff" + linhas.map((l) => l.map(esc).join(";")).join("\n");
  const link = document.createElement("a");
  link.href = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
  link.download = "ranking-campeonato.csv";
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 1000);
});

$("btn-imprimir").addEventListener("click", () => window.print());


// =====================================================
//  Publicar / despublicar provas (uma ou as partes A e B juntas)
// =====================================================
function publicarProva(lista, cb) {
  lista = Array.isArray(lista) ? lista : [lista];
  const ligar = cb.checked;
  const nomes = lista.map((p) => p.label).join(" e ");
  let msg = ligar
    ? `Publicar o resultado da ${nomes}? Passa a contar no ranking do site agora (duplas e trios).`
    : `Tirar a ${nomes} do ranking do site? Os resultados continuam guardados aqui.`;
  if (ligar) {
    const faltas = lista
      .map((p) => [p, atletas.filter((a) => !num((a.resultados || {})[p.id])).length])
      .filter(([, n]) => n > 0)
      .map(([p, n]) => `${p.label}: ${n} ${n === 1 ? "equipe" : "equipes"} sem resultado`);
    if (faltas.length) msg += `\n\nAtenção (quem está sem resultado fica com 0 ponto na prova):\n${faltas.join("\n")}`;
  }
  if (!confirm(msg)) { cb.checked = !ligar; return; }
  const ids = new Set(lista.map((p) => p.id));
  const agora = Date.now();
  salvarProvas(provas.map((x) =>
    ids.has(x.id) ? { ...x, publicada: ligar, publicadaEm: ligar ? agora : 0 } : x
  ));
}

// =====================================================
//  Lançar por prova: escolhe a prova e lança todas as equipes da aba.
//  Provas divididas em partes (1A e 1B, 2A e 2B) aparecem juntas, uma coluna por parte.
// =====================================================
$("modo-admin").addEventListener("click", (e) => {
  const b = e.target.closest("button[data-m]");
  if (!b || b.dataset.m === modoAdmin) return;
  modoAdmin = b.dataset.m;
  gravarLocal("modoAdmin", modoAdmin);
  render();
});

$("sel-prova-lancar").addEventListener("change", (e) => {
  provaLancar = e.target.value;
  gravarLocal("provaLancar", provaLancar);
  render();
});

$("cb-lancar-pub").addEventListener("change", (e) => {
  const g = grupoAtual();
  if (g) publicarProva(g.partes, e.target);
});

// "Prova 1A" -> { base: "Prova 1", parte: "A" }. Nomes sem letra no fim não têm partes.
function partesDoNome(label) {
  const m = String(label).trim().match(/^(.*\d)\s*([A-Za-z])$/);
  return m ? { base: m[1].trim(), parte: m[2].toUpperCase() } : null;
}

// Junta provas seguidas com o mesmo nome base (1A + 1B = Prova 1)
function gruposDeProvas() {
  const grupos = [];
  provas.forEach((p) => {
    const n = partesDoNome(p.label);
    const ult = grupos[grupos.length - 1];
    if (n && ult && ult.base === n.base) ult.partes.push(p);
    else grupos.push({ base: n ? n.base : p.label, partes: [p] });
  });
  grupos.forEach((g) => {
    g.chave = g.partes.map((p) => p.id).join("+");
    g.nome = g.partes.length > 1 ? g.base : g.partes[0].label;
  });
  return grupos;
}

function grupoAtual() {
  const grupos = gruposDeProvas();
  // aceita também o id de uma prova só (escolha salva na versão anterior)
  return grupos.find((g) => g.chave === provaLancar) ||
    grupos.find((g) => g.partes.some((p) => p.id === provaLancar)) ||
    grupos[0] || null;
}

const curto = (p) => p.label.replace(/^prova\s*/i, "");

function dicaLancar(partes) {
  const linhas = partes.map((p) => {
    if (p.tipo === "tempo") {
      const cap = capDaProva(p);
      return `${p.label}: tempo em mm:ss (ex.: 12:34). ` +
        (num(cap) ? `Não terminou no cap de ${fmtTempo(cap)}? ` : "Não terminou no time cap? ") +
        "Digite CAP+ e as reps que faltaram (ex.: CAP+12).";
    }
    const ex = p.tipo === "carga" ? "pode usar vírgula, ex.: 82,5" : `sem ponto de milhar, ex.: ${p.tipo === "metros" ? "3250" : "120"}`;
    return `${p.label}: ${TIPOS[p.tipo].nome.toLowerCase()} (${TIPOS[p.tipo].dica}; ${ex}).`;
  });
  linhas.push(partes.length > 1
    ? `Enter vai da ${curto(partes[0])} para a ${curto(partes[1])} e depois para a próxima equipe.`
    : "Enter pula para a próxima equipe.");
  return linhas.join("\n");
}

function renderLancar(equipes, daCat, porId) {
  const grupos = gruposDeProvas();
  const g = grupoAtual();
  if (!g) return;
  provaLancar = g.chave;

  // Seletor: uma opção por prova (as partes A e B ficam juntas)
  const sel = $("sel-prova-lancar");
  const kOpts = grupos.map((x) => x.chave + x.partes.map((p) => p.label + p.tipo + p.publicada).join()).join("|");
  if (sel.dataset.k !== kOpts) {
    sel.innerHTML = "";
    grupos.forEach((x) => {
      const o = document.createElement("option");
      o.value = x.chave;
      const pub = x.partes.filter((p) => p.publicada).length;
      const detalhe = x.partes.length > 1
        ? x.partes.map((p) => `${curto(p)} ${TIPOS[p.tipo].nome}`).join(" + ")
        : TIPOS[x.partes[0].tipo].nome;
      o.textContent = `${x.nome} · ${detalhe}` +
        (pub === x.partes.length ? " · publicada" : pub ? " · publicada em parte" : "");
      sel.appendChild(o);
    });
    sel.dataset.k = kOpts;
  }
  if (document.activeElement !== sel) sel.value = g.chave;

  const partes = g.partes;
  const nome = catAdmin === "dupla" ? "duplas" : "trios";
  const prog = $("lancar-prog");
  const contas = partes.map((p) => [p, daCat.filter((a) => num((a.resultados || {})[p.id])).length]);
  prog.textContent = partes.length > 1
    ? contas.map(([p, n]) => `${curto(p)}: ${n}/${daCat.length}`).join(" · ") + ` ${nome}`
    : `${contas[0][1]} de ${daCat.length} ${catAdmin === "dupla" ? "duplas lançadas" : "trios lançados"}`;
  prog.classList.toggle("ok", daCat.length > 0 && contas.every(([, n]) => n === daCat.length));
  $("lancar-dica").textContent = dicaLancar(partes);

  // Publicar: as partes vão juntas
  const todasPub = partes.every((p) => p.publicada);
  const algumaPub = partes.some((p) => p.publicada);
  const cb = $("cb-lancar-pub");
  cb.checked = todasPub;
  cb.indeterminate = algumaPub && !todasPub;
  $("lancar-pub").classList.toggle("on", todasPub);
  const nomes = partes.map((p) => p.label).join(" e ");
  $("lancar-pub-txt").textContent = todasPub
    ? `${nomes} ${partes.length > 1 ? "publicadas" : "publicada"} no ranking do site`
    : algumaPub
      ? `Só parte publicada (${partes.filter((p) => p.publicada).map((p) => p.label).join(", ")}). Marque para publicar ${nomes}`
      : `Publicar ${nomes} no ranking do site (marque quando todas as baterias estiverem lançadas)`;

  // Recria as linhas só quando muda a prova, a aba ou a lista de equipes (sem perder o que está sendo digitado)
  const box = $("lancar-lista");
  box.style.setProperty("--partes", partes.length);
  box.classList.toggle("multi", partes.length > 1);
  const chave = [...partes.map((p) => p.id + p.tipo + p.limite), catAdmin, ...equipes.map((a) => a.id)].join("|");
  if (chave !== lancarChave) {
    const ativo = document.activeElement;
    let foco = null;
    for (const [id, r] of lancarRows) {
      for (const [pid, c] of Object.entries(r.cels)) if (c.inp === ativo) foco = { id, pid, valor: ativo.value };
    }
    lancarChave = chave;
    box.innerHTML = "";
    lancarRows.clear();
    if (partes.length > 1) {
      // Cabeçalho das colunas
      const cab = el("div", "ln ln-cab");
      cab.appendChild(el("span", "ln-info", "Equipe"));
      partes.forEach((p) => cab.appendChild(el("span", "ln-cab-p", `${p.label} · ${TIPOS[p.tipo].nome}`)));
      box.appendChild(cab);
    }
    equipes.forEach((a) => {
      const r = criarLinhaLancar(a.id, partes);
      lancarRows.set(a.id, r);
      box.appendChild(r.root);
    });
    if (foco && lancarRows.has(foco.id) && lancarRows.get(foco.id).cels[foco.pid]) {
      const inp = lancarRows.get(foco.id).cels[foco.pid].inp;
      inp.value = foco.valor;
      inp.focus();
    }
  }
  equipes.forEach((a) => atualizarLinhaLancar(lancarRows.get(a.id), porId.get(a.id), partes));
}

function criarLinhaLancar(id, partes) {
  const root = el("div", "ln");
  const info = el("div", "ln-info");
  const nome = el("span", "ln-nome");
  const mem = el("span", "ln-mem");
  info.append(nome, mem);
  root.appendChild(info);

  const cels = {};
  partes.forEach((p) => {
    const cel = el("div", "ln-cel");
    if (partes.length > 1) cel.appendChild(el("span", "ln-parte", curto(p)));
    const inp = document.createElement("input");
    inp.type = "text";
    inp.inputMode = p.tipo === "tempo" ? "text" : "decimal";
    inp.autocomplete = "off";
    inp.enterKeyHint = "next";
    inp.placeholder = p.tipo === "tempo" ? "mm:ss" : TIPOS[p.tipo].placeholder; // a dica acima explica o CAP
    inp.addEventListener("input", () => inp.classList.toggle("ok", inp.value.trim() !== ""));
    inp.addEventListener("change", () => salvarCampo(id, "resultados", p, inp));
    inp.addEventListener("keydown", (e) => {
      if (e.key !== "Enter") return;
      e.preventDefault();
      const todos = [...$("lancar-lista").querySelectorAll("input")];
      const prox = todos[todos.indexOf(inp) + 1];
      if (prox) { prox.focus(); prox.select(); } else inp.blur();
    });
    const meta = el("span", "ln-meta");
    cel.append(inp, meta);
    root.appendChild(cel);
    cels[p.id] = { inp, meta };
  });
  return { root, nome, mem, cels };
}

function atualizarLinhaLancar(r, a, partes) {
  if (!r || !a) return;
  r.nome.textContent = a.nome;
  r.mem.textContent = subtitulo(a);
  let feitas = 0;
  partes.forEach((p) => {
    const c = r.cels[p.id];
    if (!c) return;
    c.inp.setAttribute("aria-label", `Resultado da ${a.nome} na ${p.label}`);
    const res = (a.resultados || {})[p.id];
    if (num(res)) feitas++;
    if (document.activeElement !== c.inp) c.inp.value = num(res) ? paraCampo(p.tipo, res) : "";
    c.inp.classList.toggle("ok", num(res));
    const cap = capDaProva(p);
    const acima = p.tipo === "tempo" && num(res) && !ehCap(res) && num(cap) && res > cap;
    c.inp.classList.toggle("acima-cap", acima);
    c.inp.title = acima ? "Passou do time cap: corrija para CAP+reps" : "";
    const col = (a.colocacao || {})[p.id];
    const ef = (a.pontosEf || {})[p.id];
    c.meta.textContent = col ? `${col}º · ${fmt(ef)} pts` : "";
    c.meta.classList.toggle("top", col === 1);
  });
  r.root.classList.toggle("feito", feitas === partes.length);
}

// =====================================================
//  Sem internet: o Firestore guarda os lançamentos no aparelho e envia quando a conexão volta
// =====================================================
function atualizarConexao() {
  const b = $("conexao");
  const online = navigator.onLine;
  const n = pendentes;
  const qtd = n ? ` ${n} ${n === 1 ? "equipe com lançamento" : "equipes com lançamentos"} aguardando envio.` : "";
  if (!online) {
    b.className = "conexao off";
    b.textContent = "Sem internet. Pode continuar lançando: fica tudo guardado neste aparelho e vai para o site quando a conexão voltar." +
      qtd + " Não feche nem recarregue esta página até a internet voltar.";
    b.hidden = false;
  } else if (n) {
    b.className = "conexao env";
    b.textContent = "Enviando…" + qtd;
    b.hidden = false;
  } else {
    b.hidden = true;
  }
}
window.addEventListener("online", atualizarConexao);
window.addEventListener("offline", atualizarConexao);
