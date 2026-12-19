const $ = (s, r = document) => r.querySelector(s);
const color = i => `hsl(${(i * 67 + 205) % 360} 62% 42%)`;

const EXAMPLES = [
  [["P1",0,10,3],["P2",1,1,1],["P3",2,2,4],["P4",3,1,5],["P5",4,5,2]],
  [["P1",2,4,2],["P2",3,3,1],["P3",12,2,3],["P4",13,3,1]],
  [["P1",0,7,3],["P2",2,4,1],["P3",4,1,4],["P4",5,4,2],["P5",6,3,1]]
];

/* ---------- Tabel input ---------- */
function addRow(p = []) {
  const tbody = $("#inputTable tbody");
  const n = tbody.rows.length + 1;
  const tr = tbody.insertRow();
  tr.innerHTML = `
    <td><input class="form-control" value="${p[0] ?? "P" + n}" aria-label="Nama proses"></td>
    <td><input type="number" min="0" class="form-control" value="${p[1] ?? 0}" aria-label="Arrival time"></td>
    <td><input type="number" min="1" class="form-control" value="${p[2] ?? 1}" aria-label="Burst time"></td>
    <td><input type="number" class="form-control" value="${p[3] ?? 1}" aria-label="Prioritas"></td>
    <td><button class="btn btn-sm btn-outline-danger" aria-label="Hapus baris"><i class="bi bi-trash"></i></button></td>`;
  tr.querySelector("button").onclick = () => tr.remove();
}
function loadRows(list) {
  $("#inputTable tbody").innerHTML = "";
  list.forEach(addRow);
}

function readInput() {
  const rows = [...$("#inputTable tbody").rows];
  if (!rows.length) return { error: "Tambahkan minimal satu proses." };
  const names = new Set(), ps = [];
  for (const [i, r] of rows.entries()) {
    const [a, b, c, d] = [...r.querySelectorAll("input")].map(x => x.value.trim());
    const at = +b, bt = +c, pr = +d;
    if (!a) return { error: `Baris ${i + 1}: nama proses kosong.` };
    if (names.has(a)) return { error: `Nama proses "${a}" dipakai dua kali.` };
    if (![at, bt, pr].every(Number.isInteger) || b === "" || c === "" || d === "")
      return { error: `Baris ${i + 1}: AT, BT, dan prioritas harus bilangan bulat.` };
    if (at < 0) return { error: `${a}: AT tidak boleh negatif.` };
    if (bt < 1) return { error: `${a}: BT minimal 1.` };
    names.add(a);
    ps.push({ name: a, at, bt, pr });
  }
  return { ps };
}

/* ---------- Simulasi ---------- */
function simulate(ps, preemptive, lowFirst) {
  const P = ps.map((p, i) => ({ ...p, i, rem: p.bt, st: null, ct: null }));
  const seg = [], steps = [];
  let t = 0, done = 0, cur = null;

  const better = (a, b) => {
    if (a.pr !== b.pr) return lowFirst ? a.pr < b.pr : a.pr > b.pr;
    if (a.at !== b.at) return a.at < b.at;
    return a.i < b.i;
  };
  const addSeg = (p, s, e) => {
    const l = seg[seg.length - 1];
    if (l && l.p === p && l.e === s) l.e = e; else seg.push({ p, s, e });
  };
  const list = arr => arr.map(p => `${p.name}(pr ${p.pr})`).join(", ");
  const rule = lowFirst ? "angka terkecil" : "angka terbesar";

  while (done < P.length) {
    const ready = P.filter(p => p.rem > 0 && p.at <= t);
    if (!ready.length) {
      const nxt = Math.min(...P.filter(p => p.rem > 0).map(p => p.at));
      addSeg(null, t, nxt);
      steps.push(`<span class="tag">t=${t}</span>Belum ada proses yang tiba, CPU <b>idle</b> sampai t=${nxt}.`);
      t = nxt; cur = null; continue;
    }
    if (!cur || preemptive) {
      const best = ready.reduce((a, b) => (better(b, a) ? b : a));
      if (best !== cur) {
        let why = ready.length === 1
          ? `Hanya ${best.name} yang siap.`
          : `${best.name} dipilih karena prioritasnya ${best.pr} (${rule} = prioritas tertinggi)${
              ready.some(x => x !== best && x.pr === best.pr) ? ", seri dipecahkan dengan AT terkecil" : ""}.`;
        const pre = cur ? `<span class="warn">${cur.name} di-preempt</span> (sisa ${cur.rem}). ` : "";
        steps.push(`<span class="tag">t=${t}</span>${pre}Antrean siap: ${list(ready)}. ${why}`);
        cur = best;
      }
    }
    if (cur.st === null) cur.st = t;
    const run = preemptive ? 1 : cur.rem;
    addSeg(cur, t, t + run);
    t += run; cur.rem -= run;
    if (cur.rem === 0) {
      cur.ct = t; done++;
      steps.push(`<span class="tag">t=${t}</span>${cur.name} selesai (CT = ${t}).`);
      cur = null;
    }
  }
  P.forEach(p => { p.tat = p.ct - p.at; p.wt = p.tat - p.bt; p.rt = p.st - p.at; });
  return { P, seg, steps, low: lowFirst, pre: preemptive };
}

/* ---------- Render ---------- */
function renderGantt(el, seg, animate = true, total) {
  const end = total ?? seg[seg.length - 1].e;
  const cut = seg.length ? seg[seg.length - 1].e : 0;
  let h = `<div class="gantt-scroll"><div class="gantt ${animate ? "" : "static"}" style="min-width:${Math.max(end * 34, 0)}px">`;
  seg.forEach((g, i) => {
    const d = g.e - g.s;
    const style = g.p ? `background:${color(g.p.i)}` : "";
    h += `<div class="g-seg" style="flex-grow:${d};--i:${i}">
      <div class="g-bar ${g.p ? "" : "idle"}" style="${style};--i:${i}" title="${g.p ? g.p.name : "Idle"}: ${g.s}–${g.e}">${g.p ? g.p.name : "Idle"}</div>
      <span class="g-t">${g.s}</span>${i === seg.length - 1 ? `<span class="g-t end">${g.e}</span>` : ""}</div>`;
  });
  if (cut < end) h += `<div class="g-seg" style="flex-grow:${end - cut}"><div class="g-bar ghost"></div></div>`;
  el.innerHTML = h + "</div></div>";
}

const avg = (a, k) => a.reduce((s, p) => s + p[k], 0) / a.length;
const f = x => (Math.round(x * 100) / 100).toString();

function render(res, mode, lowFirst) {
  const { P, seg, steps } = res;
  const n = P.length, endT = seg[seg.length - 1].e;
  const minAT = Math.min(...P.map(p => p.at));
  const busy = P.reduce((s, p) => s + p.bt, 0);

  const stats = [
    ["AWT", f(avg(P, "wt")), "Rata-rata waiting time", 1],
    ["ATAT", f(avg(P, "tat")), "Rata-rata turnaround time", 1],
    ["ART", f(avg(P, "rt")), "Rata-rata response time", 0],
    ["CPU", f(busy / (endT - minAT) * 100) + "%", "Utilisasi CPU", 0],
    ["TP", f(n / (endT - minAT)), "Throughput (proses/satuan waktu)", 0]
  ];
  $("#stats").innerHTML = stats.map(s =>
    `<div class="col-6 col-md"><div class="stat ${s[3] ? "main" : ""}"><div class="v">${s[1]}</div><div class="l"><b>${s[0]}</b> · ${s[2]}</div></div></div>`).join("");

  renderGantt($("#gantt"), seg);

  $("#resTable").innerHTML = `
    <thead><tr><th>Proses</th><th>AT</th><th>BT</th><th>Prioritas</th><th>ST</th><th>CT</th><th>TAT</th><th>WT</th><th>RT</th></tr></thead>
    <tbody>${P.map(p => `<tr><td><span class="pid-dot" style="background:${color(p.i)}"></span>${p.name}</td>
      <td>${p.at}</td><td>${p.bt}</td><td>${p.pr}</td><td>${p.st}</td><td>${p.ct}</td><td>${p.tat}</td><td>${p.wt}</td><td>${p.rt}</td></tr>`).join("")}</tbody>
    <tfoot><tr><td colspan="6" class="text-end">Rata-rata</td><td>ATAT ${f(avg(P, "tat"))}</td><td>AWT ${f(avg(P, "wt"))}</td><td>ART ${f(avg(P, "rt"))}</td></tr></tfoot>`;

  $("#steps").innerHTML =
    `<li>Mode <b>${mode === "pre" ? "Preemptive" : "Non-preemptive"}</b>, ${lowFirst ? "angka kecil" : "angka besar"} = prioritas tinggi.</li>` +
    steps.map(s => `<li>${s}</li>`).join("");

  const sum = k => P.map(p => p[k]).join(" + ");
  $("#formulas").innerHTML = P.map(p => `
    <div class="f-item"><b><span class="pid-dot" style="background:${color(p.i)}"></span>${p.name}</b>
      (ST = ${p.st}, CT = ${p.ct})<br>
      <code>TAT = CT − AT = ${p.ct} − ${p.at} = ${p.tat}</code><br>
      <code>WT = TAT − BT = ${p.tat} − ${p.bt} = ${p.wt}</code><br>
      <code>RT = ST − AT = ${p.st} − ${p.at} = ${p.rt}</code></div>`).join("") + `
    <div class="f-item"><code>AWT = (${sum("wt")}) ÷ ${n} = ${f(avg(P, "wt"))}</code><br>
      <code>ATAT = (${sum("tat")}) ÷ ${n} = ${f(avg(P, "tat"))}</code><br>
      <code>ART = (${sum("rt")}) ÷ ${n} = ${f(avg(P, "rt"))}</code></div>`;
}

function calculate() {
  const box = $("#alertBox");
  const { ps, error } = readInput();
  if (error) {
    box.innerHTML = `<div class="alert alert-danger py-2" role="alert"><i class="bi bi-exclamation-triangle me-1"></i>${error}</div>`;
    return;
  }
  box.innerHTML = "";
  const mode = document.querySelector("[name=mode]:checked").value;
  const lowFirst = $("#rule").value === "low";
  const res = simulate(ps, mode === "pre", lowFirst);
  render(res, mode, lowFirst);
  glossify($("#result"));
  bump("hitung");
  simSet(res);
  $("#empty").classList.add("d-none");
  $("#result").classList.remove("d-none");
  $("#hasil").scrollIntoView({ behavior: "smooth" });
}

/* ---------- Event ---------- */
$("#btnCalc").onclick = calculate;
$("#btnAdd").onclick = () => addRow();
$("#btnReset").onclick = () => { loadRows([]); addRow(); $("#alertBox").innerHTML = ""; };
$("#btnRand").onclick = () => {
  const r = (a, b) => a + Math.floor(Math.random() * (b - a + 1));
  loadRows(Array.from({ length: r(4, 6) }, (_, i) => ["P" + (i + 1), r(0, 8), r(1, 8), r(1, 6)]));
};
document.querySelectorAll("[data-ex]").forEach(b => b.onclick = () => {
  const i = +b.dataset.ex;
  loadRows(EXAMPLES[i]);
  if (i === 2) $("#mPre").checked = true; else $("#mNon").checked = true;
});
$("#btnReplay").onclick = () => {
  const g = $("#gantt"); const html = g.innerHTML; g.innerHTML = ""; void g.offsetWidth; g.innerHTML = html;
};

/* ---------- Awal ---------- */
loadRows(EXAMPLES[0]);
(function hero() {
  const ps = EXAMPLES[0].map(([name, at, bt, pr]) => ({ name, at, bt, pr }));
  renderGantt($("#heroGantt"), simulate(ps, false, true).seg);
})();

const rnd = (a, b) => a + Math.floor(Math.random() * (b - a + 1));
const chip = p => `<span class="pchip" style="background:${color(p.i)}">${p.name}</span>`;

/* ================= 1. SIMULASI LANGKAH DEMI LANGKAH ================= */
const SIM = { res: null, t: 0, end: 0, timer: null, guess: false, revealed: false, fb: "", gScore: 0, gTot: 0 };
const simDone = (p, t) => SIM.res.seg.reduce((s, g) => g.p === p ? s + Math.max(0, Math.min(g.e, t) - g.s) : s, 0);
const simRun = t => { const g = SIM.res.seg.find(g => g.s <= t && t < g.e); return g ? g.p : null; };

const segAt = t => SIM.res.seg.find(g => g.s <= t && t < g.e);
function simSet(res) {
  SIM.res = res; SIM.end = res.seg[res.seg.length - 1].e;
  $("#simRange").max = SIM.end;
  simRestart();
}
function simRestart() { stopSim(); SIM.t = 0; SIM.revealed = false; SIM.fb = ""; SIM.gScore = 0; SIM.gTot = 0; simDraw(); }
function simDraw() {
  const { P, seg, low } = SIM.res, t = SIM.t, G = SIM.guess;
  const run = simRun(t), hide = G && !SIM.revealed && t < SIM.end;
  const better = (a, b) => a.pr !== b.pr ? (low ? a.pr - b.pr : b.pr - a.pr) : a.at - b.at || a.i - b.i;
  const cand = P.filter(p => p.at <= t && simDone(p, t) < p.bt).sort(better);
  const ready = cand.filter(p => p !== run);
  const fin = P.filter(p => p.ct <= t);
  const tag = p => `<span class="pchip" style="background:${color(p.i)}">${p.name} · pr ${p.pr}</span>`;

  $("#simClock").textContent = t;
  $("#simRange").value = t;
  $("#simCpu").innerHTML = hide ? "?" : run ? chip(run) : (t >= SIM.end ? "Selesai" : "Idle");
  const sr = hide ? cand : ready;
  $("#simReady").innerHTML = sr.length ? sr.map(tag).join("") : '<span class="none">kosong</span>';
  $("#simDone").innerHTML = fin.length ? fin.map(chip).join("") : '<span class="none">belum ada</span>';

  const sg = segAt(t);
  const upto = G ? (hide ? t : (sg ? sg.e : t)) : t;
  renderGantt($("#simGantt"), seg.filter(g => g.s < upto).map(g => ({ ...g, e: Math.min(g.e, upto) })), false, SIM.end);

  const L = [];
  const arr = P.filter(p => p.at === t);
  if (arr.length) L.push(`<b>${arr.map(p => p.name).join(", ")}</b> tiba (pr ${arr.map(p => p.pr).join(", ")}).`);
  const prev = t > 0 ? simRun(t - 1) : null;
  if (prev && prev.ct === t) L.push(`${prev.name} selesai, CT = ${t}.`);
  else if (prev && prev !== run) L.push(`<span class="text-danger fw-semibold">${prev.name} di-preempt</span> dengan sisa ${prev.bt - simDone(prev, t)}.`);
  if (t >= SIM.end) L.push("Semua proses selesai. Lihat tabel hasil di halaman Kalkulator untuk TAT, WT, dan RT.");
  else if (!run) L.push("Belum ada proses yang siap, CPU idle.");
  else if (prev === run) L.push(`${run.name} melanjutkan eksekusi (sisa ${run.bt - simDone(run, t)}).`);
  else if (!ready.length) L.push(`Hanya ${run.name} yang siap, jadi ia dijalankan.`);
  else L.push(`Antrean: ${[run, ...ready].map(p => `${p.name}(pr ${p.pr})`).join(", ")}. ${run.name} dipilih karena prioritasnya paling tinggi${ready.some(p => p.pr === run.pr) ? " dan AT-nya paling kecil di antara yang seri" : ""}.`);
  $("#simCaption").innerHTML = hide
    ? `Tebak dulu: proses mana yang akan dijalankan CPU pada t = ${t}? Perhatikan antrean dan angka prioritasnya.`
    : (SIM.fb ? `<b>${SIM.fb}</b><br>` : "") + L.join("<br>");

  const qb = $("#simQuiz");
  qb.classList.toggle("d-none", !G);
  if (G) {
    qb.innerHTML = (hide ? `<div class="mb-2 fw-semibold">Siapa yang dijalankan CPU pada t = ${t}?</div><div class="chips">${
      (cand.length ? cand : [null]).map(p => `<button class="pchip" data-i="${p ? p.i : -1}" style="background:${p ? color(p.i) : "#5d6f86"}">${p ? p.name : "Idle"}</button>`).join("")}</div>` : "") +
      `<div class="small text-muted mt-2">Tebakan benar: ${SIM.gScore} dari ${SIM.gTot}</div>`;
    qb.querySelectorAll("button").forEach(b => b.onclick = () => {
      const ok = +b.dataset.i === (run ? run.i : -1);
      SIM.gTot++; if (ok) SIM.gScore++;
      SIM.fb = ok ? "Benar!" : `Belum tepat. Jawabannya ${run ? run.name : "Idle"}.`;
      SIM.revealed = true; simDraw();
    });
  }
  $("#simPrev").disabled = t === 0;
  $("#simNext").disabled = t >= SIM.end || hide;
  $("#simPlay").disabled = G; $("#simRange").disabled = G;
  if (t >= SIM.end) bump("sim");
}
function stopSim() {
  clearInterval(SIM.timer); SIM.timer = null;
  const b = $("#simPlay"); if (b) b.innerHTML = '<i class="bi bi-play-fill"></i> Auto-play';
}
$("#simNext").onclick = () => {
  if (SIM.t >= SIM.end) return;
  if (SIM.guess) { SIM.t = segAt(SIM.t).e; SIM.revealed = false; SIM.fb = ""; } else SIM.t++;
  simDraw();
};
$("#simPrev").onclick = () => {
  if (SIM.t <= 0) return;
  if (SIM.guess) { SIM.t = SIM.res.seg.filter(g => g.s < SIM.t).pop().s; SIM.revealed = true; SIM.fb = ""; } else SIM.t--;
  simDraw();
};
$("#simReset").onclick = simRestart;
$("#simGuess").onchange = e => { SIM.guess = e.target.checked; simRestart(); };
$("#simRange").oninput = e => { SIM.t = +e.target.value; simDraw(); };
$("#simPlay").onclick = () => {
  if (SIM.timer) return stopSim();
  if (SIM.t >= SIM.end) SIM.t = 0;
  $("#simPlay").innerHTML = '<i class="bi bi-pause-fill"></i> Jeda';
  SIM.timer = setInterval(() => { if (SIM.t >= SIM.end) return stopSim(); SIM.t++; simDraw(); if (SIM.t >= SIM.end) stopSim(); }, 900);
};

/* ================= 2. LATIHAN MANDIRI ================= */
let PR = null;
function newPractice() {
  const mode = $("#pracMode").value;
  let ps, res;
  do {
    ps = Array.from({ length: 4 }, (_, i) => ({ name: "P" + (i + 1), at: i ? rnd(0, 6) : 0, bt: rnd(1, 6), pr: rnd(1, 5) }));
    res = simulate(ps, mode === "pre", true);
  } while (res.seg.some(g => !g.p) || res.seg.length > 9);
  PR = { mode, res, seq: [] };
  $("#pracProblem").innerHTML = `<thead><tr><th>Proses</th><th>AT</th><th>BT</th><th>Prioritas</th></tr></thead><tbody>${
    res.P.map(p => `<tr><td>${p.name}</td><td>${p.at}</td><td>${p.bt}</td><td>${p.pr}</td></tr>`).join("")}</tbody>`;
  $("#pracPick").innerHTML = res.P.map(p => `<button class="pchip" style="background:${color(p.i)}" data-n="${p.name}">${p.name}</button>`).join("");
  $("#pracPick").querySelectorAll("button").forEach(b => b.onclick = () => { PR.seq.push(b.dataset.n); drawSeq(); });
  $("#pracTable").innerHTML = `<thead><tr><th>Proses</th><th>AT</th><th>BT</th><th>ST</th><th>CT</th><th>TAT</th><th>WT</th><th>RT</th></tr></thead><tbody>${
    res.P.map((p, i) => `<tr><td>${p.name}</td><td>${p.at}</td><td>${p.bt}</td>${["st", "ct", "tat", "wt", "rt"].map(k => `<td><input type="number" class="form-control" id="pr_${k}_${i}" aria-label="${k.toUpperCase()} ${p.name}"></td>`).join("")}</tr>`).join("")}</tbody>`;
  ["pr_awt", "pr_atat", "pr_art"].forEach(id => { const e = $("#" + id); e.value = ""; e.classList.remove("is-valid", "is-invalid"); });
  $("#pracFb").innerHTML = ""; $("#pracKeyGantt").innerHTML = "";
  drawSeq();
  glossify($("#pracProblem")); glossify($("#pracTable"));
}
function drawSeq() {
  const by = n => PR.res.P.find(p => p.name === n);
  $("#pracSeq").innerHTML = PR.seq.length ? PR.seq.map(n => chip(by(n))).join('<i class="bi bi-chevron-right text-muted"></i>') : '<span class="none">Belum ada. Klik proses di atas.</span>';
}
$("#pracUndo").onclick = () => { PR.seq.pop(); drawSeq(); };
$("#pracClear").onclick = () => { PR.seq = []; drawSeq(); };
$("#pracNew").onclick = newPractice;
$("#pracMode").onchange = newPractice;

function checkPractice() {
  const { P, seg } = PR.res;
  let ok = 0, tot = 1;
  const bad = new Set();
  const gOk = JSON.stringify(PR.seq) === JSON.stringify(seg.map(g => g.p.name));
  if (gOk) ok++;
  P.forEach((p, i) => ["st", "ct", "tat", "wt", "rt"].forEach(k => {
    const el = $(`#pr_${k}_${i}`); tot++;
    const good = el.value !== "" && +el.value === p[k];
    el.classList.toggle("is-valid", good); el.classList.toggle("is-invalid", !good);
    good ? ok++ : bad.add(k);
  }));
  [["awt", avg(P, "wt")], ["atat", avg(P, "tat")], ["art", avg(P, "rt")]].forEach(([k, v]) => {
    const el = $("#pr_" + k); tot++;
    const good = el.value !== "" && Math.abs(+el.value - v) < 0.01;
    el.classList.toggle("is-valid", good); el.classList.toggle("is-invalid", !good);
    good ? ok++ : bad.add(k);
  });
  const hint = {
    st: "ST adalah waktu pertama kali proses berjalan, yaitu ujung kiri balok pertamanya pada Gantt chart.",
    ct: "CT adalah waktu proses selesai, yaitu angka di ujung kanan balok proses terakhirnya pada Gantt chart.",
    tat: "TAT = CT − AT.", wt: "WT = TAT − BT.", rt: "RT = ST − AT, dengan ST waktu pertama kali proses berjalan.",
    art: "ART = jumlah RT ÷ banyak proses.", awt: "AWT = jumlah WT ÷ banyak proses.", atat: "ATAT = jumlah TAT ÷ banyak proses."
  };
  let msg = `<b>Skor: ${ok} dari ${tot}.</b> `;
  if (!gOk) msg += `<br>Urutan Gantt belum tepat. Pada tiap keputusan, pilih proses yang sudah tiba dengan angka prioritas terkecil${PR.mode === "pre" ? ", dan cek apakah ada kedatangan baru yang meng-preempt" : ""}.`;
  bad.forEach(k => msg += `<br>• ${hint[k]}`);
  if (ok === tot && !PR.keyed && !PR.counted) { PR.counted = true; bump("latihan", 1, true); }
  if (ok === tot) msg = `<b>Sempurna, ${ok} dari ${tot} benar!</b> Tekan "Soal baru" untuk lanjut.`;
  $("#pracFb").innerHTML = `<div class="fb ${ok === tot ? "good" : "bad"}">${msg}</div>`;
}
$("#pracCheck").onclick = checkPractice;
$("#pracKey").onclick = () => {
  const { P, seg } = PR.res;
  PR.keyed = true;
  PR.seq = seg.map(g => g.p.name); drawSeq();
  P.forEach((p, i) => ["st", "ct", "tat", "wt", "rt"].forEach(k => { const e = $(`#pr_${k}_${i}`); e.value = p[k]; e.classList.remove("is-invalid"); e.classList.add("is-valid"); }));
  $("#pr_awt").value = f(avg(P, "wt")); $("#pr_atat").value = f(avg(P, "tat")); $("#pr_art").value = f(avg(P, "rt"));
  renderGantt($("#pracKeyGantt"), seg);
  $("#pracFb").innerHTML = `<div class="fb good">Ini kunci jawabannya. Bandingkan dengan Gantt chart di bawah, lalu coba soal baru.</div>`;
};

/* ================= 4. STARVATION & AGING ================= */
const AG = [{ name: "PL", at: 0, bt: 2, pr: 9 }, ...Array.from({ length: 6 }, (_, i) => ({ name: "H" + (i + 1), at: i, bt: 3, pr: 2 }))];
function agingSim(aging, k) {
  const P = AG.map((p, i) => ({ ...p, i, done: false }));
  const seg = []; let t = 0, n = 0;
  while (n < P.length) {
    const ready = P.filter(p => !p.done && p.at <= t);
    const eff = p => aging ? p.pr - Math.floor((t - p.at) / k) : p.pr;
    const b = ready.reduce((a, c) => eff(c) < eff(a) || (eff(c) === eff(a) && c.at < a.at) ? c : a);
    seg.push({ p: b, s: t, e: t + b.bt }); b.st = t; t += b.bt; b.done = true; n++;
  }
  return { P, seg };
}
function drawAging() {
  const k = +$("#agK").value; $("#agKv").textContent = k;
  [[false, "#agOff", "#agOffTxt"], [true, "#agOn", "#agOnTxt"]].forEach(([on, g, tx]) => {
    const r = agingSim(on, k), pl = r.P[0];
    renderGantt($(g), r.seg);
    $(tx).innerHTML = `PL mulai dijalankan pada t = ${pl.st} dan menunggu <b>${pl.st - pl.at}</b> satuan waktu` +
      (on ? (pl.st < agingSim(false, k).P[0].st ? ". Aging berhasil mencegah starvation: PL tidak lagi menunggu paling akhir." : ". Interval terlalu besar, sehingga aging belum berpengaruh. Coba perkecil.") : ". PL baru berjalan setelah semua proses berprioritas tinggi selesai.");
  });
}
$("#agK").oninput = () => { drawAging(); bump("aging"); };

/* ================= 3. KUIS ================= */
const QBANK = [
  { q: "Pada Priority Scheduling, proses mana yang dipilih CPU?", o: ["Yang burst time-nya terkecil", "Yang prioritasnya paling tinggi", "Yang paling lama menunggu", "Yang datang paling akhir"], a: 1, e: "Priority Scheduling memilih proses berdasarkan nilai prioritas, bukan BT atau lama menunggu." },
  { q: "Pada versi preemptive, apa yang terjadi saat proses baru berprioritas lebih tinggi tiba?", o: ["Proses baru menunggu sampai CPU bebas", "Proses yang berjalan dihentikan sementara dan CPU diberikan ke proses baru", "Proses yang berjalan dibatalkan permanen", "Semua proses diurutkan ulang dengan FCFS"], a: 1, e: "Proses yang sedang berjalan di-preempt, sisa waktunya disimpan, dan ia kembali ke antrean siap." },
  { q: "Dua proses punya prioritas yang sama. Aturan umum yang dipakai?", o: ["Pilih BT terbesar", "Pilih secara acak", "FCFS: AT lebih kecil dahulu", "Keduanya jalan bersamaan"], a: 2, e: "Jika prioritas seri, dipakai FCFS, yaitu proses yang tiba lebih dulu." },
  { q: "Rumus waiting time (WT) yang benar adalah ...", o: ["CT − AT", "TAT − BT", "ST − AT", "CT − BT − ST"], a: 1, e: "WT = TAT − BT, sedangkan TAT = CT − AT dan RT = ST − AT." },
  { q: "Proses P: AT = 2, BT = 4, ST = 5, CT = 9 (non-preemptive). Berapa TAT-nya?", o: ["4", "7", "3", "9"], a: 1, e: "TAT = CT − AT = 9 − 2 = 7. WT = 7 − 4 = 3 dan RT = 5 − 2 = 3." },
  { q: "Pada soal yang sama (AT = 2, ST = 5), response time (RT) adalah ...", o: ["3", "5", "7", "2"], a: 0, e: "RT = ST − AT = 5 − 2 = 3, yaitu selisih waktu pertama kali dijalankan dari kedatangan." },
  { q: "Masalah utama Priority Scheduling adalah ...", o: ["Context switch terlalu jarang", "Starvation pada proses berprioritas rendah", "Tidak bisa dipakai dengan banyak proses", "CPU selalu idle"], a: 1, e: "Proses berprioritas rendah bisa menunggu sangat lama atau tidak pernah dijalankan." },
  { q: "Teknik apa yang dipakai untuk mencegah starvation?", o: ["Aging", "Spooling", "Paging", "Swapping"], a: 0, e: "Aging menaikkan prioritas proses secara bertahap seiring waktu tunggu." },
  { q: "Pada versi non-preemptive, kapan CPU memilih proses baru?", o: ["Setiap satu satuan waktu", "Saat proses yang berjalan selesai", "Setiap ada proses baru tiba", "Secara acak"], a: 1, e: "Proses yang sudah berjalan tidak boleh diganggu, sehingga pemilihan baru hanya terjadi saat CPU bebas." },
  { q: "Aturan angka kecil = prioritas tinggi. Ready queue berisi P1 (pr 3), P2 (pr 1), dan P3 (pr 2). Siapa yang dipilih?", o: ["P1", "P2", "P3", "Semuanya bergantian"], a: 1, e: "Angka 1 adalah yang terkecil, jadi P2 memiliki prioritas tertinggi." },
  { q: "Apa yang dimaksud ready queue?", o: ["Daftar proses yang sudah selesai", "Antrean proses yang sudah tiba dan siap memakai CPU", "Proses yang sedang berjalan di CPU", "Daftar proses yang akan dibuat nanti"], a: 1, e: "Ready queue berisi proses yang sudah tiba (AT ≤ waktu sekarang) dan belum selesai." },
  { q: "Kekurangan versi preemptive dibanding non-preemptive adalah ...", o: ["Proses tidak pernah selesai", "Lebih banyak context switch", "Tidak mendukung prioritas", "Tidak mungkin terjadi starvation"], a: 1, e: "Karena proses bisa diganti di tengah jalan, terjadi lebih banyak context switch dan overhead." },
  { q: "Bagaimana aging bekerja?", o: ["Menurunkan prioritas proses yang lama berjalan", "Menaikkan prioritas proses secara bertahap seiring lama menunggu", "Menghapus proses yang menunggu terlalu lama", "Mengacak urutan antrean"], a: 1, e: "Semakin lama menunggu, prioritas semakin naik sehingga akhirnya proses mendapat giliran." },
  { q: "Response time (RT) mengukur ...", o: ["Lama proses berjalan di CPU", "Selang waktu dari proses tiba sampai pertama kali dijalankan", "Selang waktu dari tiba sampai selesai", "Total waktu CPU menganggur"], a: 1, e: "RT = ST − AT, yaitu seberapa cepat proses pertama kali mendapat CPU setelah tiba." },
  { q: "AWT dihitung dengan cara ...", o: ["Menjumlahkan semua BT", "Menjumlahkan semua WT lalu dibagi banyak proses", "Mengambil WT terbesar", "CT terakhir dikurangi AT pertama"], a: 1, e: "AWT adalah rata-rata waiting time: ΣWT ÷ n." },
  { q: "Jika pada suatu waktu tidak ada proses yang siap, Gantt chart menampilkannya sebagai ...", o: ["Proses terakhir yang berjalan", "Blok idle", "Garis putus-putus yang dihapus", "Proses dengan prioritas terendah"], a: 1, e: "CPU menganggur (idle) sampai ada proses berikutnya yang tiba." }
];

let QSEEN = [];
const shuffle = a => { for (let i = a.length - 1; i > 0; i--) { const k = rnd(0, i); [a[i], a[k]] = [a[k], a[i]]; } return a; };
function shuffleOpts(q) {
  const o = shuffle(q.o.map((t, i) => ({ t, ok: i === q.a })));
  return { ...q, o: o.map(x => x.t), a: o.findIndex(x => x.ok) };
}
function genCalc(type) {
  const at = rnd(0, 5), bt = rnd(2, 8), st = at + rnd(0, 6), ct = st + bt;
  const tat = ct - at, wt = tat - bt, rt = st - at;
  const ans = { tat, wt, rt }[type];
  const name = { tat: "turnaround time (TAT)", wt: "waiting time (WT)", rt: "response time (RT)" }[type];
  const f = { tat: `TAT = CT − AT = ${ct} − ${at} = ${tat}`, wt: `TAT = ${ct} − ${at} = ${tat}, lalu WT = TAT − BT = ${tat} − ${bt} = ${wt}`, rt: `RT = ST − AT = ${st} − ${at} = ${rt}` }[type];
  const pool = [...new Set([tat, wt, rt, ct, st, ans + 1, ans - 1, ans + 2])].filter(x => x >= 0 && x !== ans);
  const o = [ans, ...shuffle(pool).slice(0, 3)].map(String);
  return { q: `Sebuah proses (non-preemptive) memiliki AT = ${at}, BT = ${bt}, ST = ${st}, dan CT = ${ct}. Berapa ${name}-nya?`, o, a: 0, e: f + "." };
}
function buildQuiz() {
  let pool = QBANK.map((_, i) => i).filter(i => !QSEEN.includes(i));
  if (pool.length < 5) { QSEEN = []; pool = QBANK.map((_, i) => i); }
  const pick = shuffle(pool).slice(0, 5);
  QSEEN.push(...pick);
  return shuffle([...pick.map(i => QBANK[i]), genCalc("tat"), genCalc("wt"), genCalc("rt")]).map(shuffleOpts);
}
const newQuiz = () => ({ i: 0, score: 0, set: buildQuiz() });
let QS = newQuiz();
function drawQuiz() {
  const box = $("#quiz");
  if (QS.i >= QS.set.length) {
    bump("kuis", QS.score);
    const msg = QS.score >= 7 ? "Luar biasa, pemahamanmu sudah kuat." : QS.score >= 5 ? "Bagus. Ulangi materi bagian yang masih ragu." : "Tidak apa-apa. Baca ulang materi lalu coba lagi.";
    box.innerHTML = `<div class="text-center py-3"><div class="score-big">${QS.score}/${QS.set.length}</div><p>${msg}</p><button class="btn btn-accent" id="qRestart">Ulangi kuis</button></div>`;
    $("#qRestart").onclick = () => { QS = newQuiz(); drawQuiz(); };
    return;
  }
  const q = QS.set[QS.i];
  box.innerHTML = `<div class="d-flex justify-content-between small text-muted mb-1"><span>Soal ${QS.i + 1} dari ${QS.set.length}</span><span>Skor ${QS.score}</span></div>
    <div class="progress mb-3" role="progressbar" aria-label="Progres kuis"><div class="progress-bar" style="width:${QS.i / QS.set.length * 100}%"></div></div>
    <h3 class="h5 mb-3">${q.q}</h3>
    ${q.o.map((o, j) => `<button class="q-opt" data-j="${j}">${o}</button>`).join("")}
    <div id="qFb"></div>`;
  box.querySelectorAll(".q-opt").forEach(b => b.onclick = () => {
    const j = +b.dataset.j, right = j === q.a;
    if (right) QS.score++;
    box.querySelectorAll(".q-opt").forEach((x, n) => { x.disabled = true; if (n === q.a) x.classList.add("right"); else if (n === j) x.classList.add("wrong"); });
    $("#qFb").innerHTML = `<div class="q-exp"><b>${right ? "Benar." : "Belum tepat."}</b> ${q.e}</div><button class="btn btn-accent" id="qNext">${QS.i === QS.set.length - 1 ? "Lihat skor" : "Soal berikutnya"}</button>`;
    $("#qNext").onclick = () => { QS.i++; drawQuiz(); };
  });
}

/* ---------- Inisialisasi fitur baru ---------- */
simSet(simulate(EXAMPLES[0].map(([name, at, bt, pr]) => ({ name, at, bt, pr })), false, true));
newPractice();
drawAging();
drawQuiz();

/* ================= PERPINDAHAN HALAMAN ================= */
const PAGES = ["beranda", "kalkulator", "simulasi", "latihan", "starvation", "kuis"];
const LABEL = { beranda: "Beranda", kalkulator: "Kalkulator", simulasi: "Simulasi", latihan: "Latihan", starvation: "Starvation dan Aging", kuis: "Kuis" };
const ALIAS = { materi: "beranda", hasil: "kalkulator", top: "beranda" };

PAGES.forEach((n, i) => {
  const el = $(`.page[data-page="${n}"]`);
  const host = el.classList.contains("container") ? el : el.querySelector(":scope > .container");
  const prev = PAGES[i - 1], next = PAGES[i + 1];
  host.insertAdjacentHTML("beforeend", `<div class="pager d-flex mt-5">${
    prev ? `<a href="#${prev}"><i class="bi bi-arrow-left me-1"></i>${LABEL[prev]}</a>` : ""}${
    next ? `<a href="#${next}" class="ms-auto">${LABEL[next]}<i class="bi bi-arrow-right ms-1"></i></a>` : ""}</div>`);
});

function route() {
  const id = location.hash.slice(1) || "beranda";
  let page = ALIAS[id] || id;
  if (!PAGES.includes(page)) page = "beranda";
  document.querySelectorAll(".page").forEach(p => p.classList.toggle("active", p.dataset.page === page));
  document.querySelectorAll(".nav-link").forEach(a => a.classList.toggle("active", a.getAttribute("href") === "#" + page));
  if (page !== "simulasi") stopSim();
  document.title = `${LABEL[page]} | Priority Scheduling`;
  const t = ALIAS[id] && document.getElementById(id);
  t ? t.scrollIntoView() : window.scrollTo(0, 0);
  bootstrap.Collapse.getInstance($("#nav"))?.hide();
}
window.addEventListener("hashchange", route);
route();

/* ================= 3. TOOLTIP ISTILAH ================= */
var GL = {
  AT: "Arrival Time: waktu proses tiba di antrean.",
  BT: "Burst Time: lama proses memakai CPU.",
  ST: "Start Time: waktu pertama kali proses dijalankan CPU.",
  CT: "Completion Time: waktu proses selesai.",
  TAT: "Turnaround Time = CT − AT.",
  WT: "Waiting Time = TAT − BT.",
  RT: "Response Time = ST − AT.",
  AWT: "Rata-rata WT = jumlah WT ÷ banyak proses.",
  ATAT: "Rata-rata TAT = jumlah TAT ÷ banyak proses.",
  ART: "Rata-rata RT = jumlah RT ÷ banyak proses.",
  "preemptive": "Proses yang berjalan boleh dihentikan sementara oleh proses berprioritas lebih tinggi.",
  "non-preemptive": "Proses yang sudah berjalan tidak bisa diganggu sampai selesai.",
  "starvation": "Proses berprioritas rendah menunggu sangat lama atau tidak pernah dijalankan.",
  "aging": "Prioritas proses dinaikkan bertahap seiring lamanya ia menunggu.",
  "gantt chart": "Diagram balok yang menunjukkan urutan proses di CPU terhadap waktu.",
  "ready queue": "Antrean proses yang sudah tiba dan siap memakai CPU.",
  "antrean siap": "Antrean proses yang sudah tiba dan siap memakai CPU."
};
var GL_RE = /\b(ATAT|TAT|AWT|ART|AT|BT|ST|CT|WT|RT)\b|\b([Nn]on-[Pp]reemptive|[Pp]reemptive|[Ss]tarvation|[Aa]ging|[Gg]antt [Cc]hart|[Rr]eady [Qq]ueue|[Aa]ntrean siap)\b/g;
var GL_SKIP = "h1,h2,h3,h4,h5,h6,a,button,input,select,option,abbr,script,style,code,textarea";
function glossify(root) {
  if (!root || !GL_RE) return;
  const nodes = [], w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  while (w.nextNode()) { const n = w.currentNode; if (n.parentElement && !n.parentElement.closest(GL_SKIP)) nodes.push(n); }
  nodes.forEach(n => {
    const s = n.textContent; let m, last = 0; const fr = document.createDocumentFragment(), tips = [];
    GL_RE.lastIndex = 0;
    while ((m = GL_RE.exec(s))) {
      fr.append(s.slice(last, m.index));
      const a = document.createElement("abbr");
      a.className = "term"; a.tabIndex = 0; a.textContent = m[0];
      a.setAttribute("title", GL[m[1] || m[2].toLowerCase()]);
      a.dataset.bsToggle = "tooltip"; a.dataset.bsTrigger = "hover focus";
      fr.append(a); tips.push(a); last = GL_RE.lastIndex;
    }
    if (!tips.length) return;
    fr.append(s.slice(last)); n.replaceWith(fr);
    tips.forEach(a => new bootstrap.Tooltip(a));
  });
}
["beranda", "kalkulator", "simulasi", "latihan", "starvation"].forEach(n => glossify($(`.page[data-page="${n}"]`)));

/* ================= 4. PROGRES BELAJAR ================= */
const PROG_ITEMS = [
  ["materi", "Membuka semua bagian materi", 5], ["hitung", "Mencoba kalkulator", 1],
  ["sim", "Menyelesaikan satu simulasi", 1], ["latihan", "Latihan benar sempurna", 3],
  ["aging", "Mencoba demo starvation", 1], ["kuis", "Menyelesaikan kuis", 1]
];
let PROG = { materi: [], hitung: 0, sim: 0, latihan: 0, aging: 0, kuis: -1 };
try { PROG = { ...PROG, ...JSON.parse(localStorage.getItem("prio-prog")) }; } catch (e) {}
function saveProg() { try { localStorage.setItem("prio-prog", JSON.stringify(PROG)); } catch (e) {} drawProg(); }
function bump(k, v = 1, inc = false) {
  const before = JSON.stringify(PROG);
  PROG[k] = inc ? PROG[k] + v : Math.max(PROG[k], v);
  if (JSON.stringify(PROG) !== before) saveProg();
}
function progVal(k) { return k === "materi" ? PROG.materi.length : k === "kuis" ? (PROG.kuis >= 0 ? 1 : 0) : PROG[k]; }
function drawProg() {
  let done = 0;
  $("#progList").innerHTML = PROG_ITEMS.map(([k, label, goal]) => {
    const v = progVal(k), ok = v >= goal; if (ok) done++;
    document.querySelectorAll(`[data-k="${k}"]`).forEach(c => c.classList.toggle("done", ok));
    const d = k === "materi" ? ` (${Math.min(v, 5)}/5)` : k === "latihan" ? ` (${Math.min(v, 3)}/3 soal)` : k === "kuis" && PROG.kuis >= 0 ? ` (skor terbaik ${PROG.kuis}/8)` : "";
    return `<li class="${ok ? "done" : ""}"><i class="bi ${ok ? "bi-check-circle-fill" : "bi-circle"}"></i><span>${label}${d}</span></li>`;
  }).join("");
  const pct = Math.round(done / PROG_ITEMS.length * 100);
  $("#progPct").textContent = pct + "%";
  $("#progBar").style.width = pct + "%";
}
$("#acc").addEventListener("shown.bs.collapse", e => {
  if (!PROG.materi.includes(e.target.id)) { PROG.materi.push(e.target.id); saveProg(); }
});
if (!PROG.materi.includes("a1")) PROG.materi.push("a1");
$("#progReset").onclick = () => { PROG = { materi: ["a1"], hitung: 0, sim: 0, latihan: 0, aging: 0, kuis: -1 }; saveProg(); };
saveProg();