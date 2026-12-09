
(() => {
  "use strict";

  // CLUB 91 AI CORE
  // Источник данных: OKX Public API
  // Рынок: BTC-USDT
  // Таймфрейм: 15 минут

  const API = "https://www.okx.com/api/v5/market/candles";
  const SYMBOL = "BTC-USDT";
  const TIMEFRAME = "15m";
  const REFRESH_TIME = 30000;

  const $ = id => document.getElementById(id);

  let loading = false;

  const elements = {
    verdict: $("verdict"),
    score: $("score"),
    explain: $("explain"),
    factors: $("factors")
  };

  function formatPrice(value) {
    return "$" + Number(value).toLocaleString("en-US", {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2
    });
  }

  function average(values) {
    if (!values.length) return 0;
    return values.reduce((a, b) => a + b, 0) / values.length;
  }

  function ema(values, period) {
    if (values.length < period) return 0;

    const multiplier = 2 / (period + 1);
    let result = values[0];

    for (let i = 1; i < values.length; i++) {
      result =
        values[i] * multiplier +
        result * (1 - multiplier);
    }

    return result;
  }

  function calculateRSI(values, period = 14) {
    if (values.length <= period) return 50;

    let gains = 0;
    let losses = 0;

    for (
      let i = values.length - period;
      i < values.length;
      i++
    ) {
      const change = values[i] - values[i - 1];

      if (change > 0) gains += change;
      else losses -= change;
    }

    if (losses === 0) return 100;
    if (gains === 0) return 0;

    const rs = gains / losses;

    return 100 - 100 / (1 + rs);
  }

  function calculateATR(data, period = 14) {
    if (data.length <= period) return 0;

    const ranges = [];

    for (
      let i = data.length - period;
      i < data.length;
      i++
    ) {
      const candle = data[i];
      const previous = data[i - 1];

      ranges.push(Math.max(
        candle.high - candle.low,
        Math.abs(candle.high - previous.close),
        Math.abs(candle.low - previous.close)
      ));
    }

    return average(ranges);
  }

  function showError(message) {
    elements.verdict.textContent = "НЕТ ДАННЫХ";
    elements.score.textContent = "--%";
    elements.explain.textContent = message;

    elements.factors.textContent =
      "Ожидание подключения к рыночным данным OKX...";
  }

  function renderFactors(items) {
    elements.factors.innerHTML = `
      <div style="
        display:grid;
        gap:10px;
        width:100%;
      ">
        ${items.map(item => `
          <div style="
            display:flex;
            justify-content:space-between;
            align-items:center;
            gap:12px;
            padding:9px 0;
            border-bottom:1px solid rgba(255,255,255,0.08);
          ">
            <span>${item.name}</span>
            <strong style="text-align:right">
              ${item.value}
            </strong>
          </div>
        `).join("")}
      </div>
    `;
  }

  function analyze(data) {
    const closes = data.map(c => c.close);
    const volumes = data.map(c => c.volume);

    const price = closes[closes.length - 1];

    const ema20 = ema(closes, 20);
    const ema50 = ema(closes, 50);
    const rsi = calculateRSI(closes);
    const atr = calculateATR(data);

    const recentVolume = average(volumes.slice(-5));
    const previousVolume = average(volumes.slice(-25, -5));

    const lastCandle = data[data.length - 1];

    let longScore = 0;
    let shortScore = 0;

    const longReasons = [];
    const shortReasons = [];

    // 1. Положение цены относительно EMA 20

    if (price > ema20) {
      longScore += 2;
      longReasons.push("Цена находится выше EMA 20.");
    } else {
      shortScore += 2;
      shortReasons.push("Цена находится ниже EMA 20.");
    }

    // 2. Направление тренда

    if (ema20 > ema50) {
      longScore += 2;
      longReasons.push("EMA 20 выше EMA 50: тренд восходящий.");
    } else {
      shortScore += 2;
      shortReasons.push("EMA 20 ниже EMA 50: тренд нисходящий.");
    }

    // 3. Импульс RSI

    if (rsi >= 52 && rsi < 70) {
      longScore += 2;
      longReasons.push("RSI подтверждает положительный импульс.");
    } else if (rsi <= 48 && rsi > 30) {
      shortScore += 2;
      shortReasons.push("RSI подтверждает отрицательный импульс.");
    } else if (rsi >= 70) {
      shortReasons.push("RSI показывает перекупленность.");
    } else if (rsi <= 30) {
      longReasons.push("RSI показывает перепроданность.");
    } else {
      longReasons.push("RSI находится в нейтральной зоне.");
      shortReasons.push("RSI не подтверждает сильное движение.");
    }

    // 4. Объём торгов

    if (
      previousVolume > 0 &&
      recentVolume > previousVolume * 1.15
    ) {
      if (lastCandle.close > lastCandle.open) {
        longScore += 1;
        longReasons.push("Объём усиливает покупательское движение.");
      } else {
        shortScore += 1;
        shortReasons.push("Объём усиливает продавцов.");
      }
    }

    // 5. Определение направления

    let direction = "WAIT";
    let reasons = [];

    if (longScore >= 5 && longScore > shortScore) {
      direction = "LONG";
      reasons = longReasons;
    } else if (
      shortScore >= 5 &&
      shortScore > longScore
    ) {
      direction = "SHORT";
      reasons = shortReasons;
    } else {
      reasons = [
        "Индикаторы не дают согласованного направления.",
        "Сильного подтверждения для входа нет.",
        "Система ожидает более ясного движения."
      ];
    }

    // Это оценка совпадения условий, не вероятность прибыли.

    const maxScore = Math.max(longScore, shortScore);

    const confidence = direction === "WAIT"
      ? Math.min(59, 50 + Math.abs(longScore - shortScore) * 3)
      : Math.min(88, 50 + maxScore * 6);

    // 6. Расчёт уровней риска

    const stopDistance = Math.max(
      atr * 1.5,
      price * 0.003
    );

    const entry = price;

    let stop = null;
    let target = null;

    if (direction === "LONG") {
      stop = entry - stopDistance;
      target = entry + stopDistance * 2;
    }

    if (direction === "SHORT") {
      stop = entry + stopDistance;
      target = entry - stopDistance * 2;
    }

    // 7. Обновление существующих элементов страницы

    elements.verdict.textContent =
      direction === "LONG" ? "LONG ↑" :
      direction === "SHORT" ? "SHORT ↓" :
      "WAIT";

    elements.score.textContent = confidence + "%";

    const explanation = direction === "WAIT"
      ? "Сейчас недостаточно подтверждений для сделки. Лучше дождаться нового сигнала."
      : direction === "LONG"
        ? "Алгоритм обнаружил условия для возможного роста BTC. Основные факторы подтверждают движение вверх."
        : "Алгоритм обнаружил условия для возможного снижения BTC. Основные факторы подтверждают движение вниз.";

    elements.explain.textContent =
      explanation + " " + reasons.join(" ");

    const factors = [
      {
        name: "Рыночная цена",
        value: formatPrice(price)
      },
      {
        name: "EMA 20",
        value: formatPrice(ema20)
      },
      {
        name: "EMA 50",
        value: formatPrice(ema50)
      },
      {
        name: "RSI 14",
        value: rsi.toFixed(2)
      },
      {
        name: "ATR 14",
        value: formatPrice(atr)
      },
      {
        name: "LONG score",
        value: longScore
      },
      {
        name: "SHORT score",
        value: shortScore
      },
      {
        name: "Направление",
        value: direction
      },
      {
        name: "Точка входа",
        value: direction === "WAIT" ? "Нет сигнала" : formatPrice(entry)
      },
      {
        name: "Stop Loss",
        value: stop === null ? "Нет сигнала" : formatPrice(stop)
      },
      {
        name: "Take Profit",
        value: target === null ? "Нет сигнала" : formatPrice(target)
      },
      {
        name: "Риск / прибыль",
        value: direction === "WAIT" ? "—" : "1 : 2"
      },
      {
        name: "Обновлено",
        value: new Date().toLocaleTimeString("ru-RU")
      }
    ];

    renderFactors(factors);

    console.log("CLUB 91 AI CORE:", {
      direction,
      confidence,
      longScore,
      shortScore,
      price,
      ema20,
      ema50,
      rsi,
      atr
    });
  }

  async function loadAnalysis() {
    if (loading) return;

    loading = true;

    try {
      const url =
        `${API}?instId=${SYMBOL}` +
        `&bar=${TIMEFRAME}&limit=120`;

      const response = await fetch(url);

      if (!response.ok) {
        throw new Error("Ошибка OKX HTTP " + response.status);
      }

      const result = await response.json();

      if (result.code !== "0" || !Array.isArray(result.data)) {
        throw new Error(result.msg || "OKX не вернул данные");
      }

      // OKX возвращает свечи от новых к старым.

      const data = result.data
        .map(item => ({
          time: Number(item[0]),
          open: Number(item[1]),
          high: Number(item[2]),
          low: Number(item[3]),
          close: Number(item[4]),
          volume: Number(item[5]),
          confirmed: item[8] === "1"
        }))
        .reverse();

      // Не анализируем незакрытую свечу.

      if (data.length && !data[data.length - 1].confirmed) {
        data.pop();
      }

      if (data.length < 60) {
        throw new Error("Недостаточно закрытых свечей для анализа");
      }

      const label = document.querySelector(".ai-hero label");

      if (label) {
        label.textContent =
          `MARKET SCENARIO / ${SYMBOL} · OKX · ${TIMEFRAME}`;
      }

      analyze(data);

    } catch (error) {
      console.error("CLUB 91 AI ERROR:", error);
      showError("Ошибка получения или обработки данных: " + error.message);
    } finally {
      loading = false;
    }
  }

  // Автоматический запуск

  if (
    elements.verdict &&
    elements.score &&
    elements.explain &&
    elements.factors
  ) {
    showError("Подключение к OKX. Запуск AI Core...");

    loadAnalysis();

    setInterval(loadAnalysis, REFRESH_TIME);
  }

})();
                   
