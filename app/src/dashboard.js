// KudoSeal dashboard wiring (24 Dec 2026).
// Reads work without a wallet (public RPC). Every write/decrypt goes
// through the user's own wallet confirmation; nothing is sent from here
// without that prompt.
import { ethers } from "ethers";
import { CONFIG, ABI } from "../config.js";
import { createSdk, encryptAmounts, userDecrypt } from "../relayer-adapter.js";

const $ = (id) => document.getElementById(id);
const short = (a) => (a ? a.slice(0, 6) + "…" + a.slice(-4) : "—");
const usd = (cents) => "$" + (Number(BigInt(cents)) / 100).toLocaleString("en-US", {minimumFractionDigits:2, maximumFractionDigits:2});

let lang = "en";
try { lang = localStorage.getItem("kudoseal-lang") === "id" ? "id" : "en"; } catch (e) {}

const STR = {
  en: {
    connect: "Connect wallet", connected: "Connected", noWallet: "No wallet found. Install MetaMask (or another EVM wallet), then reload. The demo on the home page works without a wallet.",
    wrongNet: "Wrong network — switch to BSC testnet (chain 97).",
    batches: "batches on-chain", admin: "HR (admin)", auditor: "Auditor", notSet: "not set",
    youAre: "You are", roleAdmin: "HR / admin", roleAuditor: "auditor", roleEmployee: "employee (or not registered yet)",
    sending: "Waiting for wallet confirmation…", mining: "Transaction sent, waiting…", done: "Done",
    encrypting: "Encrypting in your browser (ZK proof, a few seconds)…",
    decrypting: "Decrypting via Zama relayer (sign the permit if prompted)…",
    notRecipient: "This wallet is not a recipient in that batch, so there is no bonus to open.",
    notEntitled: "This wallet has no permission to open that amount. Only the employee (own bonus) or the auditor (batch total, after finalize) can.",
    needConnect: "Connect your wallet first.", badAddress: "That address does not look valid.",
    badAmount: "Enter a USD amount, e.g. 450 or 450.50.", badBatch: "Enter a batch ID (1, 2, …).",
    batchCreated: "Batch created: #", added: "Employee added to batch #", massSent: "Mass send done: batch #", employeesWord: " employees, one transaction", needRows: "Add at least one employee row with name, address and USD amount.", dupAddr: "Same wallet address appears twice in the list.", finalized: "Batch finalized: #",
    auditorSet: "Auditor set to ", yourBonus: "Your bonus", batchTotal: "Batch total",
    recipients: "employees", finYes: "finalized", finNo: "open",
    rejected: "Rejected in wallet. Nothing was sent.",
    gasOk: "Enough for gas", gasLow: "Low — top up before sending a batch", gasZero: "Empty — get tBNB first",
    gasEst: "a small batch (create + a few bonuses + finalize) typically needs well under 0.01 tBNB",
    netOk: "Connected ✓", netBad: "Wrong network — switch to BSC testnet (chain 97)",
    balOf: "for gas", disconnected: "Disconnected. Connect again to reopen your dashboard.",
    chunkEst: (n, c) => n + " employees — auto-chunked into " + c + " transactions of up to 25 (FHE compute limit per transaction).",
    chunkProgress: (i, c, sent, n) => "Chunk " + i + "/" + c + " — " + sent + "/" + n + " sent",
    chunkSending: (i, c) => "Sending chunk " + i + "/" + c + "…",
    chunkFailed: (i, c) => "Chunk " + i + "/" + c + " failed. Earlier chunks are already in the batch and will not be resent.",
    retryChunk: (i) => "Retry chunk " + i + " →",
    massSentChunks: (c) => " employees, " + c + " transactions",
  },
  id: {
    connect: "Hubungkan wallet", connected: "Terhubung", noWallet: "Wallet tidak ditemukan. Pasang MetaMask (atau wallet EVM lain), lalu muat ulang. Demo di halaman utama bisa dilihat tanpa wallet.",
    wrongNet: "Jaringan salah — pindah ke BSC testnet (chain 97).",
    batches: "batch on-chain", admin: "HR (admin)", auditor: "Auditor", notSet: "belum diatur",
    youAre: "Kamu adalah", roleAdmin: "HR / admin", roleAuditor: "auditor", roleEmployee: "karyawan (atau belum terdaftar)",
    sending: "Menunggu konfirmasi wallet…", mining: "Transaksi terkirim, menunggu…", done: "Selesai",
    encrypting: "Mengenkripsi di browser (bukti ZK, beberapa detik)…",
    decrypting: "Mendekripsi via relayer Zama (tanda tangani permit jika diminta)…",
    notRecipient: "Wallet ini bukan penerima di batch itu, jadi tidak ada bonus yang bisa dibuka.",
    notEntitled: "Wallet ini tidak punya izin membuka nominal itu. Hanya karyawan (bonus sendiri) atau auditor (total batch, setelah finalize) yang bisa.",
    needConnect: "Hubungkan wallet dulu.", badAddress: "Alamat itu tidak terlihat valid.",
    badAmount: "Masukkan nominal USD, mis. 450 atau 450.50.", badBatch: "Masukkan ID batch (1, 2, …).",
    batchCreated: "Batch dibuat: #", added: "Karyawan ditambahkan ke batch #", massSent: "Mass send selesai: batch #", employeesWord: " karyawan, satu transaksi", needRows: "Tambah minimal satu baris karyawan dengan nama, alamat dan nominal USD.", dupAddr: "Alamat wallet yang sama muncul dua kali di daftar.", finalized: "Batch difinalisasi: #",
    auditorSet: "Auditor diatur ke ", yourBonus: "Bonus kamu", batchTotal: "Total batch",
    recipients: "karyawan", finYes: "finalized", finNo: "terbuka",
    rejected: "Ditolak di wallet. Tidak ada yang terkirim.",
    gasOk: "Cukup untuk gas", gasLow: "Rendah — isi dulu sebelum kirim batch", gasZero: "Kosong — ambil tBNB dulu",
    gasEst: "batch kecil (buat + beberapa bonus + finalisasi) biasanya butuh jauh di bawah 0,01 tBNB",
    netOk: "Terhubung ✓", netBad: "Jaringan salah — pindah ke BSC testnet (chain 97)",
    balOf: "untuk gas", disconnected: "Terputus. Hubungkan lagi untuk membuka dashboard.",
    chunkEst: (n, c) => n + " karyawan — otomatis dipecah jadi " + c + " transaksi, maks 25 per transaksi (limit compute FHE per transaksi).",
    chunkProgress: (i, c, sent, n) => "Chunk " + i + "/" + c + " — " + sent + "/" + n + " terkirim",
    chunkSending: (i, c) => "Mengirim chunk " + i + "/" + c + "…",
    chunkFailed: (i, c) => "Chunk " + i + "/" + c + " gagal. Chunk sebelumnya sudah masuk batch dan tidak akan dikirim ulang.",
    retryChunk: (i) => "Coba lagi chunk " + i + " →",
    massSentChunks: (c) => " karyawan, " + c + " transaksi",
  },
};
const t = (k) => STR[lang][k] || STR.en[k] || k;

let account = null, signer = null, writeContract = null, sdk = null;
const readProvider = new ethers.FallbackProvider(
  [CONFIG.rpcUrl, "https://bsc-testnet-rpc.publicnode.com", "https://data-seed-prebsc-2-s1.binance.org:8545"]
    .map((u) => new ethers.JsonRpcProvider(u, CONFIG.chainId, { staticNetwork: true })),
  CONFIG.chainId, { quorum: 1 });
const readContract = new ethers.Contract(CONFIG.contract, ABI, readProvider);

function log(msg, txHash) {
  const el = $("log");
  const line = document.createElement("p");
  line.textContent = msg;
  if (txHash) {
    const a = document.createElement("a");
    a.href = "https://testnet.bscscan.com/tx/" + txHash;
    a.target = "_blank"; a.rel = "noopener";
    a.textContent = " BscScan ↗";
    line.appendChild(a);
  }
  el.prepend(line);
  const gate = $("gateLog");
  if (gate && $("dash") && $("dash").hidden) {
    const g = document.createElement("p");
    g.className = "note"; g.textContent = msg;
    gate.prepend(g);
  }
}

function humanError(e) {
  const m = String((e && (e.shortMessage || e.message)) || e);
  if (/user rejected|denied|4001/i.test(m)) return t("rejected");
  if (/not recipient/i.test(m)) return t("notRecipient");
  if (/NotEntitled|not entitled|persistAllowed|no permission/i.test(m)) return t("notEntitled");
  if (/only admin/i.test(m)) return lang === "id" ? "Hanya wallet HR (admin) yang bisa melakukan ini." : "Only the HR (admin) wallet can do this.";
  if (/duplicate/i.test(m)) return lang === "id" ? "Karyawan itu sudah ada di batch ini." : "That employee is already in this batch.";
  if (/finalized/i.test(m)) return lang === "id" ? "Batch sudah finalized, tidak bisa diubah." : "That batch is finalized and cannot change.";
  if (/no batch/i.test(m)) return lang === "id" ? "Batch itu tidak ada." : "That batch does not exist.";
  if (/empty/i.test(m)) return lang === "id" ? "Batch masih kosong." : "That batch is still empty.";
  return m.slice(0, 220);
}

async function refreshStatus() {
  try {
    const [count, admin, auditor] = await Promise.all([
      readContract.batchCount(), readContract.admin(), readContract.auditor(),
    ]);
    $("statBatches").textContent = count.toString();
    $("statAdmin").textContent = short(admin);
    $("statAdmin").title = admin;
    const zero = /^0x0{40}$/.test(auditor);
    $("statAuditor").textContent = zero ? t("notSet") : short(auditor);
    $("statAuditor").title = zero ? "" : auditor;
    if (account) {
      const role = account.toLowerCase() === admin.toLowerCase() ? t("roleAdmin")
        : !zero && account.toLowerCase() === auditor.toLowerCase() ? t("roleAuditor")
        : t("roleEmployee");
      $("roleLine").textContent = t("youAre") + " " + role + " · " + short(account);
    }
  } catch (e) {
    $("statBatches").textContent = "—";
  }
}

async function ensureChain(eth) {
  const hex = "0x" + CONFIG.chainId.toString(16);
  try {
    await eth.request({ method: "wallet_switchEthereumChain", params: [{ chainId: hex }] });
  } catch (e) {
    if (e && e.code === 4902) {
      await eth.request({
        method: "wallet_addEthereumChain",
        params: [{
          chainId: hex, chainName: CONFIG.chainName,
          nativeCurrency: { name: "tBNB", symbol: "tBNB", decimals: 18 },
          rpcUrls: [CONFIG.rpcUrl], blockExplorerUrls: ["https://testnet.bscscan.com"],
        }],
      });
    } else throw e;
  }
}


let lastBalanceWei = null;
function fmtTbnb(wei) {
  const v = Number(ethers.formatEther(wei));
  if (v > 0 && v < 0.0001) return "<0.0001";
  return v.toFixed(4);
}
async function refreshWallet() {
  if (!account) return;
  $("wAddr").textContent = account;
  $("wNet").textContent = t("netOk");
  try {
    lastBalanceWei = await readProvider.getBalance(account);
    const bal = fmtTbnb(lastBalanceWei);
    $("wBal").innerHTML = "";
    $("wBal").append(bal + " tBNB ");
    const dim = document.createElement("span");
    dim.className = "dim"; dim.textContent = t("balOf");
    $("wBal").append(dim);
    const v = Number(ethers.formatEther(lastBalanceWei));
    const state = v === 0 ? t("gasZero") : v < 0.005 ? t("gasLow") : t("gasOk");
    $("wGas").innerHTML = "";
    $("wGas").append(state + " ");
    const est = document.createElement("span");
    est.className = "dim"; est.textContent = "— " + t("gasEst");
    $("wGas").append(est);
    $("wFaucet").hidden = v >= 0.005;
    const chip = $("walletChip");
    chip.hidden = false;
    chip.innerHTML = "";
    const b = document.createElement("b"); b.textContent = short(account);
    chip.append(b, " · " + bal + " tBNB");
  } catch (e) {
    $("wBal").textContent = "—";
    $("wGas").textContent = "—";
  }
}
function showDash(on) {
  $("gate").hidden = on;
  $("dash").hidden = !on;
  if (!on) $("walletChip").hidden = true;
  window.scrollTo(0, 0);
}
function disconnect() {
  account = null; signer = null; writeContract = null; sdk = null; lastBalanceWei = null;
  document.querySelectorAll("[data-needs-wallet]").forEach((b) => { b.disabled = true; });
  const btn = $("btnConnect");
  btn.disabled = false; btn.textContent = t("connect");
  $("netStatus").textContent = t("notConnected");
  $("netStatus").classList.add("demo");
  $("roleLine").textContent = "";
  showDash(false);
  log(t("disconnected"));
}

async function connect() {
  const eth = window.ethereum;
  if (!eth) { log(t("noWallet")); return; }
  try {
    const accounts = await eth.request({ method: "eth_requestAccounts" });
    await ensureChain(eth);
    const provider = new ethers.BrowserProvider(eth);
    const net = await provider.getNetwork();
    if (Number(net.chainId) !== CONFIG.chainId) { log(t("wrongNet")); return; }
    signer = await provider.getSigner();
    account = accounts[0];
    writeContract = new ethers.Contract(CONFIG.contract, ABI, signer);
    sdk = createSdk(eth);
    document.querySelectorAll("[data-needs-wallet]").forEach((b) => { b.disabled = false; });
    showDash(true);
    eth.on && eth.on("accountsChanged", (accs) => { if (!accs || !accs.length) disconnect(); else location.reload(); });
    eth.on && eth.on("chainChanged", () => location.reload());
    await Promise.all([refreshStatus(), refreshWallet()]);
  } catch (e) { log(humanError(e)); }
}

function batchIdOf(id) {
  const v = parseInt($(id).value, 10);
  if (!Number.isInteger(v) || v < 1) { log(t("badBatch")); return null; }
  return v;
}

async function send(label, fn, after) {
  if (!writeContract) { log(t("needConnect")); return; }
  try {
    log(t("sending"));
    const tx = await fn();
    log(t("mining"), tx.hash);
    const receipt = await tx.wait();
    log(t("done") + " — " + label, tx.hash);
    if (after) after(receipt);
    await Promise.all([refreshStatus(), refreshWallet()]);
  } catch (e) { log(humanError(e)); }
}

async function createBatch() {
  await send("createBatch", () => writeContract.createBatch(), async () => {
    const count = await readContract.batchCount();
    log(t("batchCreated") + count.toString());
    ["addBatchId", "finBatchId", "empBatchId", "audBatchId"].forEach((id) => { $(id).value = count.toString(); });
  });
}

function parseUsdToCents(raw) {
  const v = String(raw).trim().replace(/[$,\s]/g, "");
  if (!/^\d+(\.\d{1,2})?$/.test(v)) return null;
  const [whole, frac = ""] = v.split(".");
  const cents = BigInt(whole) * 100n + BigInt((frac + "00").slice(0, 2));
  return cents > 0n ? cents : null;
}

function massRowEl(name = "", addr = "", amount = "") {
  const row = document.createElement("div");
  row.className = "mass-row";
  const mk = (labelKey, cls, ph, val, mode) => {
    const f = document.createElement("div"); f.className = "field";
    const l = document.createElement("label"); l.textContent = labelKey;
    const i = document.createElement("input");
    i.className = cls; i.placeholder = ph; i.value = val;
    i.autocomplete = "off"; i.spellcheck = false;
    if (mode) i.inputMode = mode;
    f.append(l, i); return f;
  };
  const nameL = lang === "id" ? "Nama karyawan (hanya dashboard)" : "Employee name (dashboard only)";
  const addrL = lang === "id" ? "Alamat wallet karyawan" : "Employee wallet address";
  const amtL = lang === "id" ? "Bonus (USD)" : "Bonus (USD)";
  const del = document.createElement("button");
  del.type = "button"; del.className = "mass-del"; del.textContent = "×";
  del.setAttribute("aria-label", "Remove row");
  del.onclick = () => { row.remove(); updateMassEstimate(); };
  row.append(mk(nameL, "m-name", "Sari", name), mk(addrL, "m-addr", "0x…", addr),
    mk(amtL, "m-amount", "450.00", amount, "decimal"), del);
  return row;
}
function addRow() { $("massRows").appendChild(massRowEl()); updateMassEstimate(); }

function renderSavedNames(batchId) {
  const box = $("massSaved"); if (!box) return;
  box.innerHTML = "";
  let rows = [];
  try { rows = JSON.parse(localStorage.getItem("kudoseal-names-" + batchId) || "[]"); } catch (e) {}
  if (!rows.length) return;
  const h = document.createElement("p"); h.className = "note";
  h.textContent = (lang === "id" ? "Nama tersimpan di browser ini untuk batch #" : "Names saved in this browser for batch #") + batchId;
  box.appendChild(h);
  for (const r of rows) {
    const p = document.createElement("p"); p.className = "note"; p.style.marginTop = "6px";
    p.textContent = r.name + " · " + short(r.address) + " · $" + r.usd;
    box.appendChild(p);
  }
}

// Mass send auto-chunks at 25 recipients per transaction: 50+ in one
// addRecipients call reverts on the per-transaction FHE compute limit
// (proven by the 273-recipient scale test, 11 chunks of 25).
const CHUNK_SIZE = 25;
let pendingMass = null; // { batchId, rows, nextChunk, sentCount } for retry

function massProgress(msg) {
  const el = $("massProgress");
  if (el) { el.hidden = !msg; el.textContent = msg || ""; }
  if (msg) log(msg);
}
function updateMassEstimate() {
  const el = $("massEstimate"); if (!el) return;
  const n = [...document.querySelectorAll(".mass-row")].filter((row) =>
    row.querySelector(".m-name").value.trim() ||
    row.querySelector(".m-addr").value.trim() ||
    row.querySelector(".m-amount").value.trim()).length;
  if (n > CHUNK_SIZE) {
    el.hidden = false;
    el.textContent = t("chunkEst")(n, Math.ceil(n / CHUNK_SIZE));
  } else el.hidden = true;
}

async function runMassChunks() {
  const { batchId, rows } = pendingMass;
  const chunks = Math.ceil(rows.length / CHUNK_SIZE);
  const retryBtn = $("massRetry");
  if (retryBtn) retryBtn.hidden = true;
  while (pendingMass.nextChunk < chunks) {
    const i = pendingMass.nextChunk;
    const slice = rows.slice(i * CHUNK_SIZE, (i + 1) * CHUNK_SIZE);
    try {
      log(t("encrypting"));
      const { handles, proofs } = await encryptAmounts(
        sdk, slice.map((r) => r.cents.toString()), account);
      massProgress(t("chunkSending")(i + 1, chunks));
      log(t("sending"));
      const tx = await writeContract.addRecipients(
        batchId, slice.map((r) => r.address), handles, proofs);
      log(t("mining"), tx.hash);
      await tx.wait();
      pendingMass.nextChunk += 1;
      pendingMass.sentCount += slice.length;
      massProgress(t("chunkProgress")(i + 1, chunks, pendingMass.sentCount, rows.length));
      log(t("done") + " — addRecipients chunk " + (i + 1) + "/" + chunks, tx.hash);
    } catch (e) {
      // Stop here: chunks before this one are already in the batch.
      // Retry re-encrypts and resends only this chunk onwards.
      log(humanError(e));
      massProgress(t("chunkFailed")(i + 1, chunks));
      if (retryBtn) {
        retryBtn.hidden = false;
        retryBtn.textContent = t("retryChunk")(i + 1);
      }
      await Promise.all([refreshStatus(), refreshWallet()]);
      return;
    }
  }
  // All chunks in. Names live only in this browser, keyed by batch.
  try {
    localStorage.setItem("kudoseal-names-" + batchId,
      JSON.stringify(rows.map(({ name, address, usd }) => ({ name, address, usd }))));
  } catch (e) {}
  renderSavedNames(batchId);
  log(t("massSent") + batchId + " · " + rows.length +
    (chunks > 1 ? t("massSentChunks")(chunks) : t("employeesWord")));
  pendingMass = null;
  await Promise.all([refreshStatus(), refreshWallet()]);
}

async function massSend() {
  const batchId = batchIdOf("addBatchId"); if (batchId === null) return;
  if (!writeContract) { log(t("needConnect")); return; }
  const rows = [...document.querySelectorAll(".mass-row")].map((row) => ({
    name: row.querySelector(".m-name").value.trim(),
    address: row.querySelector(".m-addr").value.trim(),
    cents: parseUsdToCents(row.querySelector(".m-amount").value),
    usd: row.querySelector(".m-amount").value.trim(),
  })).filter((r) => r.name || r.address || r.usd);
  if (!rows.length) { log(t("needRows")); return; }
  for (const r of rows) {
    if (!r.name) { log(t("needRows")); return; }
    if (!ethers.isAddress(r.address)) { log(t("badAddress") + " " + r.name); return; }
    if (r.cents === null) { log(t("badAmount") + " " + r.name); return; }
  }
  const seen = new Set(rows.map((r) => r.address.toLowerCase()));
  if (seen.size !== rows.length) { log(t("dupAddr")); return; }
  pendingMass = { batchId, rows, nextChunk: 0, sentCount: 0 };
  await runMassChunks();
}

async function massRetry() {
  if (!pendingMass) return;
  if (!writeContract) { log(t("needConnect")); return; }
  await runMassChunks();
}

async function finalizeBatch() {
  const batchId = batchIdOf("finBatchId"); if (batchId === null) return;
  await send("finalizeBatch", () => writeContract.finalizeBatch(batchId),
    () => log(t("finalized") + batchId));
}

async function setAuditor() {
  const addr = $("audAddr").value.trim();
  if (!ethers.isAddress(addr)) { log(t("badAddress")); return; }
  await send("setAuditor", () => writeContract.setAuditor(addr),
    () => log(t("auditorSet") + short(addr)));
}

async function revealMine() {
  const batchId = batchIdOf("empBatchId"); if (batchId === null) return;
  if (!writeContract) { log(t("needConnect")); return; }
  try {
    const handle = await writeContract.myAmount(batchId);
    log(t("decrypting"));
    const value = await userDecrypt(sdk, handle);
    $("empResult").innerHTML = "";
    const big = document.createElement("span");
    big.className = "big"; big.textContent = usd(value);
    const cap = document.createElement("span");
    cap.className = "verified"; cap.textContent = t("yourBonus") + " · batch #" + batchId;
    $("empResult").append(big, cap);
  } catch (e) { log(humanError(e)); }
}

async function revealTotal() {
  const batchId = batchIdOf("audBatchId"); if (batchId === null) return;
  if (!writeContract) { log(t("needConnect")); return; }
  try {
    const [count, finalized] = await readContract.batchInfo(batchId);
    const handle = await readContract.batchTotal(batchId);
    log(t("decrypting"));
    const value = await userDecrypt(sdk, handle);
    $("audResult").innerHTML = "";
    const big = document.createElement("span");
    big.className = "big"; big.textContent = usd(value);
    const cap = document.createElement("span");
    cap.className = "verified";
    cap.textContent = t("batchTotal") + " · batch #" + batchId + " · " +
      count.toString() + " " + t("recipients") + " · " + (finalized ? t("finYes") : t("finNo"));
    $("audResult").append(big, cap);
  } catch (e) { log(humanError(e)); }
}

window.ksConnect = connect;
window.ksDisconnect = disconnect;
window.ksCreateBatch = createBatch;
window.ksMassSend = massSend;
window.ksMassRetry = massRetry;
window.ksAddRow = addRow;
window.ksFinalize = finalizeBatch;
window.ksSetAuditor = setAuditor;
window.ksRevealMine = revealMine;
window.ksRevealTotal = revealTotal;
window.ksSetLang = (l) => {
  lang = l === "id" ? "id" : "en";
  try { localStorage.setItem("kudoseal-lang", lang); } catch (e) {}
  if (window.applyDashLang) window.applyDashLang(lang);
  refreshStatus();
  if (account) refreshWallet();
};

addRow(); addRow(); addRow();
$("massRows").addEventListener("input", updateMassEstimate);
const _ab = $("addBatchId");
if (_ab) _ab.addEventListener("change", () => { const v = parseInt(_ab.value, 10); if (v > 0) renderSavedNames(v); });
refreshStatus();
// Silent reconnect: if this site is already authorized in the wallet,
// open the dashboard straight away (no prompt).
(async () => {
  try {
    if (!window.ethereum) return;
    const accs = await window.ethereum.request({ method: "eth_accounts" });
    if (accs && accs.length) await connect();
  } catch (e) {}
})();
