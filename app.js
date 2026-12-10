import { firebaseConfig } from './firebase-config.js';
import { initializeApp } from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js';
import { getAuth, onAuthStateChanged, signInWithEmailAndPassword, createUserWithEmailAndPassword, signOut } from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js';
import { getFirestore, doc, getDoc, setDoc, updateDoc, deleteDoc, addDoc, collection, onSnapshot, query, where, writeBatch } from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js';

const auth = getAuth(initializeApp(firebaseConfig)), db = getFirestore(auth.app);
const $ = s => document.querySelector(s), NM = { C: 'CROSS', H: 'HYROX', K: 'KIDS' };
const DIAS = ['Domingo', 'Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado'];
const PLANOS = ['', 'Cross 4 aulas', 'Cross 6 aulas', 'Hyrox 4 aulas', 'Cross + Hyrox', 'Cross Kids 3 aulas'];
const CICLOS = ['mensal', 'trimestral', 'semestral'];
let me = null, cfg = { capDefault: 12, checkinMin: 30 }, classes = [], resv = [], users = [], tab = 'hoje', unsubs = [], pend = null;
const pad = n => String(n).padStart(2, '0');
const today = () => { const d = new Date(); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; };
const isStaff = () => me && ['admin', 'coach'].includes(me.role), isAdmin = () => me && me.role == 'admin';
const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const msg = t => { const e = $('#toast'); e.textContent = t; e.classList.add('show'); setTimeout(() => e.classList.remove('show'), 2500); };

// ---------- Login ----------
function login(signup = false) {
  $('#app').innerHTML = `<form class="login card" id="f"><div class="logo" style="font-size:26px">CROSS <span>EVOLUTION</span></div>
  ${signup ? '<input name="nome" placeholder="Nome completo" required><input name="tel" placeholder="Telefone (WhatsApp)">' : ''}
  <input name="email" type="email" placeholder="E-mail" required><input name="senha" type="password" placeholder="Senha (mín. 6)" required minlength="6">
  <button>${signup ? 'Criar conta' : 'Entrar'}</button><button type="button" class="o" id="sw">${signup ? 'Já tenho conta' : 'Criar conta de aluno'}</button></form>`;
  $('#sw').onclick = () => login(!signup);
  $('#f').onsubmit = async e => {
    e.preventDefault(); const f = Object.fromEntries(new FormData(e.target));
    try {
      if (signup) { pend = { nome: f.nome, telefone: f.tel }; await createUserWithEmailAndPassword(auth, f.email, f.senha); }
      else await signInWithEmailAndPassword(auth, f.email, f.senha);
    } catch (err) { msg('Erro: ' + err.code.replace('auth/', '')); }
  };
}
onAuthStateChanged(auth, async u => {
  unsubs.forEach(f => f()); unsubs = [];
  if (!u) { me = null; return login(); }
  const r = doc(db, 'users', u.uid); let s = await getDoc(r);
  if (!s.exists()) { await setDoc(r, { nome: pend?.nome || u.email.split('@')[0], telefone: pend?.telefone || '', email: u.email, role: 'aluno', plano: '', ciclo: 'mensal', ativo: true, entrada: today() }); s = await getDoc(r); }
  me = { id: u.uid, ...s.data() }; start();
});

// ---------- Dados em tempo real ----------
function start() {
  const sub = (q, fn) => unsubs.push(onSnapshot(q, s => { fn(s); render(); }, e => msg('Sem permissão/erro: ' + e.code)));
  sub(doc(db, 'settings', 'config'), s => { if (s.exists()) cfg = { ...cfg, ...s.data() }; });
  sub(collection(db, 'classes'), s => classes = s.docs.map(d => ({ id: d.id, ...d.data() })));
  sub(query(collection(db, 'reservations'), where('date', '==', today())), s => resv = s.docs.map(d => ({ id: d.id, ...d.data() })));
  if (isStaff()) sub(collection(db, 'users'), s => users = s.docs.map(d => ({ id: d.id, ...d.data() })));
}
setInterval(() => me && render(), 30000); // atualiza o fechamento do check-in

// ---------- Telas ----------
function render() {
  if (!me) return;
  const tabs = [['hoje', 'Aulas de hoje']].concat(isStaff() ? [['alunos', 'Alunos']] : [], isAdmin() ? [['grade', 'Grade e regras']] : []);
  const body = { hoje, alunos, grade }[tab] || hoje;
  $('#app').innerHTML = `<header><div class="logo">CROSS <span>EVOLUTION</span></div><div><span class="mut">${esc(me.nome)} · ${me.role}</span> <button class="o" data-a="out">Sair</button></div></header>
  <nav>${tabs.map(t => `<button class="${tab == t[0] ? 'on' : ''}" data-t="${t[0]}">${t[1]}</button>`).join('')}</nav><main>${body()}</main>`;
}
function hoje() {
  const now = Date.now(), dow = new Date().getDay(), list = classes.filter(c => c.dia == dow).sort((a, b) => a.hora.localeCompare(b.hora));
  if (!list.length) return `<div class="card mut">Nenhuma aula hoje (${DIAS[dow]}). ${isAdmin() ? 'Vá em "Grade e regras" e carregue a grade.' : ''}</div>`;
  return list.map(c => {
    const [h, m] = c.hora.split(':'), st = new Date().setHours(+h, +m, 0, 0), limite = st - cfg.checkinMin * 60000, closed = now > limite, cap = +c.cap || +cfg.capDefault;
    const rs = resv.filter(r => r.classId == c.id), ok = rs.filter(r => r.status != 'espera'), ci = ok.filter(r => r.status == 'checkin'), w = rs.filter(r => r.status == 'espera').sort((a, b) => a.t - b.t);
    const mine = rs.find(r => r.uid == me.id), full = ok.length >= cap, lim = new Date(limite);
    let b = '';
    if (mine?.status == 'checkin') b = '<span class="ok">✓ Check-in feito</span>';
    else if (closed) b = `<span class="bad">Check-in/agendamento encerrado</span>`;
    else if (mine?.status == 'agendado') b = `<button data-a="ci" data-r="${mine.id}">Fazer check-in</button> <button class="o" data-a="del" data-r="${mine.id}">Cancelar</button>`;
    else if (mine?.status == 'espera') b = `<span class="mut">Lista de espera: ${w.findIndex(x => x.id == mine.id) + 1}º</span> <button class="o" data-a="del" data-r="${mine.id}">Sair da lista</button>`;
    else b = full ? `<button class="o" data-a="wait" data-c="${c.id}">Entrar na lista de espera</button>` : `<button data-a="book" data-c="${c.id}">Agendar</button>`;
    return `<div class="card"><div class="row"><h3>${c.hora} ${NM[c.tipo]}</h3><b class="${full ? 'bad' : ''}">${ok.length}/${cap}${full ? ' · lotada' : ''}</b></div>
    <div class="cap"><div style="width:${Math.min(100, ok.length / cap * 100)}%"></div></div>
    <div class="mut" style="font-size:13px">${ci.length} no check-in · ${ok.length - ci.length} agendados · ${w.length} na espera · fecha às ${pad(lim.getHours())}:${pad(lim.getMinutes())}</div>
    <div style="margin:8px 0">${ok.map(r => `<span class="n ${r.status == 'checkin' ? 'ci' : ''}" ${isStaff() ? `data-a="tog" data-r="${r.id}" style="cursor:pointer"` : ''}>${r.status == 'checkin' ? '✓ ' : ''}${esc(r.nome)}</span>`).join('') || '<span class="mut">Ninguém agendado ainda.</span>'}
    ${w.map((r, i) => `<span class="n w">${i + 1}º espera: ${esc(r.nome)}</span>`).join('')}</div>${b}</div>`;
  }).join('') + (isStaff() ? '<p class="mut">Coach/admin: toque em um nome para marcar ou desmarcar o check-in.</p>' : '');
}
function alunos() {
  const opt = (a, v) => a.map(x => `<option ${x == v ? 'selected' : ''}>${x}</option>`).join('');
  return `<div class="card wrap"><table><thead><tr><th>Aluno</th><th>Contato</th><th>Plano</th><th>Ciclo</th><th>Ativo</th><th>Perfil</th></tr></thead><tbody>${users.sort((a, b) => a.nome.localeCompare(b.nome)).map(u => `<tr><td><b>${esc(u.nome)}</b><br><span class="mut">desde ${u.entrada || '-'}</span></td><td>${esc(u.telefone)}<br><span class="mut">${esc(u.email)}</span></td>
  <td><select data-u="${u.id}" data-f="plano">${opt(PLANOS, u.plano)}</select></td><td><select data-u="${u.id}" data-f="ciclo">${opt(CICLOS, u.ciclo)}</select></td>
  <td><input type="checkbox" data-u="${u.id}" data-f="ativo" ${u.ativo ? 'checked' : ''}></td><td>${isAdmin() ? `<select data-u="${u.id}" data-f="role">${opt(['aluno', 'coach', 'admin'], u.role)}</select>` : u.role}</td></tr>`).join('')}</tbody></table></div>
  <p class="mut">Novos alunos criam a própria conta na tela de login; aqui você define plano, ciclo e perfil.</p>`;
}
function grade() {
  return `<div class="card"><h3>Regras</h3><div class="row" style="margin-top:8px"><label>Limite padrão por horário <input type="number" min="1" value="${cfg.capDefault}" data-cfg="capDefault" style="width:70px"></label>
  <label>Check-in até (min antes) <input type="number" min="0" value="${cfg.checkinMin}" data-cfg="checkinMin" style="width:70px"></label></div></div>
  <div class="card"><div class="row"><h3>Grade semanal</h3><button data-a="seed">Carregar grade Cross Evolution</button></div>
  <form id="nc" class="row" style="margin:10px 0"><select name="dia">${DIAS.map((d, i) => `<option value="${i}">${d}</option>`).join('')}</select><input name="hora" type="time" required><select name="tipo">${Object.entries(NM).map(([k, v]) => `<option value="${k}">${v}</option>`).join('')}</select><button>Adicionar aula</button></form>
  ${[1, 2, 3, 4, 5, 6, 0].map(d => `<h3 style="font-size:13px;color:var(--y);margin-top:12px">${DIAS[d]}</h3>${classes.filter(c => c.dia == d).sort((a, b) => a.hora.localeCompare(b.hora)).map(c => `<div class="row" style="padding:4px 0"><span>${c.hora} ${NM[c.tipo]}</span><span>limite <input type="number" min="1" placeholder="${cfg.capDefault}" value="${c.cap || ''}" data-cl="${c.id}" style="width:70px"> <button class="o" data-a="rm" data-c="${c.id}">Remover</button></span></div>`).join('')}`).join('')}</div>`;
}

// ---------- Ações ----------
const closedNow = c => { const [h, m] = c.hora.split(':'); return Date.now() > new Date().setHours(+h, +m, 0, 0) - cfg.checkinMin * 60000; };
async function reserve(cid, wait) {
  const c = classes.find(x => x.id == cid); if (closedNow(c)) return msg('Prazo encerrado');
  const ok = resv.filter(r => r.classId == cid && r.status != 'espera').length, cap = +c.cap || +cfg.capDefault;
  if (!wait && ok >= cap) return msg('Turma lotada. Entre na lista de espera.');
  await setDoc(doc(db, 'reservations', `${today()}_${cid}_${me.id}`), { classId: cid, date: today(), uid: me.id, nome: me.nome, status: wait ? 'espera' : 'agendado', t: Date.now() });
  msg(wait ? 'Você entrou na lista de espera' : 'Agendado!');
}
async function remove(rid) {
  const r = resv.find(x => x.id == rid), c = classes.find(x => x.id == r.classId); await deleteDoc(doc(db, 'reservations', rid));
  if (r.status != 'espera') { // promove o primeiro da fila
    const ok = resv.filter(x => x.classId == r.classId && x.status != 'espera' && x.id != rid).length, prox = resv.filter(x => x.classId == r.classId && x.status == 'espera').sort((a, b) => a.t - b.t)[0];
    if (prox && ok < (+c.cap || +cfg.capDefault)) await updateDoc(doc(db, 'reservations', prox.id), { status: 'agendado' });
  }
  msg('Cancelado');
}
async function seed() {
  const std = ['06:00 C', '07:00 C', '08:00 C', '09:00 C', '16:00 C', '17:00 C', '18:00 C', '19:10 K', '19:00 C', '20:00 C'], alt = k => ['06:00 C', '07:00 H', '08:00 C', '09:00 H', '16:00 C', '17:00 H', '18:00 H', k, '19:00 C', '20:00 C'];
  const g = { 1: alt('18:10 K'), 2: std, 3: alt('18:10 K'), 4: std, 5: alt('18:10 K'), 6: ['07:00 H', '08:00 K', '09:00 C'] };
  if (classes.length && !confirm('Já existe grade. Adicionar mesmo assim (pode duplicar)?')) return;
  const b = writeBatch(db); Object.entries(g).forEach(([d, l]) => l.forEach(s => { const [h, t] = s.split(' '); b.set(doc(collection(db, 'classes')), { dia: +d, hora: h, tipo: t }); })); await b.commit(); msg('Grade carregada!');
}
document.addEventListener('click', async e => {
  const b = e.target.closest('[data-a],[data-t]'); if (!b) return;
  if (b.dataset.t) { tab = b.dataset.t; return render(); }
  const { a, c, r } = b.dataset;
  try {
    if (a == 'out') signOut(auth);
    else if (a == 'book') await reserve(c, false);
    else if (a == 'wait') await reserve(c, true);
    else if (a == 'del') await remove(r);
    else if (a == 'ci') { await updateDoc(doc(db, 'reservations', r), { status: 'checkin' }); msg('Check-in feito! Bom treino 💪'); }
    else if (a == 'tog') { const x = resv.find(y => y.id == r); await updateDoc(doc(db, 'reservations', r), { status: x.status == 'checkin' ? 'agendado' : 'checkin' }); }
    else if (a == 'seed') await seed();
    else if (a == 'rm') await deleteDoc(doc(db, 'classes', c));
  } catch (err) { msg('Erro: ' + err.code); }
});
document.addEventListener('change', async e => {
  const t = e.target;
  try {
    if (t.dataset.u) await updateDoc(doc(db, 'users', t.dataset.u), { [t.dataset.f]: t.type == 'checkbox' ? t.checked : t.value });
    else if (t.dataset.cfg) await setDoc(doc(db, 'settings', 'config'), { [t.dataset.cfg]: +t.value }, { merge: true });
    else if (t.dataset.cl) await updateDoc(doc(db, 'classes', t.dataset.cl), { cap: t.value ? +t.value : null });
    else return; msg('Salvo');
  } catch (err) { msg('Erro: ' + err.code); }
});
document.addEventListener('submit', async e => {
  if (e.target.id != 'nc') return; e.preventDefault(); const f = Object.fromEntries(new FormData(e.target));
  await addDoc(collection(db, 'classes'), { dia: +f.dia, hora: f.hora, tipo: f.tipo }); msg('Aula adicionada');
});
