
(() => {
  "use strict";

  const API = "https://www.okx.com/api/v5/market/candles";

  let chart = null;
  let candleSeries = null;
  let volumeSeries = null;
  let candles = [];
  let timeframe = "1H";
  let loading = false;

  const $ = id => document.getElementById(id);

  const intervals = {
    "1m": "1m",
    "5m": "5m",
    "15m": "15m",
    "1h": "1H",
    "4h": "4H",
    "1d": "1D"
  };

  function setStatus(message) {
    const element = $("marketStatus");
    if (element) element.textContent = message;
  }

  function formatPrice(value) {
    return "$" + Number(value).toLocaleString("en-US", {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2
    });
  }

  function average(values) {
    return values.length
      ? values.reduce((a, b) => a + b, 0) / values.length
      : 0;
  }

  function ema(values, period) {
    if (values.length < period) return 0;

    const k = 2 / (period + 1);
    let result = values[0];

    for (let i = 1; i < values.length; i++) {
      result = values[i] * k + result * (1 - k);
    }

    return result;
  }

  function rsi(values, period = 14) {
    if (values.length <= period) return 0;

    let gains = 0;
    let losses = 0;

    for (let i = values.length - period; i < values.length; i++) {
      const change = values[i] - values[i - 1];

      if (change > 0) gains += change;
      else losses -= change;
    }

    if (losses === 0) return 100;

    const rs = gains / losses;
    return 100 - 100 / (1 + rs);
  }

  function initChart() {
    const container = $("terminalChart");

    if (!container) {
      setStatus("ОШИБКА: не найден terminalChart");
      return false;
    }

    if (!window.LightweightCharts) {
      setStatus("ОШИБКА: библиотека графика не загрузилась");
      return false;
    }

    try {
      chart = LightweightCharts.createChart(container, {
        width: Math.max(container.clientWidth, 300),
        height: 360,

        layout: {
          background: { color: "#0D1118" },
          textColor: "#9AA4B2"
        },

        grid: {
          vertLines: { color: "#202938" },
          horzLines: { color: "#202938" }
        },

        rightPriceScale: {
          borderColor: "#303947"
        },

        timeScale: {
          borderColor: "#303947",
          timeVisible: true,
          secondsVisible: false
        },

        crosshair: {
          mode: LightweightCharts.CrosshairMode.Normal
        }
      });

      candleSeries = chart.addCandlestickSeries({
        upColor: "#22D69A",
        downColor: "#FF526D",
        borderUpColor: "#22D69A",
        borderDownColor: "#FF526D",
        wickUpColor: "#22D69A",
        wickDownColor: "#FF526D"
      });

      volumeSeries = chart.addHistogramSeries({
        priceFormat: { type: "volume" },
        priceScaleId: "",
        color: "#22D69A"
      });

      chart.priceScale("").applyOptions({
        scaleMargins: {
          top: 0.82,
          bottom: 0
        }
      });

      if (window.ResizeObserver) {
        new ResizeObserver(() => {
          if (chart && container.clientWidth > 0) {
            chart.applyOptions({
              width: container.clientWidth
            });
          }
        }).observe(container);
      }

      setStatus("OKX подключён. Загружаю котировки...");
      return true;

    } catch (error) {
      console.error(error);
      setStatus("ОШИБКА ГРАФИКА: " + error.message);
      return false;
    }
  }

  async function loadMarket() {
    if (loading) return;

    if (!chart || !candleSeries || !volumeSeries) {
      setStatus("График не инициализирован");
      return;
    }

    const selectedAsset = $("asset")?.value || "BTCUSDT";
    const symbol = selectedAsset
      .replace("/", "")
      .replace("-", "")
      .toUpperCase();

    const instId = symbol.replace(/(USDT)$/, "-$1");

    loading = true;
    setStatus("Загружаю " + instId + " с OKX...");

    try {
      const url =
        `${API}?instId=${encodeURIComponent(instId)}` +
        `&bar=${encodeURIComponent(timeframe)}&limit=150`;

      const response = await fetch(url);

      if (!response.ok) {
        throw new Error("OKX HTTP " + response.status);
      }

      const result = await response.json();

      if (result.code !== "0") {
        throw new Error(result.msg || "Ошибка OKX");
      }

      if (!Array.isArray(result.data) || !result.data.length) {
        throw new Error("OKX не вернул свечи");
      }

      // OKX возвращает свечи от новых к старым.
      candles = result.data
        .map(item => ({
          time: Math.floor(Number(item[0]) / 1000),
          open: Number(item[1]),
          high: Number(item[2]),
          low: Number(item[3]),
          close: Number(item[4]),
          volume: Number(item[5])
        }))
        .reverse();

      candleSeries.setData(candles);

      volumeSeries.setData(candles.map(c => ({
        time: c.time,
        value: c.volume,
        color: c.close >= c.open
          ? "rgba(34,214,154,0.45)"
          : "rgba(255,82,109,0.45)"
      })));

      chart.timeScale().fitContent();

      const last = candles[candles.length - 1];
      const closes = candles.map(c => c.close);

      if ($("price")) {
        $("price").textContent = formatPrice(last.close);
      }

      if ($("rsi")) {
        $("rsi").textContent = rsi(closes).toFixed(1);
      }

      if ($("ema20")) {
        $("ema20").textContent = formatPrice(ema(closes, 20));
      }

      if ($("ema50")) {
        $("ema50").textContent = formatPrice(ema(closes, 50));
      }

      const ranges = candles.slice(-14).map((c, i, arr) => {
        const previous = arr[i - 1]?.close ?? c.close;

        return Math.max(
          c.high - c.low,
          Math.abs(c.high - previous),
          Math.abs(c.low - previous)
        );
      });

      if ($("atr")) {
        $("atr").textContent = formatPrice(average(ranges));
      }

      setStatus(
        "OKX ONLINE · " + instId +
        " · " + timeframe +
        " · " + candles.length + " свечей"
      );

    } catch (error) {
      console.error("Ошибка OKX:", error);
      setStatus("ОШИБКА OKX: " + error.message);

      if ($("price")) {
        $("price").textContent = "Нет данных";
      }

    } finally {
      loading = false;
    }
  }

  document.querySelectorAll("[data-tf]").forEach(button => {
    button.addEventListener("click", () => {
      const selected = button.dataset.tf;
      timeframe = intervals[selected] || selected;

      document.querySelectorAll("[data-tf]").forEach(item => {
        item.classList.toggle("active", item === button);
      });

      loadMarket();
    });
  });

  $("asset")?.addEventListener("change", loadMarket);

  if (initChart()) {
    loadMarket();
    setInterval(loadMarket, 30000);
  }

})();
        
