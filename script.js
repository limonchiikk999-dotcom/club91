

const API = "https://api.binance.com/api/v3/klines";

let currentSymbol = "BTCUSDT";
let currentInterval = "15m";
let currentMarket = "crypto";
let currentPrice = 0;
let balance = 10000;
let positions = [];
let candles = [];

const $ = id => document.getElementById(id);

async function loadMarket() {
  if (currentMarket !== "crypto") {
    $("currentPrice").textContent = "Нет данных";
    $("chart").innerHTML =
      '<p style="padding:20px;color:#8b95a7">Данные этого рынка пока не подключены.</p>';
    return;
  }

  try {
    $("currentPrice").textContent = "Загрузка...";

    const response = await fetch(
      `${API}?symbol=${currentSymbol}&interval=${currentInterval}&limit=60`
    );

    if (!response.ok) throw new Error("Ошибка загрузки");

    const data = await response.json();

    candles = data.map(item => ({
      time: item[0],
      open: Number(item[1]),
      high: Number(item[2]),
      low: Number(item[3]),
      close: Number(item[4])
    }));

    currentPrice = candles[candles.length - 1].close;

    $("currentPrice").textContent =
      "$" + currentPrice.toLocaleString("en-US", {
        maximumFractionDigits: 2
      });

    drawChart();
    updatePositions();
  } catch (error) {
    $("currentPrice").textContent = "Нет соединения";
    $("chart").innerHTML =
      '<p style="padding:20px;color:#ff1744">Не удалось загрузить котировки. Проверь подключение.</p>';
  }
}

function drawChart() {
  const container = $("chart");
  container.innerHTML = "";

  const canvas = document.createElement("canvas");
  container.appendChild(canvas);

  const rect = container.getBoundingClientRect();
  const width = Math.max(300, rect.width);
  const height = Math.max(200, rect.height);

  const ratio = window.devicePixelRatio || 1;

  canvas.width = width * ratio;
  canvas.height = height * ratio;

  const ctx = canvas.getContext("2d");
  ctx.scale(ratio, ratio);

  const min = Math.min(...candles.map(c => c.low));
  const max = Math.max(...candles.map(c => c.high));
  const range = max - min || 1;

  const padding = 25;
  const chartHeight = height - padding * 2;
  const chartWidth = width - padding * 2;

  function y(value) {
    return padding + ((max - value) / range) * chartHeight;
  }

  ctx.strokeStyle = "#202a38";
  ctx.lineWidth = 1;

  for (let i = 0; i <= 4; i++) {
    const lineY = padding + (chartHeight / 4) * i;
    ctx.beginPath();
    ctx.moveTo(padding, lineY);
    ctx.lineTo(width - padding, lineY);
    ctx.stroke();
  }

  const step = chartWidth / candles.length;
  const candleWidth = Math.max(3, step * 0.6);

  candles.forEach((candle, index) => {
    const x = padding + index * step + step / 2;
    const rising = candle.close >= candle.open;
    const color = rising ? "#00d68f" : "#ff1744";

    ctx.strokeStyle = color;
    ctx.fillStyle = color;
    ctx.lineWidth = 1.3;

    ctx.beginPath();
    ctx.moveTo(x, y(candle.high));
    ctx.lineTo(x, y(candle.low));
    ctx.stroke();

    const top = y(Math.max(candle.open, candle.close));
    const bottom = y(Math.min(candle.open, candle.close));
    const bodyHeight = Math.max(2, bottom - top);

    ctx.fillRect(
      x - candleWidth / 2,
      top,
      candleWidth,
      bodyHeight
    );
  });

  ctx.fillStyle = "#8b95a7";
  ctx.font = "11px Arial";
  ctx.fillText("$" + max.toFixed(2), 5, padding + 5);
  ctx.fillText("$" + min.toFixed(2), 5, height - padding);
}

function renderAssets() {
  const list = $("pairList");

  const assets = currentMarket === "crypto"
    ? [
        ["BTCUSDT", "BTC / USDT"],
        ["ETHUSDT", "ETH / USDT"],
        ["BNBUSDT", "BNB / USDT"],
        ["SOLUSDT", "SOL / USDT"]
      ]
    : currentMarket === "forex"
    ? [
        ["EURUSDT", "EUR / USDT"],
        ["GBPUSDT", "GBP / USDT"],
        ["JPYUSDT", "JPY / USDT"]
      ]
    : [
        ["AAPL", "Apple"],
        ["TSLA", "Tesla"],
        ["NVDA", "NVIDIA"]
      ];

  list.innerHTML = "";

  assets.forEach(([symbol, name], index) => {
    const button = document.createElement("button");

    button.className = "asset" + (index === 0 ? " active" : "");
    button.dataset.symbol = symbol;
    button.textContent = name;

    button.addEventListener("click", () => {
      currentSymbol = symbol;

      document.querySelectorAll(".asset").forEach(item =>
        item.classList.remove("active")
      );

      button.classList.add("active");
      $("assetName").textContent = name;

      loadMarket();
    });

    list.appendChild(button);
  });

  currentSymbol = assets[0][0];
  $("assetName").textContent = assets[0][1];

  loadMarket();
}

document.querySelectorAll(".market-tab").forEach(button => {
  button.addEventListener("click", () => {
    document.querySelectorAll(".market-tab").forEach(item =>
      item.classList.remove("active")
    );

    button.classList.add("active");
    currentMarket = button.dataset.market;

    renderAssets();
  });
});

document.querySelectorAll(".timeframes button").forEach(button => {
  button.addEventListener("click", () => {
    document.querySelectorAll(".timeframes button").forEach(item =>
      item.classList.remove("selected")
    );

    button.classList.add("selected");
    currentInterval = button.dataset.interval;

    loadMarket();
  });
});

function updateBalance() {
  $("balance").textContent =
    "$" + balance.toLocaleString("en-US", {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2
    });
}

function openTrade(direction) {
  const amount = Number($("tradeAmount").value);
  const stopLoss = Number($("stopLoss").value);
  const takeProfit = Number($("takeProfit").value);

  if (!currentPrice || currentMarket !== "crypto") {
    alert("Нет доступной цены для открытия сделки.");
    return;
  }

  if (
    !Number.isFinite(amount) ||
    !Number.isFinite(stopLoss) ||
    !Number.isFinite(takeProfit) ||
    amount <= 0 ||
    stopLoss <= 0 ||
    takeProfit <= 0
  ) {
    alert("Проверь параметры сделки.");
    return;
  }

  if (amount > balance) {
    alert("Недостаточно демо-средств.");
    return;
  }

  const position = {
    id: Date.now(),
    symbol: currentSymbol,
    direction,
    amount,
    entry: currentPrice,
    stop: direction === "buy"
      ? currentPrice * (1 - stopLoss / 100)
      : currentPrice * (1 + stopLoss / 100),
    target: direction === "buy"
      ? currentPrice * (1 + takeProfit / 100)
      : currentPrice * (1 - takeProfit / 100)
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
  const price = currentPrice || position.entry;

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
  positions.forEach(position => {
    if (position.symbol !== currentSymbol) return;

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
    const item = document.createElement("div");
    item.className = "position";

    const direction = position.direction === "buy"
      ? "ПОКУПКА"
      : "ПРОДАЖА";

    item.innerHTML = `
      <strong>${position.symbol} · ${direction}</strong>
      <p>Вход: $${position.entry.toFixed(2)}</p>
      <p>Стоп-лосс: $${position.stop.toFixed(2)}</p>
      <p>Тейк-профит: $${position.target.toFixed(2)}</p>
      <p>Объём: $${position.amount.toFixed(2)}</p>
      <button type="button">Закрыть сделку</button>
    `;

    item.querySelector("button").addEventListener("click", () => {
      closeTrade(position.id);
    });

    container.appendChild(item);
  });
}

$("buyButton").addEventListener("click", () => openTrade("buy"));
$("sellButton").addEventListener("click", () => openTrade("sell"));

updateBalance();
renderPositions();
loadMarket();

setInterval(() => {
  if (currentMarket === "crypto") loadMarket();
}, 15000);

window.addEventListener("resize", () => {
  if (candles.length && currentMarket === "crypto") drawChart();
});
      
