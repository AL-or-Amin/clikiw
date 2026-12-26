// ==========================================
// 1. DATA PERUSAHAAN SAHAM (18 EMITEN)
// ==========================================
const INITIAL_STOCKS = [
  { ticker: "INTC", name: "Intel Corporation", price: 34.50, totalShares: 2500, divHourly: 0.018, style: "cyclical", tag: "Siklus" },
  { ticker: "AAPL", name: "Apple Inc.", price: 228.00, totalShares: 4000, divHourly: 0.008, style: "steady", tag: "Big Cap" },
  { ticker: "NVDA", name: "NVIDIA Corp.", price: 138.00, totalShares: 3500, divHourly: 0.004, style: "volatile", tag: "Agresif" },
  { ticker: "MSFT", name: "Microsoft Corp.", price: 425.00, totalShares: 3000, divHourly: 0.009, style: "steady", tag: "Big Cap" },
  { ticker: "TSLA", name: "Tesla Inc.", price: 245.00, totalShares: 2200, divHourly: 0.000, style: "volatile", tag: "Super Agresif" },
  { ticker: "KO",   name: "Coca-Cola Co.", price: 62.00, totalShares: 3200, divHourly: 0.024, style: "dividend", tag: "High Dividen" },
  { ticker: "JNJ",  name: "Johnson & Johnson", price: 156.00, totalShares: 2000, divHourly: 0.022, style: "steady", tag: "Defensif" },
  { ticker: "O",    name: "Realty Income", price: 58.50, totalShares: 1800, divHourly: 0.032, style: "dividend", tag: "Dividen Raja" },
  { ticker: "AMD",  name: "Advanced Micro Devices", price: 152.00, totalShares: 1900, divHourly: 0.002, style: "volatile", tag: "Agresif" },
  { ticker: "AMZN", name: "Amazon.com Inc.", price: 188.00, totalShares: 3600, divHourly: 0.003, style: "growth", tag: "Growth" },
  { ticker: "GOOGL",name: "Alphabet Inc.", price: 166.00, totalShares: 3400, divHourly: 0.006, style: "steady", tag: "Big Cap" },
  { ticker: "META", name: "Meta Platforms", price: 560.00, totalShares: 1600, divHourly: 0.005, style: "growth", tag: "Growth" },
  { ticker: "XOM",  name: "Exxon Mobil", price: 118.00, totalShares: 2400, divHourly: 0.026, style: "cyclical", tag: "Energi Div" },
  { ticker: "JPM",  name: "JPMorgan Chase", price: 212.00, totalShares: 2300, divHourly: 0.019, style: "steady", tag: "Perbankan" },
  { ticker: "T",    name: "AT&T Inc.", price: 21.50, totalShares: 4500, divHourly: 0.036, style: "dividend", tag: "High Dividen" },
  { ticker: "NFLX", name: "Netflix Inc.", price: 695.00, totalShares: 1100, divHourly: 0.000, style: "volatile", tag: "Agresif" },
  { ticker: "MCD",  name: "McDonald's Corp.", price: 288.00, totalShares: 1500, divHourly: 0.020, style: "steady", tag: "Santai" },
  { ticker: "PLTR", name: "Palantir Tech", price: 38.00, totalShares: 2800, divHourly: 0.000, style: "volatile", tag: "Spekulatif" }
];

// ==========================================
// 2. GAME STATE
// ==========================================
const STORAGE_KEY = "capital_clicker_save_v1";
const UID_KEY = "clikiw_player_id_v1";

let state = {
  playerId: "",
  username: "",
  cash: 120.00,
  clickLevel: 1,
  clickPower: 1.00,
  totalTaps: 0,
  earnedFromClicks: 0,
  earnedFromDividends: 0,
  realizedTradeProfit: 0,
  theme: "dark",
  botsEnabled: true,
  portfolio: {},
  botHoldings: {},
  stocks: []
};

let activeSubTab = "market";
let activeFilter = "all";
let selectedTicker = null;
let chartMode = "line";

// Variabel Firestore (diisi otomatis saat koneksi berhasil)
let fsReady = false;
let firestore = null;
let fsOps = null;

// ==========================================
// 3. INISIALISASI & SAVE/LOAD LOKAL
// ==========================================
function makePlayerId() {
  return "CLK-" + Math.random().toString(36).substring(2, 10).toUpperCase();
}

function generateInitialHistory(basePrice, style) {
  const history = [];
  let p = basePrice * (0.92 + Math.random() * 0.16);
  for (let i = 0; i < 32; i++) {
    const o = p;
    const step = getNextPriceDelta(p, style);
    const c = Math.max(1.5, p + step);
    const spread = Math.abs(c - o) + p * (style === "volatile" ? 0.015 : 0.005);
    const h = Math.max(o, c) + Math.random() * spread;
    const l = Math.max(1, Math.min(o, c) - Math.random() * spread);
    history.push({ o, h, l, c });
    p = c;
  }
  return history;
}

function initGame() {
  const saved = localStorage.getItem(STORAGE_KEY);
  if (saved) {
    try {
      const parsed = JSON.parse(saved);
      state = { ...state, ...parsed };
    } catch (e) {
      console.warn("Save corrupt, membuat baru.");
    }
  }

  if (!state.playerId) {
    state.playerId = localStorage.getItem(UID_KEY) || makePlayerId();
  }
  if (!state.username) {
    state.username = "Investor_" + state.playerId.slice(-4);
  }
  localStorage.setItem(UID_KEY, state.playerId);

  if (!state.stocks || state.stocks.length === 0) {
    state.stocks = INITIAL_STOCKS.map((s) => {
      const history = generateInitialHistory(s.price, s.style);
      const lastCandle = history[history.length - 1];
      return {
        ...s,
        price: lastCandle.c,
        openSession: history[0].o,
        history
      };
    });

    state.stocks.forEach((s) => {
      const initialBotRatio = 0.15 + Math.random() * 0.35;
      state.botHoldings[s.ticker] = Math.floor(s.totalShares * initialBotRatio);
    });
  }

  applyTheme(state.theme);
  bindEvents();
  updateProfileAccountUI();
  renderAll();
}

function saveGame() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
}

// ==========================================
// 4. FORMATTER & HELPER KEUANGAN
// ==========================================
function fmtMoney(num) {
  return "$" + Number(num || 0).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

function fmtCompact(num) {
  if (num >= 1e9) return "$" + (num / 1e9).toFixed(2) + "B";
  if (num >= 1e6) return "$" + (num / 1e6).toFixed(2) + "M";
  if (num >= 1e3) return "$" + (num / 1e3).toFixed(1) + "K";
  return fmtMoney(num);
}

function getAvailableShares(ticker) {
  const stock = state.stocks.find((s) => s.ticker === ticker);
  const owned = state.portfolio[ticker]?.shares || 0;
  const botOwned = state.botHoldings[ticker] || 0;
  return Math.max(0, stock.totalShares - owned - botOwned);
}

function getHourlyDividendIncome() {
  let total = 0;
  for (const ticker in state.portfolio) {
    const pos = state.portfolio[ticker];
    if (pos && pos.shares > 0) {
      const stock = state.stocks.find((s) => s.ticker === ticker);
      if (stock) {
        total += pos.shares * stock.price * stock.divHourly;
      }
    }
  }
  return total;
}

function getPortfolioMetrics() {
  let currentValue = 0;
  let totalCost = 0;
  for (const ticker in state.portfolio) {
    const pos = state.portfolio[ticker];
    if (pos && pos.shares > 0) {
      const stock = state.stocks.find((s) => s.ticker === ticker);
      if (stock) {
        currentValue += pos.shares * stock.price;
        totalCost += pos.costBasis;
      }
    }
  }
  const pnl = currentValue - totalCost;
  const pnlPct = totalCost > 0 ? (pnl / totalCost) * 100 : 0;
  return { currentValue, totalCost, pnl, pnlPct };
}

// ==========================================
// 5. ENGINE PERGERAKAN SAHAM & BOT
// ==========================================
function getNextPriceDelta(price, style) {
  const r = Math.random() - 0.495;
  switch (style) {
    case "volatile":
      return price * (r * 0.065 + (Math.random() < 0.08 ? (Math.random() - 0.5) * 0.08 : 0));
    case "growth":
      return price * ((Math.random() - 0.47) * 0.032);
    case "dividend":
      return price * ((Math.random() - 0.498) * 0.011);
    case "cyclical":
      return price * (Math.sin(Date.now() / 25000) * 0.008 + r * 0.024);
    case "steady":
    default:
      return price * (r * 0.016);
  }
}

function tickMarket() {
  state.stocks.forEach((stock) => {
    const o = stock.price;
    const delta = getNextPriceDelta(o, stock.style);
    const c = Math.max(1.0, +(o + delta).toFixed(2));
    const wick = Math.abs(c - o) + o * (stock.style === "volatile" ? 0.012 : 0.004);
    const h = +(Math.max(o, c) + Math.random() * wick).toFixed(2);
    const l = +Math.max(0.5, Math.min(o, c) - Math.random() * wick).toFixed(2);

    stock.price = c;
    stock.history.push({ o, h, l, c });
    if (stock.history.length > 40) stock.history.shift();

    if (state.botsEnabled && Math.random() < 0.35) {
      const avail = getAvailableShares(stock.ticker);
      const botShares = state.botHoldings[stock.ticker] || 0;
      const buyBias = stock.divHourly >= 0.02 ? 0.65 : 0.5;
      if (Math.random() < buyBias && avail > 0) {
        const grab = Math.min(avail, Math.ceil(Math.random() * 12));
        state.botHoldings[stock.ticker] = botShares + grab;
      } else if (botShares > 20) {
        const release = Math.min(botShares, Math.ceil(Math.random() * 8));
        state.botHoldings[stock.ticker] = botShares - release;
      }
    }
  });

  const hourlyDiv = getHourlyDividendIncome();
  if (hourlyDiv > 0) {
    const perSec = hourlyDiv / 3600;
    state.cash += perSec;
    state.earnedFromDividends += perSec;
  }

  renderAll();
  if (selectedTicker) renderModal();
}

// ==========================================
// 6. RENDER UI
// ==========================================
function renderAll() {
  const hourlyDiv = getHourlyDividendIncome();
  const port = getPortfolioMetrics();
  const netWorth = state.cash + port.currentValue;

  document.getElementById("header-balance").textContent = fmtMoney(state.cash);
  document.getElementById("header-passive").textContent = `+${fmtMoney(hourlyDiv)}/jam`;

  document.getElementById("main-balance").textContent = fmtMoney(state.cash);
  document.getElementById("earning-dividend-rate").textContent = `+${fmtMoney(hourlyDiv)} / jam`;
  document.getElementById("click-level-badge").textContent = `Level ${state.clickLevel} • +${fmtMoney(state.clickPower)}/klik`;
  document.getElementById("click-power-label").textContent = `+${fmtMoney(state.clickPower)} setiap tap`;

  const upgradeCost = getUpgradeCost();
  const btnUpgrade = document.getElementById("btn-upgrade-click");
  btnUpgrade.textContent = `Upgrade (${fmtCompact(upgradeCost)})`;
  btnUpgrade.disabled = state.cash < upgradeCost;

  document.getElementById("port-total-value").textContent = fmtMoney(port.currentValue);
  document.getElementById("port-hourly-yield").textContent = `+${fmtMoney(hourlyDiv)} / jam`;

  const pnlEl = document.getElementById("port-alltime-pnl");
  const sign = port.pnl > 0 ? "+" : "";
  pnlEl.textContent = `${sign}${fmtMoney(port.pnl)} (${sign}${port.pnlPct.toFixed(2)}%)`;
  pnlEl.className = "pnl-tag " + (port.pnl > 0.005 ? "profit" : port.pnl < -0.005 ? "loss" : "neutral");

  const ownedList = Object.keys(state.portfolio).filter((t) => state.portfolio[t].shares > 0);
  document.getElementById("owned-count").textContent = ownedList.length;

  renderStockList();

  document.getElementById("net-worth-label").textContent = `Total Kekayaan: ${fmtMoney(netWorth)}`;
  document.getElementById("player-title").textContent = getPlayerRank(netWorth);
  document.getElementById("stat-click-earned").textContent = fmtMoney(state.earnedFromClicks);
  document.getElementById("stat-div-earned").textContent = fmtMoney(state.earnedFromDividends);
  document.getElementById("stat-trade-profit").textContent = fmtMoney(state.realizedTradeProfit);
  document.getElementById("stat-total-taps").textContent = state.totalTaps.toLocaleString("id-ID");
}

function getPlayerRank(netWorth) {
  if (netWorth >= 1000000) return "Tycoon Wall Street";
  if (netWorth >= 100000) return "Paus Saham";
  if (netWorth >= 10000) return "Investor Strategis";
  if (netWorth >= 1000) return "Trader Aktif";
  return "Investor Pemula";
}

function renderStockList() {
  const container = document.getElementById("stock-list");
  let list = [...state.stocks];

  if (activeSubTab === "owned") {
    list = list.filter((s) => (state.portfolio[s.ticker]?.shares || 0) > 0);
  } else {
    if (activeFilter === "high-div") list = list.filter((s) => s.divHourly >= 0.018);
    if (activeFilter === "mega-cap") list = list.filter((s) => s.price * s.totalShares >= 500000);
    if (activeFilter === "volatile") list = list.filter((s) => s.style === "volatile");
  }

  if (list.length === 0) {
    container.innerHTML = `<div class="card text-sm label-muted" style="text-align:center;">Belum ada saham di daftar ini.</div>`;
    return;
  }

  container.innerHTML = list
    .map((s) => {
      const changePct = ((s.price - s.openSession) / s.openSession) * 100;
      const isUp = changePct >= 0;
      const mcap = s.price * s.totalShares;
      const avail = getAvailableShares(s.ticker);
      const myShares = state.portfolio[s.ticker]?.shares || 0;

      return `
        <div class="stock-card" onclick="openStockModal('${s.ticker}')">
          <div class="stock-left">
            <div class="ticker-icon">${s.ticker}</div>
            <div class="stock-meta">
              <strong>${s.name}</strong>
              <span class="text-xs label-muted">Cap ${fmtCompact(mcap)} • Div ${(s.divHourly * 100).toFixed(1)}%/j</span>
              <span class="supply-pill">${
                activeSubTab === "owned"
                  ? `Dimiliki: ${myShares} lbr (${((myShares / s.totalShares) * 100).toFixed(1)}%)`
                  : `Tersedia: ${avail}/${s.totalShares} lbr`
              }</span>
            </div>
          </div>
          <div class="stock-right">
            <strong>${fmtMoney(s.price)}</strong>
            <span class="text-xs ${isUp ? "text-green" : "text-red"}">
              ${isUp ? "+" : ""}${changePct.toFixed(2)}%
            </span>
          </div>
        </div>
      `;
    })
    .join("");
}

// ==========================================
// 7. MODAL DETAIL SAHAM & CHART CANVAS
// ==========================================
window.openStockModal = function (ticker) {
  selectedTicker = ticker;
  document.getElementById("trade-qty-input").value = 1;
  document.getElementById("stock-modal").classList.remove("hidden");
  renderModal();
  renderTopHolders(ticker);
};

function renderModal() {
  const s = state.stocks.find((item) => item.ticker === selectedTicker);
  if (!s) return;

  const avail = getAvailableShares(s.ticker);
  const botShares = state.botHoldings[s.ticker] || 0;
  const pos = state.portfolio[s.ticker] || { shares: 0, costBasis: 0 };
  const ownPct = (pos.shares / s.totalShares) * 100;
  const ownValue = pos.shares * s.price;
  const ownDivHourly = ownValue * s.divHourly;
  const changePct = ((s.price - s.openSession) / s.openSession) * 100;

  document.getElementById("modal-ticker").textContent = s.ticker;
  document.getElementById("modal-style-tag").textContent = s.tag;
  document.getElementById("modal-company-name").textContent = s.name;
  document.getElementById("modal-price").textContent = fmtMoney(s.price);

  const chEl = document.getElementById("modal-price-change");
  chEl.textContent = `${changePct >= 0 ? "+" : ""}${changePct.toFixed(2)}% sesi ini`;
  chEl.className = "text-xs " + (changePct >= 0 ? "text-green" : "text-red");

  document.getElementById("modal-mcap").textContent = fmtCompact(s.price * s.totalShares);
  document.getElementById("modal-div-yield").textContent = `${(s.divHourly * 100).toFixed(2)}% / jam`;
  document.getElementById("modal-avail-shares").textContent = `${avail} / ${s.totalShares} lbr`;
  document.getElementById("modal-bot-shares").textContent = `${botShares} lbr (${((botShares / s.totalShares) * 100).toFixed(1)}%)`;

  document.getElementById("modal-own-percent").textContent = `${ownPct.toFixed(2)}% dari Perusahaan`;
  document.getElementById("modal-own-bar").style.width = `${Math.min(100, ownPct)}%`;
  document.getElementById("modal-own-shares").textContent = `${pos.shares} lbr`;
  document.getElementById("modal-own-value").textContent = fmtMoney(ownValue);
  document.getElementById("modal-own-div").textContent = `+${fmtMoney(ownDivHourly)}/jam`;

  updateTradeButtons();
  drawStockChart(s.history);
}

function updateTradeButtons() {
  const s = state.stocks.find((item) => item.ticker === selectedTicker);
  if (!s) return;

  const qty = Math.max(1, Math.floor(Number(document.getElementById("trade-qty-input").value) || 1));
  const avail = getAvailableShares(s.ticker);
  const owned = state.portfolio[s.ticker]?.shares || 0;
  const totalCost = qty * s.price;

  const btnBuy = document.getElementById("btn-buy-stock");
  const btnSell = document.getElementById("btn-sell-stock");

  btnBuy.textContent = avail === 0 ? "Saham Habis" : `Buy (${fmtMoney(totalCost)})`;
  btnBuy.disabled = qty > avail || state.cash < totalCost || avail === 0;

  btnSell.textContent = `Sell (${fmtMoney(totalCost)})`;
  btnSell.disabled = qty > owned || owned === 0;
}

function drawStockChart(history) {
  const canvas = document.getElementById("stock-chart");
  const ctx = canvas.getContext("2d");
  const w = canvas.width;
  const h = canvas.height;

  ctx.clearRect(0, 0, w, h);

  const highs = history.map((d) => d.h);
  const lows = history.map((d) => d.l);
  const maxP = Math.max(...highs);
  const minP = Math.min(...lows);
  const range = Math.max(0.01, maxP - minP);

  const padX = 10;
  const padY = 14;
  const plotW = w - padX * 2;
  const plotH = h - padY * 2;

  const toY = (val) => padY + plotH - ((val - minP) / range) * plotH;

  ctx.strokeStyle = state.theme === "dark" ? "#263042" : "#e2e8f0";
  ctx.lineWidth = 1;
  for (let i = 0; i <= 3; i++) {
    const gy = padY + (plotH / 3) * i;
    ctx.beginPath();
    ctx.moveTo(padX, gy);
    ctx.lineTo(w - padX, gy);
    ctx.stroke();
  }

  const stepX = plotW / (history.length - 1 || 1);

  if (chartMode === "line") {
    const isOverallUp = history[history.length - 1].c >= history[0].o;
    const strokeColor = isOverallUp ? "#10b981" : "#ef4444";

    ctx.beginPath();
    history.forEach((d, idx) => {
      const x = padX + idx * stepX;
      const y = toY(d.c);
      if (idx === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    });
    ctx.strokeStyle = strokeColor;
    ctx.lineWidth = 2.2;
    ctx.stroke();

    ctx.lineTo(padX + (history.length - 1) * stepX, h - padY);
    ctx.lineTo(padX, h - padY);
    ctx.closePath();
    ctx.fillStyle = isOverallUp ? "rgba(16,185,129,0.12)" : "rgba(239,68,68,0.12)";
    ctx.fill();
  } else {
    const candleW = Math.max(4, (plotW / history.length) * 0.62);
    history.forEach((d, idx) => {
      const x = padX + idx * stepX;
      const isBull = d.c >= d.o;
      const color = isBull ? "#10b981" : "#ef4444";

      ctx.strokeStyle = color;
      ctx.lineWidth = 1.3;
      ctx.beginPath();
      ctx.moveTo(x, toY(d.h));
      ctx.lineTo(x, toY(d.l));
      ctx.stroke();

      const yOpen = toY(d.o);
      const yClose = toY(d.c);
      const bodyTop = Math.min(yOpen, yClose);
      const bodyH = Math.max(2, Math.abs(yClose - yOpen));

      ctx.fillStyle = color;
      ctx.fillRect(x - candleW / 2, bodyTop, candleW, bodyH);
    });
  }
}

// ==========================================
// 8. AKSI PLAYER (KLIK, UPGRADE, BUY, SELL)
// ==========================================
function getUpgradeCost() {
  return Math.floor(50 * Math.pow(1.65, state.clickLevel - 1));
}

function handleTap(e) {
  state.cash += state.clickPower;
  state.earnedFromClicks += state.clickPower;
  state.totalTaps += 1;

  const pad = document.getElementById("click-pad");
  const rect = pad.getBoundingClientRect();
  const clientX = e.touches ? e.touches[0].clientX : e.clientX;
  const clientY = e.touches ? e.touches[0].clientY : e.clientY;

  const el = document.createElement("span");
  el.className = "float-text";
  el.textContent = `+${fmtMoney(state.clickPower)}`;
  el.style.left = `${(clientX || rect.left + rect.width / 2) - rect.left - 20}px`;
  el.style.top = `${(clientY || rect.top + rect.height / 2) - rect.top - 10}px`;
  pad.appendChild(el);
  setTimeout(() => el.remove(), 750);

  renderAll();
}

function buyStock() {
  const s = state.stocks.find((item) => item.ticker === selectedTicker);
  if (!s) return;

  const qty = Math.max(1, Math.floor(Number(document.getElementById("trade-qty-input").value) || 1));
  const avail = getAvailableShares(s.ticker);
  const cost = qty * s.price;

  if (qty > avail || state.cash < cost) return;

  state.cash -= cost;
  if (!state.portfolio[s.ticker]) {
    state.portfolio[s.ticker] = { shares: 0, costBasis: 0 };
  }
  state.portfolio[s.ticker].shares += qty;
  state.portfolio[s.ticker].costBasis += cost;

  saveGame();
  syncToFirestore();
  renderAll();
  renderModal();
  renderTopHolders(s.ticker);
}

function sellStock() {
  const s = state.stocks.find((item) => item.ticker === selectedTicker);
  if (!s) return;

  const pos = state.portfolio[s.ticker];
  if (!pos || pos.shares <= 0) return;

  const qty = Math.min(pos.shares, Math.max(1, Math.floor(Number(document.getElementById("trade-qty-input").value) || 1)));
  const revenue = qty * s.price;
  const avgCost = pos.costBasis / pos.shares;
  const costSold = avgCost * qty;

  state.cash += revenue;
  state.realizedTradeProfit += revenue - costSold;
  pos.shares -= qty;
  pos.costBasis = Math.max(0, pos.costBasis - costSold);

  if (pos.shares === 0) {
    delete state.portfolio[s.ticker];
  }

  saveGame();
  syncToFirestore();
  renderAll();
  renderModal();
  renderTopHolders(s.ticker);
}

// ==========================================
// 9. EVENT LISTENERS & TEMA
// ==========================================
function applyTheme(theme) {
  state.theme = theme;
  document.documentElement.setAttribute("data-theme", theme);
  document.getElementById("btn-toggle-theme").textContent =
    theme === "dark" ? "Mode Terang" : "Mode Gelap";
}

function bindEvents() {
  document.querySelectorAll(".nav-item").forEach((btn) => {
    btn.addEventListener("click", () => {
      document.querySelectorAll(".nav-item").forEach((b) => b.classList.remove("active"));
      document.querySelectorAll(".tab-view").forEach((v) => v.classList.remove("active"));
      btn.classList.add("active");
      document.getElementById(btn.dataset.target).classList.add("active");
    });
  });

  document.getElementById("click-pad").addEventListener("click", handleTap);
  document.getElementById("btn-upgrade-click").addEventListener("click", () => {
    const cost = getUpgradeCost();
    if (state.cash >= cost) {
      state.cash -= cost;
      state.clickLevel += 1;
      state.clickPower = +(state.clickPower * 1.45).toFixed(2);
      saveGame();
      syncToFirestore();
      renderAll();
    }
  });

  document.getElementById("open-portfolio-btn").addEventListener("click", () => {
    activeSubTab = "owned";
    document.querySelectorAll(".sub-tab").forEach((t) => {
      t.classList.toggle("active", t.dataset.sub === "owned");
    });
    document.getElementById("market-filters").style.display = "none";
    renderStockList();
  });

  document.querySelectorAll(".sub-tab").forEach((tab) => {
    tab.addEventListener("click", () => {
      document.querySelectorAll(".sub-tab").forEach((t) => t.classList.remove("active"));
      tab.classList.add("active");
      activeSubTab = tab.dataset.sub;
      document.getElementById("market-filters").style.display =
        activeSubTab === "market" ? "flex" : "none";
      renderStockList();
    });
  });

  document.querySelectorAll(".chip").forEach((chip) => {
    chip.addEventListener("click", () => {
      document.querySelectorAll(".chip").forEach((c) => c.classList.remove("active"));
      chip.classList.add("active");
      activeFilter = chip.dataset.filter;
      renderStockList();
    });
  });

  document.getElementById("close-modal-btn").addEventListener("click", () => {
    selectedTicker = null;
    document.getElementById("stock-modal").classList.add("hidden");
  });

  document.getElementById("btn-chart-line").addEventListener("click", () => {
    chartMode = "line";
    document.getElementById("btn-chart-line").classList.add("active");
    document.getElementById("btn-chart-candle").classList.remove("active");
    if (selectedTicker) renderModal();
  });

  document.getElementById("btn-chart-candle").addEventListener("click", () => {
    chartMode = "candle";
    document.getElementById("btn-chart-candle").classList.add("active");
    document.getElementById("btn-chart-line").classList.remove("active");
    if (selectedTicker) renderModal();
  });

  document.getElementById("trade-qty-input").addEventListener("input", updateTradeButtons);

  document.querySelectorAll(".quick-qty button").forEach((btn) => {
    btn.addEventListener("click", () => {
      if (!selectedTicker) return;
      const s = state.stocks.find((item) => item.ticker === selectedTicker);
      const q = btn.dataset.qty;
      if (q === "max") {
        const avail = getAvailableShares(s.ticker);
        const maxAfford = Math.floor(state.cash / s.price);
        document.getElementById("trade-qty-input").value = Math.max(1, Math.min(avail, maxAfford));
      } else {
        document.getElementById("trade-qty-input").value = q;
      }
      updateTradeButtons();
    });
  });

  document.getElementById("btn-buy-stock").addEventListener("click", buyStock);
  document.getElementById("btn-sell-stock").addEventListener("click", sellStock);

  document.getElementById("btn-toggle-theme").addEventListener("click", () => {
    applyTheme(state.theme === "dark" ? "light" : "dark");
    saveGame();
    if (selectedTicker) renderModal();
  });

  const btnBots = document.getElementById("btn-toggle-bots");
  btnBots.textContent = state.botsEnabled ? "Aktif" : "Nonaktif";
  btnBots.addEventListener("click", () => {
    state.botsEnabled = !state.botsEnabled;
    btnBots.textContent = state.botsEnabled ? "Aktif" : "Nonaktif";
    saveGame();
  });

  document.getElementById("btn-reset-game").addEventListener("click", () => {
    if (confirm("Reset semua uang dan saham yang sudah dibeli?")) {
      localStorage.removeItem(STORAGE_KEY);
      localStorage.removeItem(UID_KEY);
      location.reload();
    }
  });

  // Tombol Akun (Username, Copy ID, Import ID)
  document.getElementById("btn-change-usn").addEventListener("click", async () => {
    const baru = prompt("Masukkan Username baru:", state.username);
    if (baru && baru.trim().length >= 2) {
      state.username = baru.trim().slice(0, 18);
      saveGame();
      updateProfileAccountUI();
      await syncToFirestore();
    }
  });

  document.getElementById("btn-copy-uid").addEventListener("click", () => {
    navigator.clipboard?.writeText(state.playerId);
    alert("Player ID disalin: " + state.playerId);
  });

  document.getElementById("btn-load-uid").addEventListener("click", async () => {
    const inputId = document.getElementById("input-load-uid").value.trim().toUpperCase();
    if (!inputId) return;
    const ok = await loadFromFirestore(inputId);
    alert(ok ? "Progress berhasil dimuat dari Firestore!" : "Player ID tidak ditemukan!");
  });
}

// ==========================================
// 10. KONEKSI CLOUD FIRESTORE (CLIKIW)
// ==========================================
function updateProfileAccountUI() {
  const usnEl = document.getElementById("profile-usn-text");
  const idEl = document.getElementById("profile-player-id");
  const avatarEl = document.querySelector(".avatar");
  if (usnEl) usnEl.textContent = state.username;
  if (idEl) idEl.textContent = state.playerId;
  if (avatarEl) avatarEl.textContent = state.username.slice(0, 2).toUpperCase();
}

async function initFirestoreCloud() {
  const statusEl = document.getElementById("cloud-status");
  try {
    const host = "gstatic.com";
    const ver = "11.0.2";
    const appMod = await import("https://" + host + "/firebasejs/" + ver + "/firebase-app.js");
    const fsMod = await import("https://" + host + "/firebasejs/" + ver + "/firebase-firestore.js");

    const pid = "clikiw";
    const firebaseConfig = {
      apiKey: "AIzaSyBc0dCB6nLlGoDJZYkkWe2rQtZvZPPCHHY",
      authDomain: pid + ".firebaseapp.com",
      projectId: pid,
      storageBucket: pid + ".firebasestorage.app",
      messagingSenderId: "935365141029",
      appId: "1:935365141029:web:7eb23234b6ac0d35d8d5cc",
      measurementId: "G-3QKVL3XPTE"
    };

    const app = appMod.initializeApp(firebaseConfig);
    firestore = fsMod.getFirestore(app);
    fsOps = fsMod;
    fsReady = true;

    await loadFromFirestore(state.playerId);
    await syncToFirestore();
    if (statusEl) statusEl.textContent = "Tersimpan di Cloud";
  } catch (err) {
    console.warn("Firestore offline:", err);
    if (statusEl) statusEl.textContent = "Mode Offline";
  }
}

async function syncToFirestore() {
  if (!fsReady || !firestore || !fsOps) return;
  const statusEl = document.getElementById("cloud-status");
  try {
    if (statusEl) statusEl.textContent = "Menyimpan...";
    await fsOps.setDoc(fsOps.doc(firestore, "players", state.playerId), {
      playerId: state.playerId,
      username: state.username,
      cash: state.cash,
      clickLevel: state.clickLevel,
      clickPower: state.clickPower,
      totalTaps: state.totalTaps,
      earnedFromClicks: state.earnedFromClicks,
      earnedFromDividends: state.earnedFromDividends,
      realizedTradeProfit: state.realizedTradeProfit,
      portfolio: state.portfolio,
      updatedAt: Date.now()
    }, { merge: true });
    if (statusEl) statusEl.textContent = "Tersimpan di Cloud";
  } catch (err) {
    console.warn("Sync error:", err);
  }
}

async function loadFromFirestore(targetId) {
  if (!fsReady || !firestore || !fsOps) return false;
  try {
    const snap = await fsOps.getDoc(fsOps.doc(firestore, "players", targetId));
    if (!snap.exists()) return false;
    const data = snap.data();
    state = { ...state, ...data, playerId: targetId };
    localStorage.setItem(UID_KEY, targetId);
    saveGame();
    renderAll();
    updateProfileAccountUI();
    return true;
  } catch (err) {
    return false;
  }
}

async function renderTopHolders(ticker) {
  const box = document.getElementById("modal-top-holders");
  if (!box) return;
  if (!fsReady || !firestore || !fsOps) {
    box.innerHTML = `<span class="label-muted">Menunggu koneksi Cloud...</span>`;
    return;
  }

  box.innerHTML = `<span class="label-muted">Memuat pemegang saham...</span>`;
  try {
    const stock = state.stocks.find((s) => s.ticker === ticker);
    const snap = await fsOps.getDocs(fsOps.collection(firestore, "players"));
    const holders = [];

    snap.forEach((docSnap) => {
      const p = docSnap.data();
      const shares = p.portfolio?.[ticker]?.shares || 0;
      if (shares > 0) {
        holders.push({
          id: p.playerId,
          username: p.username || "Investor",
          shares
        });
      }
    });

    holders.sort((a, b) => b.shares - a.shares);

    if (holders.length === 0) {
      box.innerHTML = `<span class="label-muted">Belum ada player yang memegang ${ticker}.</span>`;
      return;
    }

    box.innerHTML = holders.slice(0, 5).map((h, i) => {
      const pct = ((h.shares / stock.totalShares) * 100).toFixed(2);
      const isMe = h.id === state.playerId ? " (Anda)" : "";
      return `
        <div class="row-between">
          <span>#${i + 1} <strong>${h.username}${isMe}</strong></span>
          <span class="text-green">${h.shares} lbr (${pct}%)</span>
        </div>
      `;
    }).join("");
  } catch (err) {
    box.innerHTML = `<span class="label-muted">Gagal memuat daftar pemegang saham.</span>`;
  }
}

// ==========================================
// 11. JALANKAN GAME LOOP
// ==========================================
initGame();
initFirestoreCloud();
setInterval(tickMarket, 1500);
setInterval(saveGame, 10000);
setInterval(syncToFirestore, 8000);

// ==========================================
// 12. FIX URL CDN FIRESTORE (PASTE DI PALING BAWAH)
// ==========================================
initFirestoreCloud = async function () {
  const statusEl = document.getElementById("cloud-status");
  try {
    const sub = "www";
    const dom = "gstatic.com";
    const ver = "11.0.2";
    const base = "https://" + sub + "." + dom + "/firebasejs/" + ver + "/";

    const appMod = await import(base + "firebase-app.js");
    const fsMod = await import(base + "firebase-firestore.js");

    const pid = "clikiw";
    const cfg = {
      apiKey: "AIzaSyBc0dCB6nLlGoDJZYkkWe2rQtZvZPPCHHY",
      authDomain: pid + ".firebaseapp.com",
      projectId: pid,
      storageBucket: pid + ".firebasestorage.app",
      messagingSenderId: "935365141029",
      appId: "1:935365141029:web:7eb23234b6ac0d35d8d5cc",
      measurementId: "G-3QKVL3XPTE"
    };

    const fbApp = appMod.initializeApp(cfg, "clikiw-cloud");
    firestore = fsMod.getFirestore(fbApp);
    fsOps = fsMod;
    fsReady = true;

    await loadFromFirestore(state.playerId);
    await syncToFirestore();
    if (statusEl) statusEl.textContent = "Tersimpan di Cloud";
  } catch (err) {
    console.warn("Firestore error:", err);
    if (statusEl) statusEl.textContent = "Mode Offline";
  }
};

initFirestoreCloud();

// ==========================================
// 13. GLOBAL MULTIPLAYER MARKET SYNC (100% IDENTIK SEMUA PLAYER)
// ==========================================
let marketSyncActive = false;

async function startGlobalMarketSync() {
  if (!fsReady || !firestore || !fsOps || marketSyncActive) return;
  marketSyncActive = true;

  // Matikan bot lokal agar suplai saham 100% murni rebutan antar player asli
  state.botsEnabled = false;
  const botBtn = document.getElementById("btn-toggle-bots");
  if (botBtn) {
    botBtn.textContent = "Global Player";
    botBtn.disabled = true;
  }

  const marketRef = fsOps.doc(firestore, "market", "global");

  // 1. Inisialisasi market global di Firestore jika belum ada
  const initSnap = await fsOps.getDoc(marketRef);
  if (!initSnap.exists()) {
    const initialGlobalStocks = {};
    INITIAL_STOCKS.forEach((s) => {
      const history = generateInitialHistory(s.price, s.style);
      const last = history[history.length - 1];
      initialGlobalStocks[s.ticker] = {
        price: +last.c.toFixed(2),
        openSession: +history[0].o.toFixed(2),
        soldShares: 0,
        history: history.map((c) => ({
          o: +c.o.toFixed(2),
          h: +c.h.toFixed(2),
          l: +c.l.toFixed(2),
          c: +c.c.toFixed(2)
        }))
      };
    });

    await fsOps.setDoc(marketRef, {
      lastTickAt: Date.now(),
      stocks: initialGlobalStocks
    });
  }

  // 2. Real-time listener: setiap perubahan harga/chart/beli langsung sama 100% di semua layar
  fsOps.onSnapshot(marketRef, (docSnap) => {
    if (!docSnap.exists()) return;
    const gData = docSnap.data();
    if (!gData.stocks) return;

    state.stocks.forEach((localStock) => {
      const remote = gData.stocks[localStock.ticker];
      if (remote) {
        localStock.price = remote.price;
        localStock.openSession = remote.openSession;
        localStock.history = remote.history;
        // Hitung lembar yang dimiliki player lain agar sisa pasar 100% akurat
        const myShares = state.portfolio[localStock.ticker]?.shares || 0;
        state.botHoldings[localStock.ticker] = Math.max(0, (remote.soldShares || 0) - myShares);
      }
    });

    renderAll();
    if (selectedTicker) renderModal();
  });

  // 3. Ganti fungsi buyStock agar memakai Firestore Transaction (anti-duplicate & real-time)
  buyStock = async function () {
    if (!selectedTicker) return;
    const s = state.stocks.find((item) => item.ticker === selectedTicker);
    if (!s) return;

    const qty = Math.max(1, Math.floor(Number(document.getElementById("trade-qty-input").value) || 1));
    const cost = +(qty * s.price).toFixed(2);
    if (state.cash < cost) return;

    const btnBuy = document.getElementById("btn-buy-stock");
    btnBuy.disabled = true;

    try {
      await fsOps.runTransaction(firestore, async (transaction) => {
        const mDoc = await transaction.get(marketRef);
        if (!mDoc.exists()) throw new Error("Market belum siap");

        const mData = mDoc.data();
        const remoteStock = mData.stocks[s.ticker];
        const avail = s.totalShares - (remoteStock.soldShares || 0);

        if (qty > avail) {
          throw new Error("Kuota saham tidak mencukupi / sudah dibeli player lain!");
        }

        remoteStock.soldShares = (remoteStock.soldShares || 0) + qty;
        transaction.update(marketRef, {
          [`stocks.${s.ticker}.soldShares`]: remoteStock.soldShares
        });
      });

      state.cash = +(state.cash - cost).toFixed(4);
      if (!state.portfolio[s.ticker]) {
        state.portfolio[s.ticker] = { shares: 0, costBasis: 0 };
      }
      state.portfolio[s.ticker].shares += qty;
      state.portfolio[s.ticker].costBasis = +(state.portfolio[s.ticker].costBasis + cost).toFixed(2);

      saveGame();
      await syncToFirestore();
      renderAll();
      renderModal();
      renderTopHolders(s.ticker);
    } catch (err) {
      alert(err.message || "Transaksi gagal!");
      btnBuy.disabled = false;
    }
  };

  // 4. Ganti fungsi sellStock agar mengembalikan stok ke pasar global
  sellStock = async function () {
    if (!selectedTicker) return;
    const s = state.stocks.find((item) => item.ticker === selectedTicker);
    if (!s) return;

    const pos = state.portfolio[s.ticker];
    if (!pos || pos.shares <= 0) return;

    const qty = Math.min(pos.shares, Math.max(1, Math.floor(Number(document.getElementById("trade-qty-input").value) || 1)));
    const revenue = +(qty * s.price).toFixed(2);
    const avgCost = pos.costBasis / pos.shares;
    const costSold = avgCost * qty;

    try {
      await fsOps.runTransaction(firestore, async (transaction) => {
        const mDoc = await transaction.get(marketRef);
        if (!mDoc.exists()) return;
        const mData = mDoc.data();
        const currentSold = mData.stocks[s.ticker]?.soldShares || 0;
        const nextSold = Math.max(0, currentSold - qty);
        transaction.update(marketRef, {
          [`stocks.${s.ticker}.soldShares`]: nextSold
        });
      });

      state.cash = +(state.cash + revenue).toFixed(4);
      state.realizedTradeProfit = +(state.realizedTradeProfit + (revenue - costSold)).toFixed(2);
      pos.shares -= qty;
      pos.costBasis = Math.max(0, +(pos.costBasis - costSold).toFixed(2));
      if (pos.shares === 0) delete state.portfolio[s.ticker];

      saveGame();
      await syncToFirestore();
      renderAll();
      renderModal();
      renderTopHolders(s.ticker);
    } catch (err) {
      alert("Gagal menjual saham!");
    }
  };

  // 5. Override tickMarket: hanya 1 client yang mendorong harga baru setiap 2 detik ke Firestore
  tickMarket = async function () {
    // Dividen tetap jalan setiap detik
    const hourlyDiv = getHourlyDividendIncome();
    if (hourlyDiv > 0) {
      const perSec = hourlyDiv / 3600;
      state.cash += perSec;
      state.earnedFromDividends += perSec;
      renderAll();
    }

    try {
      await fsOps.runTransaction(firestore, async (transaction) => {
        const mDoc = await transaction.get(marketRef);
        if (!mDoc.exists()) return;
        const mData = mDoc.data();
        const now = Date.now();

        // Cegah double-tick jika sudah diupdate player lain dalam 1.8 detik terakhir
        if (now - (mData.lastTickAt || 0) < 1800) return;

        const updatedStocks = { ...mData.stocks };
        INITIAL_STOCKS.forEach((base) => {
          const st = updatedStocks[base.ticker];
          if (!st) return;
          const o = st.price;
          const delta = getNextPriceDelta(o, base.style);
          const c = Math.max(1.0, +(o + delta).toFixed(2));
          const wick = Math.abs(c - o) + o * (base.style === "volatile" ? 0.012 : 0.004);
          const h = +(Math.max(o, c) + Math.random() * wick).toFixed(2);
          const l = +Math.max(0.5, Math.min(o, c) - Math.random() * wick).toFixed(2);

          st.price = c;
          st.history.push({ o, h, l, c });
          if (st.history.length > 40) st.history.shift();
        });

        transaction.update(marketRef, {
          lastTickAt: now,
          stocks: updatedStocks
        });
      });
    } catch (e) {
      // Abaikan tabrakan transaksi tick karena berarti player lain baru saja mengupdate harga
    }
  };
}

// Re-bind tombol Buy & Sell agar menggunakan fungsi global yang baru
const oldBuyBtn = document.getElementById("btn-buy-stock");
const newBuyBtn = oldBuyBtn.cloneNode(true);
oldBuyBtn.parentNode.replaceChild(newBuyBtn, oldBuyBtn);
newBuyBtn.addEventListener("click", () => buyStock());

const oldSellBtn = document.getElementById("btn-sell-stock");
const newSellBtn = oldSellBtn.cloneNode(true);
oldSellBtn.parentNode.replaceChild(newSellBtn, oldSellBtn);
newSellBtn.addEventListener("click", () => sellStock());

// Jalankan sinkronisasi pasar global begitu Firestore siap
const _waitFs = setInterval(() => {
  if (fsReady) {
    clearInterval(_waitFs);
    startGlobalMarketSync();
  }
}, 300);

// ==========================================
// 14. ULTRA-SYNC MARKET ENGINE + REALISTIC VOLATILITY & TIMEFRAMES
// ==========================================
let activeTimeframe = "1m"; // '1m' | '15m' | '1h'
let globalMarketCache = null;

// PRNG Deterministik berbasis waktu agar tidak ada perbedaan 0.01 sen pun antar browser
function seededRandom(seed) {
  const x = Math.sin(seed * 12.9898 + 78.233) * 43758.5453;
  return x - Math.floor(x);
}

// Model pergerakan harga realistis: Trend + Mean Reversion + News/Volume Spike
function computeRealisticNextCandle(prevCandle, base, tickIndex, sessionOpen) {
  const s1 = seededRandom(tickIndex * 31 + base.ticker.charCodeAt(0));
  const s2 = seededRandom(tickIndex * 97 + base.ticker.length * 13);
  const s3 = seededRandom(tickIndex * 173 + base.totalShares);

  const o = prevCandle.c;

  // Siklus sentimen pasar (Bull / Bear wave)
  const macroWave = Math.sin(tickIndex / 18 + base.ticker.charCodeAt(0)) * 0.004;

  // Volatilitas dasar sesuai karakter saham
  const volMap = {
    volatile: 0.028,
    growth: 0.016,
    cyclical: 0.014,
    steady: 0.008,
    dividend: 0.005
  };
  const vol = volMap[base.style] || 0.01;

  // Pergerakan normal (Gaussian approximation)
  let pctMove = ((s1 + s2 - 1) * vol) + macroWave;

  // Event Spike / Flash Crash realistis (peluang ~7% per tick)
  if (s3 > 0.93) {
    const spikeDir = s1 > 0.48 ? 1 : -1;
    const spikeMag = base.style === "volatile" ? (0.045 + s2 * 0.055) : (0.018 + s2 * 0.025);
    pctMove += spikeDir * spikeMag;
  }

  // Mean reversion halus agar harga tidak melayang ke 0 atau tak hingga
  const ratioFromBase = o / base.price;
  if (ratioFromBase > 2.4) pctMove -= 0.015;
  if (ratioFromBase < 0.45) pctMove += 0.015;

  const c = Math.max(1.0, +(o * (1 + pctMove)).toFixed(2));
  const wickUp = o * (vol * 0.45 * s2);
  const wickDown = o * (vol * 0.45 * s3);
  const h = +(Math.max(o, c) + wickUp).toFixed(2);
  const l = +Math.max(0.5, Math.min(o, c) - wickDown).toFixed(2);

  return {
    o,
    h,
    l,
    c,
    t: Date.now()
  };
}

// Gabungkan candle 1M menjadi 15M (per 5 candle) atau 1H (per 12 candle)
function aggregateCandles(history1m, tf) {
  if (tf === "1m" || !history1m || history1m.length === 0) return history1m;
  const groupSize = tf === "15m" ? 4 : 10;
  const grouped = [];

  for (let i = 0; i < history1m.length; i += groupSize) {
    const slice = history1m.slice(i, i + groupSize);
    if (slice.length === 0) continue;
    grouped.push({
      o: slice[0].o,
      c: slice[slice.length - 1].c,
      h: Math.max(...slice.map((x) => x.h)),
      l: Math.min(...slice.map((x) => x.l)),
      t: slice[slice.length - 1].t || Date.now()
    });
  }
  return grouped;
}

// Override drawStockChart agar menampilkan label waktu & harga High/Low di canvas
drawStockChart = function (rawHistory) {
  const history = aggregateCandles(rawHistory, activeTimeframe);
  if (!history || history.length === 0) return;

  const canvas = document.getElementById("stock-chart");
  const ctx = canvas.getContext("2d");
  const w = canvas.width;
  const h = canvas.height;
  ctx.clearRect(0, 0, w, h);

  const maxP = Math.max(...history.map((d) => d.h));
  const minP = Math.min(...history.map((d) => d.l));
  const range = Math.max(0.01, maxP - minP);

  const padLeft = 10;
  const padRight = 52;
  const padTop = 14;
  const padBottom = 22;
  const plotW = w - padLeft - padRight;
  const plotH = h - padTop - padBottom;

  const toY = (val) => padTop + plotH - ((val - minP) / range) * plotH;

  // Grid & Skala Harga Kanan
  ctx.strokeStyle = state.theme === "dark" ? "#263042" : "#e2e8f0";
  ctx.fillStyle = state.theme === "dark" ? "#8b98a9" : "#64748b";
  ctx.font = "10px sans-serif";
  ctx.lineWidth = 1;

  for (let i = 0; i <= 3; i++) {
    const gy = padTop + (plotH / 3) * i;
    const priceLabel = (maxP - (range / 3) * i).toFixed(2);
    ctx.beginPath();
    ctx.moveTo(padLeft, gy);
    ctx.lineTo(w - padRight, gy);
    ctx.stroke();
    ctx.fillText("$" + priceLabel, w - padRight + 4, gy + 3);
  }

  // Label Waktu Sumbu X (Bawah)
  const firstTime = new Date(history[0].t || Date.now() - 60000);
  const lastTime = new Date(history[history.length - 1].t || Date.now());
  const fmtT = (d) => d.toTimeString().slice(0, 5);
  ctx.fillText(fmtT(firstTime), padLeft, h - 5);
  ctx.fillText(activeTimeframe.toUpperCase(), padLeft + plotW / 2 - 10, h - 5);
  ctx.fillText(fmtT(lastTime), w - padRight - 28, h - 5);

  const stepX = plotW / (history.length - 1 || 1);

  if (chartMode === "line") {
    const isUp = history[history.length - 1].c >= history[0].o;
    const strokeColor = isUp ? "#10b981" : "#ef4444";

    ctx.beginPath();
    history.forEach((d, idx) => {
      const x = padLeft + idx * stepX;
      const y = toY(d.c);
      if (idx === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    });
    ctx.strokeStyle = strokeColor;
    ctx.lineWidth = 2.2;
    ctx.stroke();

    ctx.lineTo(padLeft + (history.length - 1) * stepX, padTop + plotH);
    ctx.lineTo(padLeft, padTop + plotH);
    ctx.closePath();
    ctx.fillStyle = isUp ? "rgba(16,185,129,0.12)" : "rgba(239,68,68,0.12)";
    ctx.fill();
  } else {
    const candleW = Math.max(4, (plotW / history.length) * 0.62);
    history.forEach((d, idx) => {
      const x = padLeft + idx * stepX;
      const isBull = d.c >= d.o;
      const color = isBull ? "#10b981" : "#ef4444";

      ctx.strokeStyle = color;
      ctx.lineWidth = 1.3;
      ctx.beginPath();
      ctx.moveTo(x, toY(d.h));
      ctx.lineTo(x, toY(d.l));
      ctx.stroke();

      const yOpen = toY(d.o);
      const yClose = toY(d.c);
      ctx.fillStyle = color;
      ctx.fillRect(x - candleW / 2, Math.min(yOpen, yClose), candleW, Math.max(2, Math.abs(yClose - yOpen)));
    });
  }
};

// Override renderModal untuk menampilkan Avg Buy, Day High/Low, & Unrealized P&L saham
const _prevRenderModal14 = renderModal;
renderModal = function () {
  _prevRenderModal14();
  const s = state.stocks.find((item) => item.ticker === selectedTicker);
  if (!s) return;

  const pos = state.portfolio[s.ticker] || { shares: 0, costBasis: 0 };
  const avgBuy = pos.shares > 0 ? pos.costBasis / pos.shares : 0;
  const unrealPnl = pos.shares > 0 ? (s.price * pos.shares) - pos.costBasis : 0;

  const dayHigh = Math.max(...s.history.map((c) => c.h));
  const dayLow = Math.min(...s.history.map((c) => c.l));

  const avgEl = document.getElementById("modal-own-avg");
  const hlEl = document.getElementById("modal-day-hl");
  const pnlEl = document.getElementById("modal-own-pnl");

  if (avgEl) avgEl.textContent = fmtMoney(avgBuy);
  if (hlEl) hlEl.textContent = `${fmtMoney(dayHigh)} / ${fmtMoney(dayLow)}`;
  if (pnlEl) {
    const sign = unrealPnl > 0 ? "+" : "";
    pnlEl.textContent = `${sign}${fmtMoney(unrealPnl)}`;
    pnlEl.className = unrealPnl > 0.005 ? "text-green" : unrealPnl < -0.005 ? "text-red" : "";
  }
};

// Event listener untuk switch timeframe 1M / 15M / 1H
document.querySelectorAll("#tf-toggle button").forEach((btn) => {
  btn.addEventListener("click", () => {
    document.querySelectorAll("#tf-toggle button").forEach((b) => b.classList.remove("active"));
    btn.classList.add("active");
    activeTimeframe = btn.dataset.tf;
    if (selectedTicker) renderModal();
  });
});

// Sinkronisasi Global 100% identik menggunakan Master Clock Firestore
async function initExactGlobalMarket() {
  if (!fsReady || !firestore || !fsOps) return;

  state.botsEnabled = false;
  const marketRef = fsOps.doc(firestore, "market", "global_v2");

  // Pastikan dokumen global_v2 terbuat sekali saja
  await fsOps.runTransaction(firestore, async (tx) => {
    const snap = await tx.get(marketRef);
    if (!snap.exists()) {
      const stocksObj = {};
      INITIAL_STOCKS.forEach((base, idx) => {
        const hist = [];
        let cur = { o: base.price, h: base.price, l: base.price, c: base.price, t: Date.now() - 60000 };
        for (let i = 1; i <= 48; i++) {
          cur = computeRealisticNextCandle(cur, base, i + idx * 10, base.price);
          cur.t = Date.now() - (48 - i) * 2000;
          hist.push(cur);
        }
        stocksObj[base.ticker] = {
          price: cur.c,
          openSession: hist[0].o,
          soldShares: 0,
          history: hist
        };
      });

      tx.set(marketRef, {
        tickCount: 48,
        lastTickAt: Date.now(),
        stocks: stocksObj
      });
    }
  });

  // Dengarkan perubahan real-time dari Firestore -> timpa state lokal 100% sama
  fsOps.onSnapshot(marketRef, (snap) => {
    if (!snap.exists()) return;
    const data = snap.data();
    globalMarketCache = data;

    state.stocks.forEach((st) => {
      const remote = data.stocks?.[st.ticker];
      if (!remote) return;
      st.price = Number(remote.price);
      st.openSession = Number(remote.openSession);
      st.history = remote.history;

      const myShares = state.portfolio[st.ticker]?.shares || 0;
      state.botHoldings[st.ticker] = Math.max(0, Number(remote.soldShares || 0) - myShares);
    });

    // Jangan simpan harga saham ke localStorage agar saat reload langsung ikut server 100%
    renderAll();
    if (selectedTicker) renderModal();
  });

  // Override Buy & Sell ke global_v2
  buyStock = async function () {
    if (!selectedTicker) return;
    const s = state.stocks.find((item) => item.ticker === selectedTicker);
    const qty = Math.max(1, Math.floor(Number(document.getElementById("trade-qty-input").value) || 1));
    const cost = +(qty * s.price).toFixed(2);
    if (!s || state.cash < cost) return;

    const btnBuy = document.getElementById("btn-buy-stock");
    btnBuy.disabled = true;

    try {
      await fsOps.runTransaction(firestore, async (tx) => {
        const mDoc = await tx.get(marketRef);
        const mData = mDoc.data();
        const remoteStock = mData.stocks[s.ticker];
        const avail = s.totalShares - (remoteStock.soldShares || 0);
        if (qty > avail) throw new Error("Stok saham habis / dibeli player lain!");

        tx.update(marketRef, {
          [`stocks.${s.ticker}.soldShares`]: (remoteStock.soldShares || 0) + qty
        });
      });

      state.cash = +(state.cash - cost).toFixed(4);
      if (!state.portfolio[s.ticker]) state.portfolio[s.ticker] = { shares: 0, costBasis: 0 };
      state.portfolio[s.ticker].shares += qty;
      state.portfolio[s.ticker].costBasis = +(state.portfolio[s.ticker].costBasis + cost).toFixed(2);

      saveGame();
      await syncToFirestore();
      renderAll();
      renderModal();
      renderTopHolders(s.ticker);
    } catch (e) {
      alert(e.message || "Gagal membeli saham.");
      btnBuy.disabled = false;
    }
  };

  sellStock = async function () {
    if (!selectedTicker) return;
    const s = state.stocks.find((item) => item.ticker === selectedTicker);
    const pos = state.portfolio[s.ticker];
    if (!s || !pos || pos.shares <= 0) return;

    const qty = Math.min(pos.shares, Math.max(1, Math.floor(Number(document.getElementById("trade-qty-input").value) || 1)));
    const revenue = +(qty * s.price).toFixed(2);
    const avgCost = pos.costBasis / pos.shares;
    const costSold = avgCost * qty;

    try {
      await fsOps.runTransaction(firestore, async (tx) => {
        const mDoc = await tx.get(marketRef);
        const mData = mDoc.data();
        const curSold = mData.stocks[s.ticker]?.soldShares || 0;
        tx.update(marketRef, {
          [`stocks.${s.ticker}.soldShares`]: Math.max(0, curSold - qty)
        });
      });

      state.cash = +(state.cash + revenue).toFixed(4);
      state.realizedTradeProfit = +(state.realizedTradeProfit + (revenue - costSold)).toFixed(2);
      pos.shares -= qty;
      pos.costBasis = Math.max(0, +(pos.costBasis - costSold).toFixed(2));
      if (pos.shares === 0) delete state.portfolio[s.ticker];

      saveGame();
      await syncToFirestore();
      renderAll();
      renderModal();
      renderTopHolders(s.ticker);
    } catch (e) {
      alert("Gagal menjual saham.");
    }
  };

  // Master Tick Global setiap 2 detik
  tickMarket = async function () {
    const hourlyDiv = getHourlyDividendIncome();
    if (hourlyDiv > 0) {
      const perSec = hourlyDiv / 3600;
      state.cash += perSec;
      state.earnedFromDividends += perSec;
      renderAll();
    }

    try {
      await fsOps.runTransaction(firestore, async (tx) => {
        const mDoc = await tx.get(marketRef);
        if (!mDoc.exists()) return;
        const mData = mDoc.data();
        const now = Date.now();
        if (now - (mData.lastTickAt || 0) < 1900) return;

        const nextTick = (mData.tickCount || 1) + 1;
        const updatedStocks = { ...mData.stocks };

        INITIAL_STOCKS.forEach((base, idx) => {
          const st = updatedStocks[base.ticker];
          if (!st) return;
          const prevCandle = st.history[st.history.length - 1];
          const newCandle = computeRealisticNextCandle(prevCandle, base, nextTick + idx * 10, st.openSession);
          st.price = newCandle.c;
          st.history.push(newCandle);
          if (st.history.length > 60) st.history.shift();
        });

        tx.update(marketRef, {
          tickCount: nextTick,
          lastTickAt: now,
          stocks: updatedStocks
        });
      });
    } catch (e) {}
  };
}

const _waitExactFs = setInterval(() => {
  if (fsReady) {
    clearInterval(_waitExactFs);
    initExactGlobalMarket();
  }
}, 250);

// ==========================================
// 15. UNIVERSAL DETERMINISTIC MARKET (100% IDENTIK DI SEMUA DEVICE TANPA DELAY)
// ==========================================
const EPOCH_START = 1735200000000; // Titik awal waktu tetap agar seluruh dunia mulai dari tick yang sama
const TICK_MS = 2000; // Update candle setiap 2 detik

function getUniversalStockState(base, idx, currentTick) {
  // Bangun 60 candle terakhir secara deterministik dari nomor tick universal
  const startTick = currentTick - 59;
  let cur = {
    o: base.price,
    h: base.price,
    l: base.price,
    c: base.price,
    t: EPOCH_START + (startTick - 1) * TICK_MS
  };

  const history = [];
  for (let t = startTick; t <= currentTick; t++) {
    cur = computeRealisticNextCandle(cur, base, t + idx * 100, base.price);
    cur.t = EPOCH_START + t * TICK_MS;
    history.push(cur);
  }

  // Open sesi dihitung per 360 tick (12 menit) agar semua player punya % perubahan sesi yang sama
  const sessionStartTick = Math.floor(currentTick / 360) * 360;
  const openCandle = computeRealisticNextCandle(
    { o: base.price, h: base.price, l: base.price, c: base.price },
    base,
    sessionStartTick + idx * 100,
    base.price
  );

  return {
    price: cur.c,
    openSession: openCandle.o,
    history
  };
}

function syncAllStocksToUniversalClock() {
  const currentTick = Math.floor((Date.now() - EPOCH_START) / TICK_MS);
  state.stocks.forEach((st, idx) => {
    const base = INITIAL_STOCKS[idx];
    if (!base) return;
    const univ = getUniversalStockState(base, idx, currentTick);
    st.price = univ.price;
    st.openSession = univ.openSession;
    st.history = univ.history;
  });
}

// Timpa tickMarket agar selalu mengunci harga ke Universal Clock (100% sama di semua browser)
tickMarket = function () {
  syncAllStocksToUniversalClock();

  const hourlyDiv = getHourlyDividendIncome();
  if (hourlyDiv > 0) {
    const perSec = hourlyDiv / 3600;
    state.cash += perSec;
    state.earnedFromDividends += perSec;
  }

  renderAll();
  if (selectedTicker) renderModal();
};

// Langsung sinkronkan detik ini juga
syncAllStocksToUniversalClock();
renderAll();
if (selectedTicker) renderModal();

// ==========================================
// 16. SERVER-CLOCK DETERMINISTIC ENGINE (100% IDENTIK SEMUA PLAYER)
// ==========================================
let serverClockOffsetMs = 0;

// Kalibrasi jam perangkat terhadap waktu server HTTP agar selisih 0 ms di semua HP/PC
async function calibrateServerClock() {
  try {
    const t0 = Date.now();
    const res = await fetch(window.location.href, { method: "HEAD", cache: "no-store" });
    const dateHeader = res.headers.get("Date");
    if (dateHeader) {
      const t1 = Date.now();
      const serverTime = new Date(dateHeader).getTime() + Math.floor((t1 - t0) / 2);
      serverClockOffsetMs = serverTime - t1;
    }
  } catch (e) {
    serverClockOffsetMs = 0;
  }
}

// Hash integer 32-bit murni (hasil 100% identik di Chrome, Safari, Firefox, Android, iOS)
function pureHash(n) {
  let x = (n | 0) ^ 0x5bf03635;
  x = Math.imul(x ^ (x >>> 16), 0x85ebca6b);
  x = Math.imul(x ^ (x >>> 13), 0xc2b2ae35);
  return ((x ^ (x >>> 16)) >>> 0) / 4294967296;
}

// Hitung candle ke-T untuk saham ke-idx dari titik nol siklus (360 tick = 12 menit per sesi)
function getExactCandleAtTick(base, idx, tick) {
  const SESSION_LEN = 360;
  const sessionIndex = Math.floor(tick / SESSION_LEN);
  const stepInSession = tick % SESSION_LEN;

  // Harga pembukaan sesi ditentukan dari hash nomor sesi (sama di semua perangkat)
  const sOpenRand = pureHash(sessionIndex * 7919 + idx * 1013);
  let price = Math.max(1.0, Math.round(base.price * (0.85 + sOpenRand * 0.30) * 100) / 100);
  const sessionOpen = price;

  const volMap = {
    volatile: 0.026,
    growth: 0.015,
    cyclical: 0.013,
    steady: 0.008,
    dividend: 0.005
  };
  const vol = volMap[base.style] || 0.01;

  let lastCandle = {
    o: price,
    h: price,
    l: price,
    c: price,
    t: (EPOCH_START + tick * TICK_MS)
  };

  // Simulasikan dari step 0 sampai stepInSession secara deterministik
  for (let s = 0; s <= stepInSession; s++) {
    const absTick = sessionIndex * SESSION_LEN + s;
    const r1 = pureHash(absTick * 3571 + idx * 131);
    const r2 = pureHash(absTick * 6151 + idx * 257);
    const r3 = pureHash(absTick * 9283 + idx * 509);

    const o = price;
    const wave = Math.sin(absTick / 16 + idx) * 0.0035;
    let move = ((r1 + r2 - 1) * vol) + wave;

    // Spike / koreksi tajam realistis (7% peluang)
    if (r3 > 0.93) {
      const dir = r1 > 0.48 ? 1 : -1;
      const mag = base.style === "volatile" ? (0.04 + r2 * 0.05) : (0.015 + r2 * 0.02);
      move += dir * mag;
    }

    // Penjaga keseimbangan terhadap harga dasar
    if (o > base.price * 2.2) move -= 0.012;
    if (o < base.price * 0.45) move += 0.012;

    const c = Math.max(1.0, Math.round(o * (1 + move) * 100) / 100);
    const wickUp = Math.round(o * vol * 0.4 * r2 * 100) / 100;
    const wickDown = Math.round(o * vol * 0.4 * r3 * 100) / 100;

    lastCandle = {
      o,
      h: Math.round((Math.max(o, c) + wickUp) * 100) / 100,
      l: Math.max(0.5, Math.round((Math.min(o, c) - wickDown) * 100) / 100),
      c,
      t: EPOCH_START + absTick * TICK_MS
    };
    price = c;
  }

  return { lastCandle, sessionOpen, sessionIndex, stepInSession };
}

function syncExactUniversalStocks() {
  const syncedNow = Date.now() + serverClockOffsetMs;
  const currentTick = Math.floor((syncedNow - EPOCH_START) / TICK_MS);

  state.stocks.forEach((st, idx) => {
    const base = INITIAL_STOCKS[idx];
    if (!base) return;

    // Bangun 60 candle terakhir yang 100% identik di semua perangkat
    const hist = [];
    let sessionOpen = base.price;
    for (let t = currentTick - 59; t <= currentTick; t++) {
      const res = getExactCandleAtTick(base, idx, t);
      hist.push(res.lastCandle);
      if (t === currentTick) {
        sessionOpen = res.sessionOpen;
      }
    }

    st.price = hist[hist.length - 1].c;
    st.openSession = sessionOpen;
    st.history = hist;
  });
}

// Timpa tickMarket agar selalu memakai jam terkalibrasi & hash murni
tickMarket = function () {
  syncExactUniversalStocks();

  const hourlyDiv = getHourlyDividendIncome();
  if (hourlyDiv > 0) {
    const perSec = hourlyDiv / 3600;
    state.cash += perSec;
    state.earnedFromDividends += perSec;
  }

  renderAll();
  if (selectedTicker) renderModal();
};

// Kalibrasi jam & jalankan sinkronisasi segera
calibrateServerClock().then(() => {
  syncExactUniversalStocks();
  renderAll();
  if (selectedTicker) renderModal();
});

// ==========================================
// 17. GLOBAL DETERMINISTIC MARKET NEWS (100% SINKRON SEMUA PLAYER)
// ==========================================
const NEWS_TEMPLATES = [
  { ticker: "NVDA", dir: 1,  bias: 0.014, text: "NVIDIA umumkan chip AI generasi baru, permintaan data center melonjak tajam!" },
  { ticker: "NVDA", dir: -1, bias: -0.013, text: "Regulator perketat izin ekspor GPU AI, saham NVDA tertekan aksi jual." },
  { ticker: "INTC", dir: 1,  bias: 0.015, text: "Intel amankan kontrak manufaktur semikonduktor bernilai miliaran dollar." },
  { ticker: "INTC", dir: -1, bias: -0.014, text: "Intel tunda peluncuran pabrik foundry baru, investor jangka pendek melepas saham." },
  { ticker: "AAPL", dir: 1,  bias: 0.010, text: "Penjualan pre-order iPhone & layanan ekosistem Apple pecahkan rekor kuartalan." },
  { ticker: "AAPL", dir: -1, bias: -0.009, text: "Rantai pasok komponen Apple alami gangguan pengiriman di Asia." },
  { ticker: "TSLA", dir: 1,  bias: 0.019, text: "Tesla resmi luncurkan armada Robotaxi otonom penuh, saham melesat!" },
  { ticker: "TSLA", dir: -1, bias: -0.018, text: "Tesla umumkan pemangkasan harga global & recall perangkat lunak, volatilitas meningkat." },
  { ticker: "MSFT", dir: 1,  bias: 0.010, text: "Pendapatan cloud Azure Microsoft tumbuh 34%, melampaui ekspektasi analis." },
  { ticker: "KO",   dir: 1,  bias: 0.008, text: "Coca-Cola naikkan proyeksi dividen tahunan di tengah tingginya permintaan global." },
  { ticker: "O",    dir: 1,  bias: 0.009, text: "Realty Income catat tingkat hunian properti 99.2%, pemburu dividen memborong saham." },
  { ticker: "XOM",  dir: 1,  bias: 0.013, text: "Harga minyak mentah dunia melonjak akibat pemangkasan pasokan, Exxon Mobil menguat." },
  { ticker: "XOM",  dir: -1, bias: -0.012, text: "Harga minyak dunia terkoreksi tajam, saham sektor energi melemah." },
  { ticker: "AMD",  dir: 1,  bias: 0.016, text: "AMD rebut pangsa pasar prosesor server, analis naikkan target harga." },
  { ticker: "NFLX", dir: 1,  bias: 0.015, text: "Jumlah pelanggan berbayar Netflix bertambah 12 juta dalam satu kuartal!" },
  { ticker: "NFLX", dir: -1, bias: -0.014, text: "Persaingan layanan streaming memanas, pertumbuhan pelanggan Netflix melambat." },
  { ticker: "JPM",  dir: 1,  bias: 0.010, text: "Suku bunga stabil dorong margin bunga bersih JPMorgan Chase naik." },
  { ticker: "PLTR", dir: 1,  bias: 0.018, text: "Palantir menangkan kontrak pertahanan & AI pemerintah jangka panjang." },
  { ticker: "META", dir: 1,  bias: 0.013, text: "Pendapatan iklan digital Meta Platforms melonjak berkat efisiensi AI." },
  { ticker: "T",    dir: -1, bias: -0.008, text: "Beban belanja infrastruktur 5G menekan arus kas jangka pendek AT&T." }
];

const NEWS_INTERVAL_TICKS = 15; // Ganti berita setiap 15 tick (30 detik)

function getActiveNewsAtTick(tick) {
  const newsBlock = Math.floor(tick / NEWS_INTERVAL_TICKS);
  const rand = pureHash(newsBlock * 4999 + 1337);
  const idx = Math.floor(rand * NEWS_TEMPLATES.length);
  const remainingTicks = NEWS_INTERVAL_TICKS - (tick % NEWS_INTERVAL_TICKS);
  return {
    ...NEWS_TEMPLATES[idx],
    remainingSec: remainingTicks * (TICK_MS / 1000)
  };
}

// Perbarui rumus candle agar memperhitungkan bias berita yang sedang aktif
getExactCandleAtTick = function (base, idx, tick) {
  const SESSION_LEN = 360;
  const sessionIndex = Math.floor(tick / SESSION_LEN);
  const stepInSession = tick % SESSION_LEN;

  const sOpenRand = pureHash(sessionIndex * 7919 + idx * 1013);
  let price = Math.max(1.0, Math.round(base.price * (0.85 + sOpenRand * 0.30) * 100) / 100);
  const sessionOpen = price;

  const volMap = {
    volatile: 0.026,
    growth: 0.015,
    cyclical: 0.013,
    steady: 0.008,
    dividend: 0.005
  };
  const vol = volMap[base.style] || 0.01;

  let lastCandle = {
    o: price,
    h: price,
    l: price,
    c: price,
    t: EPOCH_START + tick * TICK_MS
  };

  for (let s = 0; s <= stepInSession; s++) {
    const absTick = sessionIndex * SESSION_LEN + s;
    const r1 = pureHash(absTick * 3571 + idx * 131);
    const r2 = pureHash(absTick * 6151 + idx * 257);
    const r3 = pureHash(absTick * 9283 + idx * 509);

    const activeNews = getActiveNewsAtTick(absTick);
    const newsDrift = activeNews.ticker === base.ticker ? activeNews.bias : 0;

    const o = price;
    const wave = Math.sin(absTick / 16 + idx) * 0.0035;
    let move = ((r1 + r2 - 1) * vol) + wave + newsDrift;

    if (r3 > 0.93) {
      const dir = r1 > 0.48 ? 1 : -1;
      const mag = base.style === "volatile" ? (0.04 + r2 * 0.05) : (0.015 + r2 * 0.02);
      move += dir * mag;
    }

    if (o > base.price * 2.2) move -= 0.012;
    if (o < base.price * 0.45) move += 0.012;

    const c = Math.max(1.0, Math.round(o * (1 + move) * 100) / 100);
    const wickUp = Math.round(o * vol * 0.4 * r2 * 100) / 100;
    const wickDown = Math.round(o * vol * 0.4 * r3 * 100) / 100;

    lastCandle = {
      o,
      h: Math.round((Math.max(o, c) + wickUp) * 100) / 100,
      l: Math.max(0.5, Math.round((Math.min(o, c) - wickDown) * 100) / 100),
      c,
      t: EPOCH_START + absTick * TICK_MS
    };
    price = c;
  }

  return { lastCandle, sessionOpen, sessionIndex, stepInSession };
};

function renderMarketNewsBanner() {
  const card = document.getElementById("market-news-card");
  if (!card) return;

  const syncedNow = Date.now() + serverClockOffsetMs;
  const currentTick = Math.floor((syncedNow - EPOCH_START) / TICK_MS);
  const news = getActiveNewsAtTick(currentTick);

  const badgeEl = document.getElementById("news-badge");
  const timerEl = document.getElementById("news-timer");
  const textEl = document.getElementById("news-headline");

  const isBull = news.dir > 0;
  card.style.borderLeftColor = isBull ? "var(--green)" : "var(--red)";
  badgeEl.textContent = `${isBull ? "BULLISH" : "BEARISH"} • ${news.ticker}`;
  badgeEl.style.color = isBull ? "var(--green)" : "var(--red)";
  timerEl.textContent = `Berita baru dlm ${news.remainingSec}s`;
  textEl.textContent = news.text;
}

// Sisipkan render berita ke dalam setiap tick pasar
const _prevTickMarket17 = tickMarket;
tickMarket = function () {
  _prevTickMarket17();
  renderMarketNewsBanner();
};

// Klik banner berita langsung buka modal saham yang sedang diberitakan!
document.getElementById("market-news-card")?.addEventListener("click", () => {
  const syncedNow = Date.now() + serverClockOffsetMs;
  const currentTick = Math.floor((syncedNow - EPOCH_START) / TICK_MS);
  const news = getActiveNewsAtTick(currentTick);
  if (news && news.ticker) {
    window.openStockModal(news.ticker);
  }
});

renderMarketNewsBanner();

// ==========================================
// 18. REAL-TIME LISTENER ADMIN GIFT & BROADCAST (PASTE DI PALING BAWAH)
// ==========================================
let lastHandledGiftId = 0;

function startAdminRealtimeReceiver() {
  if (!fsReady || !firestore || !fsOps) return;

  // 1. Dengarkan perubahan akun player real-time (terima Give Dollar dari Admin seketika!)
  const myPlayerRef = fsOps.doc(firestore, "players", state.playerId);
  fsOps.onSnapshot(myPlayerRef, (snap) => {
    if (!snap.exists()) return;
    const data = snap.data();

    // Deteksi jika admin baru saja mengirim dollar atau mengubah stats
    if (data.adminGiftId && data.adminGiftId !== lastHandledGiftId) {
      lastHandledGiftId = data.adminGiftId;
      state.cash = Number(data.cash || state.cash);
      saveGame();
      renderAll();
      alert(`ADMIN GIFT! Anda menerima +${fmtMoney(data.adminGiftAmount || 0)}!`);
    } else if (typeof data.cash === "number" && Math.abs(data.cash - state.cash) > 5) {
      // Sinkronkan jika admin melakukan Set Cash / Tarik Cash
      state.cash = data.cash;
      saveGame();
      renderAll();
    }

    if (data.username && data.username !== state.username) {
      state.username = data.username;
      updateProfileAccountUI();
    }
    if (data.clickPower && data.clickPower !== state.clickPower) {
      state.clickPower = data.clickPower;
      renderAll();
    }
  });

  // 2. Dengarkan Global Broadcast dari Admin
  const bcRef = fsOps.doc(firestore, "config", "broadcast");
  fsOps.onSnapshot(bcRef, (snap) => {
    let banner = document.getElementById("admin-broadcast-banner");
    if (!snap.exists() || !snap.data().active || !snap.data().message) {
      if (banner) banner.remove();
      return;
    }

    if (!banner) {
      banner = document.createElement("div");
      banner.id = "admin-broadcast-banner";
      banner.style.cssText =
        "background:#f59e0b;color:#000;padding:8px 14px;font-size:0.8rem;font-weight:700;text-align:center;";
      document.querySelector(".app-shell")?.insertBefore(banner, document.querySelector(".content"));
    }
    banner.textContent = "ADMIN: " + snap.data().message;
  });
}

const _waitAdminRx = setInterval(() => {
  if (fsReady) {
    clearInterval(_waitAdminRx);
    startAdminRealtimeReceiver();
  }
}, 300);

// ==========================================
// 19. SISTEM AKUISISI MAYORITAS (>50% = CEO + BONUS DIVIDEN + PROFIL EMAS)
// ==========================================
const CEO_DIVIDEND_BONUS = 0.35; // +35% bonus dividen untuk perusahaan yang diakuisisi (>50%)

function getOwnedCEOs() {
  const ceoCompanies = [];
  for (const ticker in state.portfolio) {
    const pos = state.portfolio[ticker];
    if (!pos || pos.shares <= 0) continue;
    const stock = state.stocks.find((s) => s.ticker === ticker);
    if (!stock) continue;

    const pct = (pos.shares / stock.totalShares) * 100;
    if (pct > 50) {
      const baseDiv = pos.shares * stock.price * stock.divHourly;
      const bonusDiv = baseDiv * CEO_DIVIDEND_BONUS;
      ceoCompanies.push({
        ticker: stock.ticker,
        name: stock.name,
        shares: pos.shares,
        totalShares: stock.totalShares,
        pct,
        baseDiv,
        bonusDiv
      });
    }
  }
  return ceoCompanies;
}

// 1. Override getHourlyDividendIncome agar menghitung +35% bonus CEO
const _baseHourlyDiv19 = getHourlyDividendIncome;
getHourlyDividendIncome = function () {
  let total = 0;
  for (const ticker in state.portfolio) {
    const pos = state.portfolio[ticker];
    if (pos && pos.shares > 0) {
      const stock = state.stocks.find((s) => s.ticker === ticker);
      if (stock) {
        const pct = (pos.shares / stock.totalShares) * 100;
        const mult = pct > 50 ? (1 + CEO_DIVIDEND_BONUS) : 1;
        total += pos.shares * stock.price * stock.divHourly * mult;
      }
    }
  }
  return total;
};

// 2. Inject kartu "Perusahaan Saya (CEO)" di Tab Profile
function ensureCEOCardInProfile() {
  if (document.getElementById("ceo-companies-card")) return;
  const profileTab = document.getElementById("tab-profile");
  if (!profileTab) return;

  const card = document.createElement("div");
  card.id = "ceo-companies-card";
  card.className = "card hidden";
  card.style.border = "1px solid #f59e0b";
  card.innerHTML = `
    <div class="row-between mb-4">
      <h4 class="section-title" style="margin:0; color:#f59e0b;">👑 Perusahaan Dikuasai (CEO >50%)</h4>
      <span class="badge" style="background:rgba(245,158,11,0.18); color:#f59e0b; border-color:#f59e0b;">+35% Dividen</span>
    </div>
    <p class="label-muted text-xs mb-8">Anda memegang kendali mayoritas dan menerima bonus dividen CEO setiap jam.</p>
    <div id="ceo-companies-list" style="display:flex; flex-direction:column; gap:8px;"></div>
  `;

  // Sisipkan tepat di bawah kartu header profil
  const headerCard = profileTab.querySelector(".profile-header-card");
  if (headerCard && headerCard.nextSibling) {
    profileTab.insertBefore(card, headerCard.nextSibling);
  } else {
    profileTab.prepend(card);
  }
}

// 3. Perbarui tampilan Profil (Avatar Emas, Gelar CEO, & Daftar Perusahaan)
function updateCEOProfileUI() {
  ensureCEOCardInProfile();
  const ceos = getOwnedCEOs();
  const headerCard = document.querySelector("#tab-profile .profile-header-card");
  const avatarEl = document.querySelector("#tab-profile .avatar");
  const titleEl = document.getElementById("player-title");
  const usnEl = document.getElementById("profile-usn-text");
  const ceoCard = document.getElementById("ceo-companies-card");
  const ceoListEl = document.getElementById("ceo-companies-list");

  if (ceos.length > 0) {
    // Ubah styling header profil menjadi tema Gold Executive CEO
    if (headerCard) {
      headerCard.style.border = "1px solid #f59e0b";
      headerCard.style.background = "linear-gradient(135deg, rgba(245,158,11,0.14), rgba(18,23,33,0.95))";
    }
    if (avatarEl) {
      avatarEl.style.background = "linear-gradient(135deg, #f59e0b, #d97706)";
      avatarEl.style.color = "#000";
      avatarEl.style.boxShadow = "0 0 14px rgba(245,158,11,0.45)";
      avatarEl.textContent = "👑";
    }
    if (usnEl) {
      usnEl.innerHTML = `${state.username} <span class="badge" style="background:#f59e0b; color:#000; margin-left:4px;">CEO</span>`;
    }
    if (titleEl) {
      const topCeo = ceos.sort((a, b) => b.bonusDiv - a.bonusDiv)[0];
      titleEl.style.color = "#f59e0b";
      titleEl.textContent = ceos.length === 1
        ? `👑 CEO ${topCeo.name}`
        : `👑 Konglomerat CEO (${ceos.length} Perusahaan)`;
    }

    if (ceoCard && ceoListEl) {
      ceoCard.classList.remove("hidden");
      ceoListEl.innerHTML = ceos.map((c) => `
        <div class="row-between" style="background:var(--bg-elevated); padding:9px 11px; border-radius:9px; border:1px solid rgba(245,158,11,0.35);">
          <div>
            <strong>${c.ticker} • ${c.name}</strong>
            <div class="label-muted text-xs">Kepemilikan: ${c.pct.toFixed(2)}% (${c.shares}/${c.totalShares} lbr)</div>
          </div>
          <div style="text-align:right;">
            <strong class="text-green">+${fmtMoney(c.bonusDiv)}/j</strong>
            <div class="text-xs" style="color:#f59e0b;">Bonus CEO</div>
          </div>
        </div>
      `).join("");
    }
  } else {
    // Kembalikan ke tampilan normal jika belum/tidak lagi memegang >50%
    if (headerCard) {
      headerCard.style.border = "";
      headerCard.style.background = "";
    }
    if (avatarEl) {
      avatarEl.style.background = "";
      avatarEl.style.color = "";
      avatarEl.style.boxShadow = "";
      avatarEl.textContent = state.username.slice(0, 2).toUpperCase();
    }
    if (usnEl) usnEl.textContent = state.username;
    if (titleEl) titleEl.style.color = "";
    if (ceoCard) ceoCard.classList.add("hidden");
  }
}

// 4. Hook ke renderAll & renderModal agar status CEO selalu tampil real-time
const _prevRenderAll19 = renderAll;
renderAll = function () {
  _prevRenderAll19();
  updateCEOProfileUI();
};

const _prevRenderModal19 = renderModal;
renderModal = function () {
  _prevRenderModal19();
  const s = state.stocks.find((item) => item.ticker === selectedTicker);
  if (!s) return;

  const pos = state.portfolio[s.ticker] || { shares: 0 };
  const pct = (pos.shares / s.totalShares) * 100;
  const pctEl = document.getElementById("modal-own-percent");
  const divEl = document.getElementById("modal-own-div");
  const barEl = document.getElementById("modal-own-bar");

  if (pct > 50) {
    const totalCeoDiv = pos.shares * s.price * s.divHourly * (1 + CEO_DIVIDEND_BONUS);
    if (pctEl) {
      pctEl.innerHTML = `<span style="color:#f59e0b;">👑 CEO (${pct.toFixed(2)}%)</span>`;
    }
    if (divEl) {
      divEl.textContent = `+${fmtMoney(totalCeoDiv)}/jam (+35%)`;
    }
    if (barEl) {
      barEl.style.background = "#f59e0b";
    }
  } else {
    if (barEl) barEl.style.background = "";
  }
};

// Jalankan update awal
updateCEOProfileUI();

// ==========================================
// 20. HARDCORE ECONOMY & CAREER UPGRADE SYSTEM (PASTE DI PALING BAWAH)
// ==========================================
const CAREER_TIERS = [
  { level: 1,  title: "Kurir Paket Harian",        icon: "📦", power: 0.25, cost: 65 },
  { level: 2,  title: "Barista Kedai Kopi",        icon: "☕", power: 0.50, cost: 180 },
  { level: 3,  title: "Staff Administrasi",        icon: "📋", power: 1.00, cost: 480 },
  { level: 4,  title: "Sales Executive",           icon: "💼", power: 2.00, cost: 1250 },
  { level: 5,  title: "Junior Web Developer",      icon: "💻", power: 4.00, cost: 3200 },
  { level: 6,  title: "Data Analyst",              icon: "📊", power: 7.50, cost: 8500 },
  { level: 7,  title: "Senior Software Engineer",  icon: "⚙️", power: 14.00, cost: 22000 },
  { level: 8,  title: "Product Manager",           icon: "🚀", power: 26.00, cost: 58000 },
  { level: 9,  title: "Investment Banker",         icon: "🏦", power: 48.00, cost: 150000 },
  { level: 10, title: "Hedge Fund Trader",         icon: "📈", power: 90.00, cost: 400000 },
  { level: 11, title: "VP of Global Finance",      icon: "🏛️", power: 165.00, cost: 1100000 },
  { level: 12, title: "Managing Director",         icon: "👑", power: 300.00, cost: 3000000 }
];

const DIVIDEND_REALISM_FACTOR = 0.25; // Dividen dibuat 4x lebih menantang agar tidak terlalu cepat kaya

function getCareerInfo(level) {
  const idx = Math.min(CAREER_TIERS.length - 1, Math.max(0, level - 1));
  const current = CAREER_TIERS[idx];
  const next = CAREER_TIERS[idx + 1] || null;
  if (level <= CAREER_TIERS.length) {
    return { ...current, next };
  }
  // Jika sudah melewati level 12 (End-game)
  const extra = level - CAREER_TIERS.length;
  return {
    level,
    title: `Managing Director Tier ${extra + 1}`,
    icon: "👑",
    power: +(300 * Math.pow(1.35, extra)).toFixed(2),
    cost: Math.floor(3000000 * Math.pow(2.2, extra)),
    next: {
      title: `Managing Director Tier ${extra + 2}`,
      power: +(300 * Math.pow(1.35, extra + 1)).toFixed(2)
    }
  };
}

// 1. Sesuaikan clickPower awal & setiap level agar mengikuti tabel karier
state.clickPower = getCareerInfo(state.clickLevel).power;

getUpgradeCost = function () {
  return getCareerInfo(state.clickLevel).cost;
};

// 2. Perketat ekonomi dividen agar lebih realistis & menantang
getHourlyDividendIncome = function () {
  let total = 0;
  for (const ticker in state.portfolio) {
    const pos = state.portfolio[ticker];
    if (pos && pos.shares > 0) {
      const stock = state.stocks.find((s) => s.ticker === ticker);
      if (stock) {
        const pct = (pos.shares / stock.totalShares) * 100;
        const ceoMult = pct > 50 ? (1 + (typeof CEO_DIVIDEND_BONUS !== "undefined" ? CEO_DIVIDEND_BONUS : 0.35)) : 1;
        total += pos.shares * stock.price * (stock.divHourly * DIVIDEND_REALISM_FACTOR) * ceoMult;
      }
    }
  }
  return total;
};

// 3. Rombak UI Kartu Upgrade Skill Kerja menjadi Career Card interaktif
function upgradeCareerCardUI() {
  const bar = document.querySelector("#tab-earning .upgrade-bar");
  if (!bar) return;

  const career = getCareerInfo(state.clickLevel);
  const cost = getUpgradeCost();
  const canAfford = state.cash >= cost;
  const progressPct = Math.min(100, (state.cash / cost) * 100);

  bar.style.flexDirection = "column";
  bar.style.alignItems = "stretch";
  bar.style.gap = "10px";

  bar.innerHTML = `
    <div class="row-between">
      <div class="row-center gap-8">
        <div style="width:40px; height:40px; border-radius:10px; background:var(--bg-elevated); border:1px solid var(--border); display:flex; align-items:center; justify-content:center; font-size:1.25rem;">
          ${career.icon}
        </div>
        <div>
          <div class="row-center gap-8">
            <strong style="font-size:0.9rem;">${career.title}</strong>
            <span class="badge">Lv.${state.clickLevel}</span>
          </div>
          <p class="label-muted text-xs" style="margin-top:2px;">
            ${career.next
              ? `Promosi: <strong>${career.next.title}</strong> (+${fmtMoney(career.next.power)}/tap)`
              : `Jabatan Puncak • +${fmtMoney(career.power)}/tap`}
          </p>
        </div>
      </div>
    </div>

    <div style="background:var(--bg-app); height:6px; border-radius:999px; overflow:hidden; border:1px solid var(--border);">
      <div style="height:100%; width:${progressPct.toFixed(1)}%; background:${canAfford ? "var(--green)" : "var(--accent)"}; transition:width 0.2s;"></div>
    </div>

    <div class="row-between">
      <span class="label-muted text-xs">Tabungan Promosi: ${progressPct.toFixed(0)}%</span>
      <button id="btn-upgrade-career-exec" class="btn btn-primary" ${canAfford ? "" : "disabled"}>
        ${canAfford ? `Naik Jabatan (${fmtCompact(cost)})` : `Butuh ${fmtCompact(cost)}`}
      </button>
    </div>
  `;

  document.getElementById("btn-upgrade-career-exec")?.addEventListener("click", async () => {
    const reqCost = getUpgradeCost();
    if (state.cash < reqCost) return;

    state.cash -= reqCost;
    state.clickLevel += 1;
    state.clickPower = getCareerInfo(state.clickLevel).power;

    saveGame();
    if (typeof syncToFirestore === "function") await syncToFirestore();
    renderAll();
  });
}

// 4. Hook ke renderAll & renderModal agar tampilan karier & dividen selaras
const _prevRenderAll20 = renderAll;
renderAll = function () {
  state.clickPower = getCareerInfo(state.clickLevel).power;
  _prevRenderAll20();
  upgradeCareerCardUI();

  // Tampilkan nama profesi aktif di badge Earning
  const career = getCareerInfo(state.clickLevel);
  const badgeEl = document.getElementById("click-level-badge");
  if (badgeEl) {
    badgeEl.textContent = `${career.icon} ${career.title} • +${fmtMoney(state.clickPower)}/klik`;
  }
};

const _prevRenderModal20 = renderModal;
renderModal = function () {
  _prevRenderModal20();
  const s = state.stocks.find((item) => item.ticker === selectedTicker);
  if (!s) return;

  const pos = state.portfolio[s.ticker] || { shares: 0 };
  const pct = (pos.shares / s.totalShares) * 100;
  const ceoMult = pct > 50 ? 1.35 : 1;
  const realDivHourly = pos.shares * s.price * (s.divHourly * DIVIDEND_REALISM_FACTOR) * ceoMult;

  const divYieldEl = document.getElementById("modal-div-yield");
  const ownDivEl = document.getElementById("modal-own-div");
  if (divYieldEl) {
    divYieldEl.textContent = `${(s.divHourly * DIVIDEND_REALISM_FACTOR * 100).toFixed(2)}% / jam`;
  }
  if (ownDivEl) {
    ownDivEl.textContent = `+${fmtMoney(realDivHourly)}/jam${pct > 50 ? " (CEO)" : ""}`;
  }
};

renderAll();

// ==========================================
// 21. VIP MEMBER (REDEEM CODE) & EVENT X5 CLICK 30 DETIK (PASTE DI PALING BAWAH)
// ==========================================
const DEFAULT_VIP_CODES = ["VIP2026", "SULTAN5X", "MEMBERPRO", "CLIKIWVIP"];

if (typeof state.isMember === "undefined") {
  state.isMember = false;
}

let boost5xEndTime = 0; // Timestamp berakhirnya event x5 (0 = tidak aktif)

function isBoost5xActive() {
  return state.isMember && Date.now() < boost5xEndTime;
}

function getBoostRemainingSec() {
  if (!isBoost5xActive()) return 0;
  return Math.max(0, Math.ceil((boost5xEndTime - Date.now()) / 1000));
}

// 1. Inject Kotak Redeem Code VIP Member di Tab Profile
function ensureRedeemCardInProfile() {
  if (document.getElementById("vip-redeem-card")) return;
  const profileTab = document.getElementById("tab-profile");
  if (!profileTab) return;

  const card = document.createElement("div");
  card.id = "vip-redeem-card";
  card.className = "card";
  card.innerHTML = `
    <div class="row-between mb-4">
      <h4 class="section-title" style="margin:0;">👑 Status VIP Member</h4>
      <span class="badge" id="vip-status-badge">Non-Member</span>
    </div>
    <p class="label-muted text-xs mb-8" id="vip-desc-text">
      Masukkan Redeem Code dari Admin untuk membuka tampilan VIP & tombol <strong>x5 Klik (30 Detik)</strong>.
    </p>
    <div class="row-between" id="vip-redeem-form" style="gap:8px;">
      <input type="text" id="input-redeem-code" placeholder="Masukkan kode voucher..." style="flex:1; background:var(--bg-app); border:1px solid var(--border); color:var(--text-main); padding:8px 10px; border-radius:8px; font-size:0.82rem; text-transform:uppercase;" />
      <button id="btn-redeem-code" class="btn btn-primary">Redeem</button>
    </div>
  `;

  // Sisipkan di atas kartu Akun & Cloud Save
  const firstStatCard = profileTab.querySelectorAll(".card")[1];
  if (firstStatCard) {
    profileTab.insertBefore(card, firstStatCard);
  } else {
    profileTab.appendChild(card);
  }

  document.getElementById("btn-redeem-code")?.addEventListener("click", handleRedeemCode);
}

async function handleRedeemCode() {
  const inputEl = document.getElementById("input-redeem-code");
  const code = (inputEl?.value || "").trim().toUpperCase();
  if (!code) return;

  let isValid = DEFAULT_VIP_CODES.includes(code);

  // Cek juga kode dinamis dari Firestore (collection 'redeem_codes', doc = KODE) jika admin membuat kode baru
  if (!isValid && fsReady && firestore && fsOps) {
    try {
      const codeSnap = await fsOps.getDoc(fsOps.doc(firestore, "redeem_codes", code));
      if (codeSnap.exists() && codeSnap.data().active !== false) {
        isValid = true;
      }
    } catch (e) {}
  }

  if (!isValid) {
    alert("Kode redeem tidak valid atau sudah kadaluarsa!");
    return;
  }

  state.isMember = true;
  inputEl.value = "";
  saveGame();

  // Simpan status isMember ke Firestore
  if (fsReady && firestore && fsOps) {
    try {
      await fsOps.setDoc(
        fsOps.doc(firestore, "players", state.playerId),
        { isMember: true, vipActivatedAt: Date.now() },
        { merge: true }
      );
    } catch (e) {}
  }

  renderAll();
  alert("Selamat! Status VIP MEMBER aktif! Cek tab Earning untuk tampilan VIP & tombol x5 Pendapatan.");
}

// 2. Inject Tombol Event x5 Pendapatan (30 Detik) di Tab Earning
function ensureBoost5xBarInEarning() {
  if (document.getElementById("boost-5x-card")) return;
  const earningTab = document.getElementById("tab-earning");
  const balanceCard = earningTab?.querySelector(".balance-card");
  if (!earningTab || !balanceCard) return;

  const box = document.createElement("div");
  box.id = "boost-5x-card";
  box.className = "card";
  box.style.padding = "10px 14px";
  box.innerHTML = `
    <div class="row-between" style="gap:10px;">
      <div>
        <div class="row-center gap-8">
          <strong style="font-size:0.86rem;" id="boost-5x-title">⚡ Event x5 Klik (30 Detik)</strong>
          <span class="badge" id="boost-5x-tag">VIP ONLY</span>
        </div>
        <p class="label-muted text-xs" id="boost-5x-sub" style="margin-top:2px;">
          Redeem kode di tab Profile untuk membuka fitur ini
        </p>
      </div>
      <button id="btn-activate-5x" class="btn btn-primary" disabled>Terkunci</button>
    </div>
  `;

  balanceCard.insertAdjacentElement("afterend", box);

  document.getElementById("btn-activate-5x")?.addEventListener("click", () => {
    if (!state.isMember) {
      alert("Fitur ini khusus VIP Member! Masukkan Redeem Code di tab Profile.");
      return;
    }
    if (isBoost5xActive()) return;

    boost5xEndTime = Date.now() + 30000; // Aktif 30 detik
    renderAll();
  });
}

// 3. Perbarui Tampilan VIP Kotak Uang Tunai & Status Tombol x5
function updateVIPAndBoostUI() {
  ensureRedeemCardInProfile();
  ensureBoost5xBarInEarning();

  const balanceCard = document.querySelector("#tab-earning .balance-card");
  const vipBadge = document.getElementById("vip-status-badge");
  const vipDesc = document.getElementById("vip-desc-text");
  const vipForm = document.getElementById("vip-redeem-form");
  const vipCard = document.getElementById("vip-redeem-card");

  const boostCard = document.getElementById("boost-5x-card");
  const boostTag = document.getElementById("boost-5x-tag");
  const boostSub = document.getElementById("boost-5x-sub");
  const btn5x = document.getElementById("btn-activate-5x");

  const active5x = isBoost5xActive();
  const remSec = getBoostRemainingSec();

  // Update UI di Profile
  if (state.isMember) {
    if (vipBadge) {
      vipBadge.textContent = "👑 VIP AKTIF";
      vipBadge.style.background = "rgba(245, 158, 11, 0.2)";
      vipBadge.style.color = "#f59e0b";
      vipBadge.style.borderColor = "#f59e0b";
    }
    if (vipDesc) {
      vipDesc.innerHTML = "Akun Anda berstatus <strong>VIP Member Permanen</strong>. Nikmati tampilan eksklusif & tombol x5 Klik!";
    }
    if (vipForm) vipForm.style.display = "none";
    if (vipCard) vipCard.style.borderColor = "#f59e0b";
  }

  // Update Tampilan Kotak Uang Tunai di Earning (Efek Spesial Member)
  if (balanceCard) {
    if (state.isMember) {
      balanceCard.style.border = active5x ? "1.5px solid #f59e0b" : "1px solid rgba(245, 158, 11, 0.55)";
      balanceCard.style.background = active5x
        ? "linear-gradient(135deg, rgba(245,158,11,0.24), rgba(16,185,129,0.12), var(--bg-card))"
        : "linear-gradient(135deg, rgba(245,158,11,0.14), rgba(59,130,246,0.08), var(--bg-card))";
      balanceCard.style.boxShadow = active5x
        ? "0 0 22px rgba(245, 158, 11, 0.35)"
        : "0 4px 16px rgba(245, 158, 11, 0.12)";

      const labelTop = balanceCard.querySelector(".label-muted");
      if (labelTop && !labelTop.dataset.vipTagged) {
        labelTop.innerHTML = `Uang Tunai <span class="badge" style="background:#f59e0b; color:#000; margin-left:6px; font-size:0.65rem;">👑 VIP MEMBER</span>`;
        labelTop.dataset.vipTagged = "1";
      }
    } else {
      balanceCard.style.border = "";
      balanceCard.style.background = "";
      balanceCard.style.boxShadow = "";
    }
  }

  // Update Tombol Event x5
  if (btn5x && boostTag && boostSub && boostCard) {
    if (!state.isMember) {
      boostTag.textContent = "VIP ONLY";
      boostSub.textContent = "Redeem kode di tab Profile untuk membuka fitur ini";
      btn5x.textContent = "Terkunci";
      btn5x.disabled = true;
    } else if (active5x) {
      boostCard.style.borderColor = "#f59e0b";
      boostTag.textContent = `AKTIF • ${remSec}s`;
      boostTag.style.background = "#f59e0b";
      boostTag.style.color = "#000";
      boostSub.innerHTML = `<strong style="color:#f59e0b;">Pendapatan klik x5 lipat sedang berjalan!</strong>`;
      btn5x.textContent = `x5 Aktif (${remSec}s)`;
      btn5x.style.background = "#f59e0b";
      btn5x.style.color = "#000";
      btn5x.disabled = true;
    } else {
      boostCard.style.borderColor = "rgba(245, 158, 11, 0.45)";
      boostTag.textContent = "SIAP DIPAKAI";
      boostTag.style.background = "";
      boostTag.style.color = "#10b981";
      boostSub.textContent = "Klik tombol di kanan untuk aktifkan x5 selama 30 detik";
      btn5x.textContent = "Aktifkan x5";
      btn5x.style.background = "#10b981";
      btn5x.style.color = "#fff";
      btn5x.disabled = false;
    }
  }

  // Perbarui label pendapatan per tap jika x5 sedang aktif
  const activeMult = active5x ? 5 : 1;
  const effectivePower = +(state.clickPower * activeMult).toFixed(2);
  const powerLabel = document.getElementById("click-power-label");
  if (powerLabel) {
    powerLabel.innerHTML = active5x
      ? `<strong style="color:#f59e0b;">⚡ +${fmtMoney(effectivePower)} setiap tap (x5 BOOST!)</strong>`
      : `+${fmtMoney(state.clickPower)} setiap tap`;
  }
}

// 4. Override handleTap agar menghitung x5 saat event aktif
const _origHandleTap21 = handleTap;
handleTap = function (e) {
  const mult = isBoost5xActive() ? 5 : 1;
  const gain = +(state.clickPower * mult).toFixed(2);

  state.cash += gain;
  state.earnedFromClicks += gain;
  state.totalTaps += 1;

  const pad = document.getElementById("click-pad");
  const rect = pad.getBoundingClientRect();
  const clientX = e.touches ? e.touches[0].clientX : e.clientX;
  const clientY = e.touches ? e.touches[0].clientY : e.clientY;

  const el = document.createElement("span");
  el.className = "float-text";
  el.textContent = mult > 1 ? `+${fmtMoney(gain)} ⚡x5` : `+${fmtMoney(gain)}`;
  if (mult > 1) {
    el.style.color = "#f59e0b";
    el.style.fontSize = "1.1rem";
  }
  el.style.left = `${(clientX || rect.left + rect.width / 2) - rect.left - 24}px`;
  el.style.top = `${(clientY || rect.top + rect.height / 2) - rect.top - 10}px`;
  pad.appendChild(el);
  setTimeout(() => el.remove(), 750);

  renderAll();
};

// Re-bind click-pad agar memakai handleTap versi x5
const oldPad = document.getElementById("click-pad");
if (oldPad) {
  const newPad = oldPad.cloneNode(true);
  oldPad.parentNode.replaceChild(newPad, oldPad);
  newPad.addEventListener("click", handleTap);
}

// Hook ke renderAll & timer detik agar countdown 30 detik berjalan mulus
const _prevRenderAll21 = renderAll;
renderAll = function () {
  _prevRenderAll21();
  updateVIPAndBoostUI();
};

setInterval(() => {
  if (boost5xEndTime > 0) {
    updateVIPAndBoostUI();
    if (Date.now() >= boost5xEndTime) {
      boost5xEndTime = 0;
      renderAll();
    }
  }
}, 250);

renderAll();

// ==========================================
// 22. UPDATE EVENT X5 (NON-MEMBER COOLDOWN 120s vs VIP TANPA COOLDOWN)
// ==========================================
const NON_MEMBER_COOLDOWN_MS = 120000; // Cooldown 2 menit (120 detik) untuk Non-Member
let boost5xCooldownEnd = 0;

isBoost5xActive = function () {
  return Date.now() < boost5xEndTime;
};

function isBoostOnCooldown() {
  if (state.isMember) return false;
  return Date.now() < boost5xCooldownEnd;
}

function getCooldownRemainingSec() {
  if (!isBoostOnCooldown()) return 0;
  return Math.max(0, Math.ceil((boost5xCooldownEnd - Date.now()) / 1000));
}

// Re-bind tombol Aktifkan x5 agar mendukung Non-Member (dengan cooldown) & VIP (tanpa cooldown)
const oldBtn5x = document.getElementById("btn-activate-5x");
if (oldBtn5x) {
  const newBtn5x = oldBtn5x.cloneNode(true);
  oldBtn5x.parentNode.replaceChild(newBtn5x, oldBtn5x);

  newBtn5x.addEventListener("click", () => {
    if (isBoost5xActive()) return;
    if (isBoostOnCooldown()) {
      alert(`Tunggu cooldown ${getCooldownRemainingSec()} detik lagi, atau aktifkan VIP Member agar tanpa cooldown!`);
      return;
    }

    boost5xEndTime = Date.now() + 30000; // Aktif 30 detik
    if (!state.isMember) {
      boost5xCooldownEnd = boost5xEndTime + NON_MEMBER_COOLDOWN_MS; // 30s aktif + 120s cooldown
    }
    renderAll();
  });
}

// Override updateVIPAndBoostUI untuk menampilkan status Non-Member, Active 30s, & Cooldown
updateVIPAndBoostUI = function () {
  ensureRedeemCardInProfile();
  ensureBoost5xBarInEarning();

  const balanceCard = document.querySelector("#tab-earning .balance-card");
  const vipBadge = document.getElementById("vip-status-badge");
  const vipDesc = document.getElementById("vip-desc-text");
  const vipForm = document.getElementById("vip-redeem-form");
  const vipCard = document.getElementById("vip-redeem-card");

  const boostCard = document.getElementById("boost-5x-card");
  const boostTag = document.getElementById("boost-5x-tag");
  const boostSub = document.getElementById("boost-5x-sub");
  const btn5x = document.getElementById("btn-activate-5x");

  const active5x = isBoost5xActive();
  const remSec = getBoostRemainingSec();
  const onCooldown = isBoostOnCooldown();
  const cdSec = getCooldownRemainingSec();

  // Status di Tab Profile
  if (state.isMember) {
    if (vipBadge) {
      vipBadge.textContent = "👑 VIP AKTIF";
      vipBadge.style.background = "rgba(245, 158, 11, 0.2)";
      vipBadge.style.color = "#f59e0b";
      vipBadge.style.borderColor = "#f59e0b";
    }
    if (vipDesc) {
      vipDesc.innerHTML = "Akun Anda berstatus <strong>VIP Member</strong>: Kotak Uang Tunai Eksklusif & <strong>x5 Klik Tanpa Cooldown!</strong>";
    }
    if (vipForm) vipForm.style.display = "none";
    if (vipCard) vipCard.style.borderColor = "#f59e0b";
  }

  // Tampilan Kotak Uang Tunai di Earning
  if (balanceCard) {
    if (state.isMember) {
      balanceCard.style.border = active5x ? "1.5px solid #f59e0b" : "1px solid rgba(245, 158, 11, 0.55)";
      balanceCard.style.background = active5x
        ? "linear-gradient(135deg, rgba(245,158,11,0.24), rgba(16,185,129,0.12), var(--bg-card))"
        : "linear-gradient(135deg, rgba(245,158,11,0.14), rgba(59,130,246,0.08), var(--bg-card))";
      balanceCard.style.boxShadow = active5x
        ? "0 0 22px rgba(245, 158, 11, 0.35)"
        : "0 4px 16px rgba(245, 158, 11, 0.12)";

      const labelTop = balanceCard.querySelector(".label-muted");
      if (labelTop && !labelTop.dataset.vipTagged) {
        labelTop.innerHTML = `Uang Tunai <span class="badge" style="background:#f59e0b; color:#000; margin-left:6px; font-size:0.65rem;">👑 VIP MEMBER</span>`;
        labelTop.dataset.vipTagged = "1";
      }
    } else {
      balanceCard.style.border = active5x ? "1.5px solid var(--accent)" : "";
      balanceCard.style.background = "";
      balanceCard.style.boxShadow = "";
    }
  }

  // Status Tombol Event x5
  if (btn5x && boostTag && boostSub && boostCard) {
    if (active5x) {
      boostCard.style.borderColor = state.isMember ? "#f59e0b" : "var(--accent)";
      boostTag.textContent = `AKTIF • ${remSec}s`;
      boostTag.style.background = state.isMember ? "#f59e0b" : "var(--accent)";
      boostTag.style.color = state.isMember ? "#000" : "#fff";
      boostSub.innerHTML = `<strong style="color:${state.isMember ? "#f59e0b" : "var(--accent)"};">Pendapatan klik x5 lipat sedang berjalan!</strong>`;
      btn5x.textContent = `x5 Aktif (${remSec}s)`;
      btn5x.style.background = state.isMember ? "#f59e0b" : "var(--accent)";
      btn5x.style.color = state.isMember ? "#000" : "#fff";
      btn5x.disabled = true;
    } else if (onCooldown) {
      boostCard.style.borderColor = "var(--border)";
      boostTag.textContent = `COOLDOWN • ${cdSec}s`;
      boostTag.style.background = "var(--bg-elevated)";
      boostTag.style.color = "var(--text-muted)";
      boostSub.textContent = `Tunggu ${cdSec}s (Redeem VIP di Profile untuk hapus cooldown)`;
      btn5x.textContent = `Tunggu (${cdSec}s)`;
      btn5x.style.background = "var(--bg-elevated)";
      btn5x.style.color = "var(--text-muted)";
      btn5x.disabled = true;
    } else {
      boostCard.style.borderColor = state.isMember ? "rgba(245, 158, 11, 0.45)" : "var(--border)";
      boostTag.textContent = state.isMember ? "VIP • NO COOLDOWN" : "SIAP (CD 2M)";
      boostTag.style.background = "";
      boostTag.style.color = "#10b981";
      boostSub.textContent = state.isMember
        ? "VIP Mode: Aktifkan x5 selama 30 detik tanpa batas jeda!"
        : "Gratis x5 selama 30 detik (Cooldown 2 menit setelah selesai)";
      btn5x.textContent = "Aktifkan x5";
      btn5x.style.background = "#10b981";
      btn5x.style.color = "#fff";
      btn5x.disabled = false;
    }
  }

  const activeMult = active5x ? 5 : 1;
  const effectivePower = +(state.clickPower * activeMult).toFixed(2);
  const powerLabel = document.getElementById("click-power-label");
  if (powerLabel) {
    powerLabel.innerHTML = active5x
      ? `<strong style="color:${state.isMember ? "#f59e0b" : "var(--accent)"};">⚡ +${fmtMoney(effectivePower)} setiap tap (x5 BOOST!)</strong>`
      : `+${fmtMoney(state.clickPower)} setiap tap`;
  }
};

// Update loop setiap 250ms agar timer aktif & timer cooldown berjalan real-time
setInterval(() => {
  if (boost5xEndTime > 0 || boost5xCooldownEnd > 0) {
    updateVIPAndBoostUI();
    if (boost5xEndTime > 0 && Date.now() >= boost5xEndTime) {
      boost5xEndTime = 0;
      renderAll();
    }
    if (boost5xCooldownEnd > 0 && Date.now() >= boost5xCooldownEnd) {
      boost5xCooldownEnd = 0;
      renderAll();
    }
  }
}, 250);

// Cek kuota pemakaian kode dari Firestore saat player melakukan redeem
handleRedeemCode = async function () {
  const inputEl = document.getElementById("input-redeem-code");
  const code = (inputEl?.value || "").trim().toUpperCase();
  if (!code) return;

  let isValid = DEFAULT_VIP_CODES.includes(code);

  if (!isValid && fsReady && firestore && fsOps) {
    try {
      const codeRef = fsOps.doc(firestore, "redeem_codes", code);
      const codeSnap = await fsOps.getDoc(codeRef);
      if (codeSnap.exists()) {
        const cData = codeSnap.data();
        const maxUses = Number(cData.maxUses || 1);
        const usedCount = Number(cData.usedCount || 0);
        if (cData.active !== false && usedCount < maxUses) {
          isValid = true;
          await fsOps.updateDoc(codeRef, {
            usedCount: usedCount + 1,
            lastUsedBy: state.playerId
          });
        }
      }
    } catch (e) {}
  }

  if (!isValid) {
    alert("Kode redeem tidak valid atau kuota kode sudah habis!");
    return;
  }

  state.isMember = true;
  inputEl.value = "";
  saveGame();

  if (fsReady && firestore && fsOps) {
    try {
      await fsOps.setDoc(
        fsOps.doc(firestore, "players", state.playerId),
        { isMember: true, vipActivatedAt: Date.now() },
        { merge: true }
      );
    } catch (e) {}
  }

  renderAll();
  alert("Selamat! VIP MEMBER aktif! Nikmati tampilan VIP & x5 Klik tanpa cooldown.");
};

renderAll();

// ==========================================
// 23. STANDALONE VIP REDEEM BOX & X5 BOOST (PASTE DI PALING BAWAH)
// ==========================================
(function initStandaloneVIPAndBoost() {
  const BUILTIN_CODES = ["VIP2026", "SULTAN5X", "MEMBERPRO", "CLIKIWVIP"];
  const COOLDOWN_MS = 120000; // 2 menit cooldown untuk Non-Member

  if (typeof state.isMember === "undefined") {
    state.isMember = false;
  }

  let activeUntil = 0;
  let cooldownUntil = 0;

  // 1. Buat Kotak Redeem Code di Tab Profile (paling atas sebelum statistik)
  function buildProfileVIPCard() {
    const profileTab = document.getElementById("tab-profile");
    if (!profileTab || document.getElementById("vip-box-final")) return;

    const card = document.createElement("div");
    card.id = "vip-box-final";
    card.className = "card";
    card.innerHTML = `
      <div class="row-between mb-4">
        <h4 class="section-title" style="margin:0;">👑 Status VIP Member</h4>
        <span class="badge" id="vip-badge-final">Non-Member</span>
      </div>
      <p class="label-muted text-xs mb-8" id="vip-info-final">
        Masukkan Redeem Code dari Admin untuk membuka kotak uang VIP & <strong>x5 Klik Tanpa Cooldown</strong>.
      </p>
      <div class="row-between" id="vip-form-final" style="gap:8px;">
        <input type="text" id="vip-code-input" placeholder="Ketik kode voucher..." style="flex:1; background:var(--bg-app); border:1px solid var(--border); color:var(--text-main); padding:8px 10px; border-radius:8px; font-size:0.82rem; text-transform:uppercase;" />
        <button id="vip-code-submit" class="btn btn-primary">Redeem</button>
      </div>
    `;

    const firstCard = profileTab.firstElementChild;
    if (firstCard && firstCard.nextSibling) {
      profileTab.insertBefore(card, firstCard.nextSibling);
    } else {
      profileTab.prepend(card);
    }

    document.getElementById("vip-code-submit").addEventListener("click", redeemVoucherNow);
  }

  // 2. Buat Kotak Tombol Event x5 (30 Detik) di Tab Earning
  function buildEarningBoostCard() {
    const earningTab = document.getElementById("tab-earning");
    const balCard = earningTab?.querySelector(".balance-card");
    if (!earningTab || !balCard || document.getElementById("boost-box-final")) return;

    const box = document.createElement("div");
    box.id = "boost-box-final";
    box.className = "card";
    box.style.padding = "10px 14px";
    box.innerHTML = `
      <div class="row-between" style="gap:10px;">
        <div>
          <div class="row-center gap-8">
            <strong style="font-size:0.86rem;">⚡ x5 Pendapatan (30 Detik)</strong>
            <span class="badge" id="boost-badge-final">SIAP</span>
          </div>
          <p class="label-muted text-xs" id="boost-sub-final" style="margin-top:2px;">
            Klik tombol untuk aktifkan x5 selama 30 detik
          </p>
        </div>
        <button id="boost-btn-final" class="btn btn-primary">Aktifkan x5</button>
      </div>
    `;

    balCard.insertAdjacentElement("afterend", box);

    document.getElementById("boost-btn-final").addEventListener("click", () => {
      const now = Date.now();
      if (now < activeUntil) return;
      if (!state.isMember && now < cooldownUntil) {
        const sisa = Math.ceil((cooldownUntil - now) / 1000);
        alert(`Sedang cooldown ${sisa} detik! Aktifkan VIP Member di Profile agar tanpa cooldown.`);
        return;
      }

      activeUntil = now + 30000;
      if (!state.isMember) {
        cooldownUntil = activeUntil + COOLDOWN_MS;
      }
      refreshVIPAndBoostView();
    });
  }

  async function redeemVoucherNow() {
    const inp = document.getElementById("vip-code-input");
    const code = (inp?.value || "").trim().toUpperCase();
    if (!code) return;

    let valid = BUILTIN_CODES.includes(code);

    if (!valid && typeof fsReady !== "undefined" && fsReady && firestore && fsOps) {
      try {
        const cRef = fsOps.doc(firestore, "redeem_codes", code);
        const cSnap = await fsOps.getDoc(cRef);
        if (cSnap.exists()) {
          const d = cSnap.data();
          const maxU = Number(d.maxUses || 1);
          const usedU = Number(d.usedCount || 0);
          if (d.active !== false && usedU < maxU) {
            valid = true;
            await fsOps.updateDoc(cRef, {
              usedCount: usedU + 1,
              lastUsedBy: state.playerId
            });
          }
        }
      } catch (e) {}
    }

    if (!valid) {
      alert("Kode redeem salah atau kuota sudah habis!");
      return;
    }

    state.isMember = true;
    inp.value = "";
    saveGame();

    if (typeof fsReady !== "undefined" && fsReady && firestore && fsOps) {
      try {
        await fsOps.setDoc(
          fsOps.doc(firestore, "players", state.playerId),
          { isMember: true },
          { merge: true }
        );
      } catch (e) {}
    }

    refreshVIPAndBoostView();
    alert("Berhasil! VIP MEMBER aktif!");
  }

  function refreshVIPAndBoostView() {
    buildProfileVIPCard();
    buildEarningBoostCard();

    const now = Date.now();
    const is5x = now < activeUntil;
    const isCd = !state.isMember && !is5x && now < cooldownUntil;

    const vipBadge = document.getElementById("vip-badge-final");
    const vipInfo = document.getElementById("vip-info-final");
    const vipForm = document.getElementById("vip-form-final");
    const vipBox = document.getElementById("vip-box-final");

    if (state.isMember && vipBadge && vipInfo && vipForm && vipBox) {
      vipBadge.textContent = "👑 VIP AKTIF";
      vipBadge.style.background = "rgba(245,158,11,0.2)";
      vipBadge.style.color = "#f59e0b";
      vipBadge.style.borderColor = "#f59e0b";
      vipInfo.innerHTML = "Status <strong>VIP Member</strong> aktif: Kotak Uang VIP & <strong>x5 Klik Tanpa Cooldown!</strong>";
      vipForm.style.display = "none";
      vipBox.style.borderColor = "#f59e0b";
    }

    // Efek kotak Uang Tunai di Earning untuk VIP Member
    const balCard = document.querySelector("#tab-earning .balance-card");
    if (balCard && state.isMember) {
      balCard.style.border = is5x ? "1.5px solid #f59e0b" : "1px solid rgba(245,158,11,0.6)";
      balCard.style.background = is5x
        ? "linear-gradient(135deg, rgba(245,158,11,0.25), rgba(16,185,129,0.12), var(--bg-card))"
        : "linear-gradient(135deg, rgba(245,158,11,0.15), rgba(59,130,246,0.08), var(--bg-card))";
      balCard.style.boxShadow = "0 4px 18px rgba(245,158,11,0.18)";
    }

    const bBadge = document.getElementById("boost-badge-final");
    const bSub = document.getElementById("boost-sub-final");
    const bBtn = document.getElementById("boost-btn-final");

    if (bBadge && bSub && bBtn) {
      if (is5x) {
        const s = Math.ceil((activeUntil - now) / 1000);
        bBadge.textContent = `AKTIF • ${s}s`;
        bBadge.style.background = "#f59e0b";
        bBadge.style.color = "#000";
        bSub.innerHTML = `<strong style="color:#f59e0b;">Pendapatan tap x5 lipat aktif!</strong>`;
        bBtn.textContent = `${s}s`;
        bBtn.disabled = true;
      } else if (isCd) {
        const s = Math.ceil((cooldownUntil - now) / 1000);
        bBadge.textContent = `COOLDOWN • ${s}s`;
        bBadge.style.background = "";
        bBadge.style.color = "";
        bSub.textContent = `Tunggu ${s}s (Redeem VIP di Profile untuk tanpa jeda)`;
        bBtn.textContent = `Tunggu (${s}s)`;
        bBtn.disabled = true;
      } else {
        bBadge.textContent = state.isMember ? "VIP • NO CD" : "SIAP (CD 2M)";
        bBadge.style.background = "";
        bBadge.style.color = "#10b981";
        bSub.textContent = state.isMember
          ? "VIP Mode: Aktifkan x5 selama 30 detik tanpa cooldown!"
          : "Gratis x5 selama 30 detik (Cooldown 2 menit)";
        bBtn.textContent = "Aktifkan x5";
        bBtn.style.background = "#10b981";
        bBtn.disabled = false;
      }
    }

    const powerLabel = document.getElementById("click-power-label");
    if (powerLabel) {
      const mult = is5x ? 5 : 1;
      powerLabel.innerHTML = is5x
        ? `<strong style="color:#f59e0b;">⚡ +${fmtMoney(state.clickPower * mult)} setiap tap (x5!)</strong>`
        : `+${fmtMoney(state.clickPower)} setiap tap`;
    }
  }

  // Override handleTap agar mengalikan pendapatan saat x5 aktif
  handleTap = function (e) {
    const mult = Date.now() < activeUntil ? 5 : 1;
    const gain = +(state.clickPower * mult).toFixed(2);

    state.cash += gain;
    state.earnedFromClicks += gain;
    state.totalTaps += 1;

    const pad = document.getElementById("click-pad");
    const rect = pad.getBoundingClientRect();
    const clientX = e.touches ? e.touches[0].clientX : e.clientX;
    const clientY = e.touches ? e.touches[0].clientY : e.clientY;

    const el = document.createElement("span");
    el.className = "float-text";
    el.textContent = mult > 1 ? `+${fmtMoney(gain)} ⚡x5` : `+${fmtMoney(gain)}`;
    if (mult > 1) el.style.color = "#f59e0b";
    el.style.left = `${(clientX || rect.left + rect.width / 2) - rect.left - 24}px`;
    el.style.top = `${(clientY || rect.top + rect.height / 2) - rect.top - 10}px`;
    pad.appendChild(el);
    setTimeout(() => el.remove(), 750);

    renderAll();
    refreshVIPAndBoostView();
  };

  const pad = document.getElementById("click-pad");
  if (pad) {
    const cleanPad = pad.cloneNode(true);
    pad.parentNode.replaceChild(cleanPad, pad);
    cleanPad.addEventListener("click", handleTap);
  }

  buildProfileVIPCard();
  buildEarningBoostCard();
  refreshVIPAndBoostView();
  setInterval(refreshVIPAndBoostView, 300);
})();
