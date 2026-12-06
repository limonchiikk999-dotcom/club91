
const API = "https://api.binance.com/api/v3";

let market = "crypto";
let symbol = "BTCUSDT";
let interval = "15m";
let candles = [];
let currentPrice = 0;
let balance = 10000;
let positions = [];
let chartCanvas;
let chartContext;

const assets = {
  crypto: [
    ["BTCUSDT", "BTC / USDT"],
    ["ETHUSDT", "ETH / USDT"],
    ["BNBUSDT", "BNB / USDT"],
    ["SOLUSDT", "SOL / USDT"]
  ],
  forex: [
    ["EURUSDT", "EUR / USDT"],
    ["GBPUSDT", "GBP / USDT"]
  ],
  stocks: []
};

const $ = id => document.getElementById(id);

function formatPrice(value) {
  return Number(value).toLocaleString("en-US", {
    maximumFractionDigits: value < 1 ? 6 : 2
  });
}

function updateBalance() {
  $("balance").textContent = "$" + formatPrice(balance);
}

function setStatus(message) {
  $("aiStatus").textContent = message;
}

function renderAssets() {
  const list = $("pairList");
  list.innerHTML = "";

  assets[market].forEach(([code, name]) => {
    const button = document.createElement("button");
    button.className = "asset" + (code === symbol ? " active" : "");
    button.textContent = name;

    button.addEventListener("click", () => {
      symbol = code;
      renderAssets();
      loadMarket();
    });

    list.appendChild(button);
  });
}

function setPrice(price) {
  currentPrice = Number(price);
  $("currentPrice").textContent = "$" + formatPrice(currentPrice);
  $("assetName").textContent = symbol.replace("USDT", " / USDT");
  updatePositions();
}

async function loadMarket() {
  if (market !== "crypto") {
    $("currentPrice").textContent = "Нет данных";
    $("chart").innerHTML =
      "<p>Подключение источника данных для этого рынка ещё не выполнено.</p>";
    setStatus("Данные этого рынка пока не подключены.");
    return;
  }

  $("chart").innerHTML = "<p>Загрузка рыночных данных...</p>";
  setStatus("Получаем публичные данные Binance...");

  try {
    const response = await fetch(
      `${API}/klines?symbol=${symbol}&interval=${interval}&limit=80`
    );

    if (!response.ok) {
      throw new Error("Ошибка получения котировок");
    }

    const data = await response.json();

    candles = data.map(item => ({
      time: Number(item[0]),
      open: Number(item[1]),
      high: Number(item[2]),
      low: Number(item[3]),
      close: Number(item[4]),
      volume: Number(item[5])
    }));

    if (!candles.length) {
      throw new Error("Нет данных для графика");
    }

    setPrice(candles[candles.length - 1].close);
    createChart();
    drawChart();

    setStatus(
      "Котировки получены. Автоматический AI-анализ пока не подключён."
    );
  } catch (error) {
    $("chart").innerHTML =
      "<p>Не удалось загрузить котировки. Проверь подключение к интернету.</p>";
    setStatus("Ошибка загрузки данных: " + error.message);
  }
}

function createChart() {
  const container = $("chart");
  container.innerHTML = "";

  chartCanvas = document.createElement("canvas");
  chartCanvas.style.width = "100%";
  chartCanvas.style.height = "100%";
  chartCanvas.style.display = "block";

  container.appendChild(chartCanvas);
  chartContext = chartCanvas.getContext("2d");

  resizeChart();
}

function resizeChart() {
  if (!chartCanvas || !chartContext) return;

  const rect = chartCanvas.getBoundingClientRect();
  const ratio = window.devicePixelRatio || 1;

  chartCanvas.width = rect.width * ratio;
  chartCanvas.height = rect.height * ratio;

  chartContext.setTransform(ratio, 0, 0, ratio, 0, 0);

  drawChart();
}

function drawChart() {
  if (!chartCanvas || !candles.length) return;

  const ctx = chartContext;
  const width = chartCanvas.clientWidth;
  const height = chartCanvas.clientHeight;

  ctx.clearRect(0, 0, width, height);

  const padding = 48;
  const chartWidth = width - padding * 2;
  const chartHeight = height - 35;

  const highest = Math.max(...candles.map(c => c.high));
  const lowest = Math.min(...candles.map(c => c.low));
  const range = highest - lowest || 1;

  const y = price =>
    12 + ((highest - price) / range) * (chartHeight - 24);

  // Сетка графика
  ctx.strokeStyle = "#242424";
  ctx.lineWidth = 1;

  for (let i = 0; i <= 4; i++) {
    const lineY = 12 + (chartHeight - 24) * i / 4;

    ctx.beginPath();
    ctx.moveTo(0, lineY);
    ctx.lineTo(width, lineY);
    ctx.stroke();

    const value = highest - range * i / 4;

    ctx.fillStyle = "#888";
    ctx.font = "10px Arial";
    ctx.fillText(formatPrice(value), width - padding + 5, lineY + 4);
  }

  // Свечи
  const gap = 3;
  const candleWidth = Math.max(
    2,
    (chartWidth / candles.length) - gap
  );

  candles.forEach((candle, index) => {
    const x = padding + index * (chartWidth / candles.length);
    const color = candle.close >= candle.open
      ? "#28d99a"
      : "#ff3939";

    ctx.strokeStyle = color;
    ctx.fillStyle = color;
    ctx.lineWidth = 1;

    // Тень свечи
    ctx.beginPath();
    ctx.moveTo(x + candleWidth / 2, y(candle.high));
    ctx.lineTo(x + candleWidth / 2, y(candle.low));
    ctx.stroke();

    // Тело свечи
    const top = y(Math.max(candle.open, candle.close));
    const bottom = y(Math.min(candle.open, candle.close));
    const bodyHeight = Math.max(1, bottom - top);

    ctx.fillRect(x, top, candleWidth, bodyHeight);
  });

  // Последняя цена
  const last = candles[candles.length - 1].close;
  const lastY = y(last);

  ctx.setLineDash([5, 4]);
  ctx.strokeStyle = "#ff7939";

  ctx.beginPath();
  ctx.moveTo(0, lastY);
  ctx.lineTo(width - padding, lastY);
  ctx.stroke();

  ctx.setLineDash([]);
}

function openTrade(direction) {
  if (!currentPrice) {
    alert("Сначала дождись загрузки котировок.");
    return;
  }

  const amount = Number($("tradeAmount").value);
  const sl = Number($("stopLoss").value);
  const tp = Number($("takeProfit").value);

  if (!Number.isFinite(amount) || amount <= 0 ||
      !Number.isFinite(sl) || sl <= 0 ||
      !Number.isFinite(tp) || tp <= 0) {
    alert("Проверь объём сделки, стоп-лосс и тейк-профит.");
    return;
  }

  if (amount > balance) {
    alert("Недостаточно средств на демо-балансе.");
    return;
  }

  const position = {
    id: Date.now(),
    symbol,
    direction,
    entry: currentPrice,
    amount,
    stop: direction === "buy"
      ? currentPrice * (1 - sl / 100)
      : currentPrice * (1 + sl / 100),
    target: direction === "buy"
      ? currentPrice * (1 + tp / 100)
      : currentPrice * (1 - tp / 100)
  };

  balance -= amount;
  positions.push(position);

  updateBalance();
  renderPositions();
}

function closeTrade(id) {
  const index = positions.findIndex(p => p.id === id);
  if (index === -1) return;

  const position = positions[index];
  const price = currentPrice;

  const change = position.direction === "buy"
    ? (price - position.entry) / position.entry
    : (position.entry - price) / position.entry;

  const profit = position.amount * change;

  balance += position.amount + profit;

  positions.splice(index, 1);

  updateBalance();
  renderPositions();
}

function updatePositions() {
  if (!currentPrice) return;

  positions.forEach(position => {
    const hitStop = position.direction === "buy"
      ? currentPrice <= position.stop
      : currentPrice >= position.stop;

    const hitTarget = position.direction === "buy"
      ? currentPrice >= position.target
      : currentPrice <= position.target;

    if (hitStop || hitTarget) {
      closeTrade(position.id);
    }
  });

  renderPositions();
}

function renderPositions() {
  const container = $("positions");

  if (!positions.length) {
    container.innerHTML =
      '<p class="empty-state">Открытых сделок пока нет</p>';
    return;
  }

  container.innerHTML = "";

  positions.forEach(position => {
    const change = position.direction === "buy"
      ? (currentPrice - position.entry) / position.entry
      : (position.entry - currentPrice) / position.entry;

    const profit = position.amount * change;
    const color = profit >= 0 ? "#28d99a" : "#ff3939";

    const card = document.createElement("div");
    card.style.cssText =
      "padding:14px 0;border-bottom:1px solid #292929;";

    const title = document.createElement("strong");
    title.textContent =
      position.symbol + " · " +
      (position.direction === "buy" ? "ПОКУПКА" : "ПРОДАЖА");

    const details = document.createElement("p");
    details.style.cssText =
      "color:#999;font-size:12px;margin:8px 0;";
    details.textContent =
      "Вход: $" + formatPrice(position.entry) +
      " · Объём: $" + formatPrice(position.amount);

    const result = document.createElement("p");
    result.style.color = color;
    result.textContent =
      "Результат: " + (profit >= 0 ? "+" : "") +
      "$" + formatPrice(profit);

    const close = document.createElement("button");
    close.textContent = "Закрыть сделку";
    close.style.cssText =
      "margin-top:10px;padding:8px 12px;background:#351515;" +
      "color:white;border:1px solid #733030;border-radius:6px;";

    close.addEventListener("click", () => closeTrade(position.id));

    card.append(title, details, result, close);
    container.appendChild(card);
  });
}

// Переключение рынков
document.querySelectorAll(".market-tab").forEach(button => {
  button.addEventListener("click", () => {
    document.querySelectorAll(".market-tab").forEach(item =>
      item.classList.remove("active")
    );

    button.classList.add("active");
    market = button.dataset.market;

    symbol = assets[market][0]?.[0] || "";

    renderAssets();
    loadMarket();
  });
});

// Переключение таймфреймов
document.querySelectorAll(".timeframes button").forEach(button => {
  button.addEventListener("click", () => {
    document.querySelectorAll(".timeframes button").forEach(item =>
      item.classList.remove("selected")
    );

    button.classList.add("selected");
    interval = button.dataset.interval;

    loadMarket();
  });
});

// Демо-торговля
$("buyButton").addEventListener("click", () => openTrade("buy"));
$("sellButton").addEventListener("click", () => openTrade("sell"));

// Обновление графика при изменении размера окна
window.addEventListener("resize", resizeChart);

// Запуск терминала
updateBalance();
renderAssets();
loadMarket();

// Обновляем котировки каждые 15 секунд
setInterval(() => {
  if (market === "crypto") loadMarket();
}, 15000);

