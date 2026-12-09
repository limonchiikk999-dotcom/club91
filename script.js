
(() => {
"use strict";

const API = "https://api.binance.com/api/v3/klines";

let candles = [];
let currentSignal = null;
let balance = 10000;
let positions = [];
let history = [];
let currentPrice = 0;

const $ = id => document.getElementById(id);

const money = value => "$" + Number(value).toLocaleString("en-US", {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2
});

function average(values) {
  if (!values.length) return 0;
  return values.reduce((a, b) => a + b, 0) / values.length;
}

function ema(values, period) {
  if (!values.length) return 0;

  const multiplier = 2 / (period + 1);
  let result = values[0];

  for (let i = 1; i < values.length; i++) {
    result = values[i] * multiplier + result * (1 - multiplier);
  }

  return result;
}

function calculateRSI(values, period = 14) {
  if (values.length <= period) return 0;

  let gains = 0;
  let losses = 0;

  for (let i = values.length - period; i < values.length; i++) {
    const change = values[i] - values[i - 1];

    if (change > 0) gains += change;
    else losses += Math.abs(change);
  }

  const avgGain = gains / period;
  const avgLoss = losses / period;

  if (avgLoss === 0) return 100;

  const rs = avgGain / avgLoss;
  return 100 - 100 / (1 + rs);
}

function calculateATR(data, period = 14) {
  if (data.length <= period) return 0;

  const ranges = [];

  for (let i = data.length - period; i < data.length; i++) {
    const high = data[i].high;
    const low = data[i].low;
    const previousClose = data[i - 1].close;

    ranges.push(Math.max(
      high - low,
      Math.abs(high - previousClose),
      Math.abs(low - previousClose)
    ));
  }

  return average(ranges);
}

function formatPrice(value) {
  return "$" + Number(value).toLocaleString("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2
  });
}

async function loadMarket() {
  const symbol = $("symbol").value;
  const interval = $("interval").value;

  $("signal").textContent = "АНАЛИЗ...";
  $("signal").className = "signal-main";
  $("openTrade").disabled = true;

  try {
    const response = await fetch(
      `${API}?symbol=${encodeURIComponent(symbol)}&interval=${encodeURIComponent(interval)}&limit=120`
    );

    if (!response.ok) {
      throw new Error("Биржа не вернула данные: HTTP " + response.status);
    }

    const raw = await response.json();

    if (!Array.isArray(raw) || raw.length < 60) {
      throw new Error("Недостаточно рыночных данных");
    }

    candles = raw.map(item => ({
      time: item[0],
      open: Number(item[1]),
      high: Number(item[2]),
      low: Number(item[3]),
      close: Number(item[4]),
      volume: Number(item[5])
    }));

    currentPrice = candles[candles.length - 1].close;

    $("currentPrice").textContent = formatPrice(currentPrice);
    $("lastUpdate").textContent =
      "Обновлено: " + new Date().toLocaleTimeString("ru-RU");

    analyzeMarket();
    drawChart();
    updatePositions();

  } catch (error) {
    console.error("Ошибка анализа:", error);

    $("signal").textContent = "НЕТ ДАННЫХ";
    $("signalSummary").textContent =
      "Не удалось получить котировки. Проверь подключение к интернету.";
    $("reasons").innerHTML =
      "<li>Источник данных Binance временно недоступен.</li>";
    $("analysisTime").textContent = error.message;
  }
}

function analyzeMarket() {
  const closes = candles.map(c => c.close);
  const volumes = candles.map(c => c.volume);

  const price = currentPrice;
  const ema20 = ema(closes.slice(-60), 20);
  const ema50 = ema(closes.slice(-100), 50);
  const rsi = calculateRSI(closes);
  const atr = calculateATR(candles);

  const recentVolume = average(volumes.slice(-5));
  const previousVolume = average(volumes.slice(-20, -5));

  let longScore = 0;
  let shortScore = 0;

  const longReasons = [];
  const shortReasons = [];

  if (price > ema20) {
    longScore += 2;
    longReasons.push("Цена выше EMA 20: краткосрочный тренд положительный.");
  } else {
    shortScore += 2;
    shortReasons.push("Цена ниже EMA 20: краткосрочный тренд отрицательный.");
  }

  if (ema20 > ema50) {
    longScore += 2;
    longReasons.push("EMA 20 выше EMA 50: среднесрочный тренд направлен вверх.");
  } else {
    shortScore += 2;
    shortReasons.push("EMA 20 ниже EMA 50: среднесрочный тренд направлен вниз.");
  }

  if (rsi >= 52 && rsi < 70) {
    longScore += 2;
    longReasons.push("RSI показывает положительный импульс.");
  } else if (rsi <= 48 && rsi > 30) {
    shortScore += 2;
    shortReasons.push("RSI показывает отрицательный импульс.");
  } else if (rsi >= 70) {
    shortReasons.push("RSI в зоне перекупленности: возможен откат.");
  } else if (rsi <= 30) {
    longReasons.push("RSI в зоне перепроданности: возможен отскок.");
  } else {
    longReasons.push("RSI находится в нейтральной зоне.");
    shortReasons.push("RSI пока не подтверждает сильное движение.");
  }

  const lastCandle = candles[candles.length - 1];

  if (recentVolume > previousVolume * 1.15) {
    if (lastCandle.close > lastCandle.open) {
      longScore += 1;
      longReasons.push("Объём увеличился на растущей свече.");
    } else {
      shortScore += 1;
      shortReasons.push("Объём увеличился на падающей свече.");
    }
  } else {
    longReasons.push("Объём не показывает заметного усиления.");
    shortReasons.push("Объём не подтверждает сильное движение.");
  }

  let direction = "WAIT";
  let confidence = 50;
  let reasons = [];

  if (longScore >= 5 && longScore > shortScore) {
    direction = "LONG";
    confidence = Math.min(90, 50 + longScore * 6);
    reasons = longReasons;
  } else if (shortScore >= 5 && shortScore > longScore) {
    direction = "SHORT";
    confidence = Math.min(90, 50 + shortScore * 6);
    reasons = shortReasons;
  } else {
    reasons = [
      "Индикаторы пока не дают согласованного направления.",
      "Недостаточно подтверждений для входа.",
      "Система ожидает более чёткого движения рынка."
    ];
  }

  const stopDistance = Math.max(atr * 1.5, price * 0.003);
  const targetDistance = stopDistance * 2;

  const entry = price;

  const stop = direction === "LONG"
    ? entry - stopDistance
    : entry + stopDistance;

  const target = direction === "LONG"
    ? entry + targetDistance
    : entry - targetDistance;

  currentSignal = {
    direction,
    confidence,
    entry,
    stop,
    target,
    atr,
    symbol: $("symbol").value
  };

  $("signal").textContent =
    direction === "LONG" ? "LONG ↑" :
    direction === "SHORT" ? "SHORT ↓" : "WAIT";

  $("signal").className = "signal-main " + direction.toLowerCase();

  $("signalSummary").textContent =
    direction === "WAIT"
      ? "Сейчас лучше дождаться более ясного сигнала."
      : direction === "LONG"
        ? "Алгоритм обнаружил условия для возможного роста."
        : "Алгоритм обнаружил условия для возможного снижения.";

  $("confidence").textContent = confidence + "%";
  $("confidenceBar").style.width = confidence + "%";

  $("entry").textContent = formatPrice(entry);
  $("stopLoss").textContent = formatPrice(stop);
  $("takeProfit").textContent = formatPrice(target);
  $("riskReward").textContent = "1 : 2";

  $("reasons").innerHTML = reasons
    .map(reason => `<li>${reason}</li>`)
    .join("");

  $("rsi").textContent = rsi.toFixed(1);

  $("rsiState").textContent =
    rsi >= 70 ? "Перекупленность" :
    rsi <= 30 ? "Перепроданность" : "Нейтрально";

  $("ema20").textContent = formatPrice(ema20);
  $("ema50").textContent = formatPrice(ema50);
  $("atr").textContent = formatPrice(atr);

  $("analysisTime").textContent =
    "Расчёт выполнен: " + new Date().toLocaleTimeString("ru-RU") +
    ". Алгоритмический сигнал не гарантирует прибыль.";

  $("openTrade").disabled =
    direction === "WAIT" || confidence < 55;
}

function drawChart() {
  const canvas = $("chart");
  if (!canvas || !candles.length) return;

  const rect = canvas.getBoundingClientRect();

  if (!rect.width || !rect.height) return;

  const ratio = window.devicePixelRatio || 1;

  canvas.width = rect.width * ratio;
  canvas.height = rect.height * ratio;

  const ctx = canvas.getContext("2d");
  ctx.scale(ratio, ratio);

  const width = rect.width;
  const height = rect.height;

  ctx.clearRect(0, 0, width, height);

  const data = candles.slice(-55);

  const high = Math.max(...data.map(c => c.high));
  const low = Math.min(...data.map(c => c.low));

  const padding = (high - low) * 0.12 || currentPrice * 0.01;
  const max = high + padding;
  const min = low - padding;

  const y = price =>
    height - ((price - min) / (max - min)) * height;

  ctx.strokeStyle = "#252d3b";
  ctx.lineWidth = 1;

  for (let i = 0; i < 5; i++) {
    const yy = (height / 4) * i;

    ctx.beginPath();
    ctx.moveTo(0, yy);
    ctx.lineTo(width, yy);
    ctx.stroke();
  }

  const gap = width / data.length;
  const candleWidth = Math.max(3, gap * 0.58);

  data.forEach((candle, i) => {
    const x = i * gap + gap / 2;
    const rising = candle.close >= candle.open;
    const color = rising ? "#22d69a" : "#ff526d";

    ctx.strokeStyle = color;
    ctx.fillStyle = color;
    ctx.lineWidth = 1.2;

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

  const lastY = y(currentPrice);

  ctx.setLineDash([5, 4]);
  ctx.strokeStyle = "#f6c85f";

  ctx.beginPath();
  ctx.moveTo(0, lastY);
  ctx.lineTo(width, lastY);
  ctx.stroke();

  ctx.setLineDash([]);
}

function updateBalance() {
  $("balance").textContent = money(balance);
}

function openTrade() {
  if (!currentSignal || currentSignal.direction === "WAIT") return;

  const amount = 500;

  if (balance < amount) {
    alert("Недостаточно средств на демо-счёте.");
    return;
  }

  const trade = {
    id: Date.now(),
    symbol: currentSignal.symbol,
    direction: currentSignal.direction,
    entry: currentPrice,
    stop: currentSignal.stop,
    target: currentSignal.target,
    amount,
    openedAt: new Date().toLocaleString("ru-RU")
  };

  balance -= amount;
  positions.push(trade);

  updateBalance();
  renderPositions();

  alert(
    "Демо-сделка открыта: " + trade.direction +
    "\nАктив: " + trade.symbol +
    "\nВход: " + formatPrice(trade.entry)
  );
}

function closeTrade(id, reason = "Закрыта вручную") {
  const index = positions.findIndex(p => p.id === id);
  if (index === -1) return;

  const trade = positions[index];
  const exitPrice = currentPrice;

  const change = trade.direction === "LONG"
    ? exitPrice - trade.entry
    : trade.entry - exitPrice;

  const profit = change / trade.entry * trade.amount;

  balance += trade.amount + profit;

  history.unshift({
    symbol: trade.symbol,
    direction: trade.direction,
    profit,
    reason,
    date: new Date().toLocaleString("ru-RU")
  });

  positions.splice(index, 1);

  updateBalance();
  renderPositions();
  renderHistory();
}

function updatePositions() {
  if (!currentPrice) return;

  const toClose = [];

  positions.forEach(trade => {
    if (trade.direction === "LONG") {
      if (currentPrice <= trade.stop) {
        toClose.push([trade.id, "Stop Loss"]);
      } else if (currentPrice >= trade.target) {
        toClose.push([trade.id, "Take Profit"]);
      }
    } else {
      if (currentPrice >= trade.stop) {
        toClose.push([trade.id, "Stop Loss"]);
      } else if (currentPrice <= trade.target) {
        toClose.push([trade.id, "Take Profit"]);
      }
    }
  });

  toClose.forEach(item => closeTrade(item[0], item[1]));

  renderPositions();
}

function renderPositions() {
  $("positionCount").textContent = positions.length + " открыто";

  if (!positions.length) {
    $("positions").innerHTML =
      '<div class="empty-state">Пока нет открытых сделок</div>';
    return;
  }

  $("positions").innerHTML = positions.map(trade => {
    const change = trade.direction === "LONG"
      ? currentPrice - trade.entry
      : trade.entry - currentPrice;

    const pnl = change / trade.entry * trade.amount;
    const cls = pnl >= 0 ? "profit" : "loss";

    return `
      <div class="position-row">
        <div>
          <small>АКТИВ</small>
          <strong>${trade.symbol}</strong>
          <div>${trade.direction}</div>
        </div>
        <div>
          <small>ВХОД</small>
          <strong>${formatPrice(trade.entry)}</strong>
        </div>
        <div>
          <small>ТЕКУЩИЙ P/L</small>
          <strong class="${cls}">${pnl >= 0 ? "+" : ""}${money(pnl)}</strong>
        </div>
        <button class="close-btn" data-close="${trade.id}">ЗАКРЫТЬ</button>
      </div>
    `;
  }).join("");

  document.querySelectorAll("[data-close]").forEach(button => {
    button.addEventListener("click", () => {
      closeTrade(Number(button.dataset.close));
    });
  });
}

function renderHistory() {
  if (!history.length) {
    $("history").innerHTML =
      '<div class="empty-state">История пока пуста</div>';
    return;
  }

  $("history").innerHTML = history.slice(0, 20).map(item => `
    <div class="history-row">
      <span>${item.symbol} · ${item.direction} · ${item.reason}</span>
      <strong class="${item.profit >= 0 ? "profit" : "loss"}">
        ${item.profit >= 0 ? "+" : ""}${money(item.profit)}
      </strong>
    </div>
  `).join("");
}

// Запускаем этот модуль только на странице,
// где присутствуют все основные элементы демотерминала.
const isDemoTerminal =
  $("openTrade") &&
  $("refreshAnalysis") &&
  $("symbol") &&
  $("interval") &&
  $("chart");

if (isDemoTerminal) {
  $("openTrade").addEventListener("click", openTrade);
  $("refreshAnalysis").addEventListener("click", loadMarket);
  $("symbol").addEventListener("change", loadMarket);
  $("interval").addEventListener("change", loadMarket);

  window.addEventListener("resize", drawChart);

  updateBalance();
  renderPositions();
  renderHistory();
  loadMarket();

  setInterval(loadMarket, 30000);
}

})();
    
