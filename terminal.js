(() => {
const API = "https://api.binance.com/api/v3/klines";

let chart;
let candleSeries;
let volumeSeries;
let candles = [];
let timeframe = "1h";

const $ = id => document.getElementById(id);

function formatPrice(value) {
  return "$" + Number(value).toLocaleString("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2
  });
}

function average(values) {
  return values.reduce((a, b) => a + b, 0) / values.length;
}

function ema(values, period) {
  const k = 2 / (period + 1);
  let result = values[0];

  for (let i = 1; i < values.length; i++) {
    result = values[i] * k + result * (1 - k);
  }

  return result;
}

function rsi(values, period = 14) {
  let gains = 0;
  let losses = 0;

  for (let i = values.length - period; i < values.length; i++) {
    const change = values[i] - values[i - 1];
    if (change > 0) gains += change;
    else losses -= change;
  }

  if (losses === 0) return 100;

  const rs = (gains / period) / (losses / period);
  return 100 - 100 / (1 + rs);
}

function initChart() {
  const container = $("terminalChart");
  if (!container || !window.LightweightCharts) return;

  chart = LightweightCharts.createChart(container, {
    width: container.clientWidth,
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

  new ResizeObserver(() => {
    chart.applyOptions({
      width: container.clientWidth
    });
  }).observe(container);
}

async function loadMarket() {
  const asset = $("asset")?.value || "BTC/USDT";
  const symbol = asset.replace("/", "");

  try {
    const response = await fetch(
      `${API}?symbol=${symbol}&interval=${timeframe}&limit=150`
    );

    if (!response.ok) throw new Error("Ошибка загрузки Binance");

    const raw = await response.json();

    candles = raw.map(item => ({
      time: Math.floor(item[0] / 1000),
      open: Number(item[1]),
      high: Number(item[2]),
      low: Number(item[3]),
      close: Number(item[4]),
      volume: Number(item[5])
    }));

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

    $("price").textContent = formatPrice(last.close);
    $("rsi").textContent = rsi(closes).toFixed(1);
    $("ema20").textContent = formatPrice(ema(closes.slice(-60), 20));
    $("ema50").textContent = formatPrice(ema(closes.slice(-100), 50));

    const ranges = candles.slice(-14).map((c, i, arr) => {
      const previous = arr[i - 1]?.close ?? c.close;
      return Math.max(
        c.high - c.low,
        Math.abs(c.high - previous),
        Math.abs(c.low - previous)
      );
    });

    $("atr").textContent = formatPrice(average(ranges));

  } catch (error) {
    console.error(error);
    $("price").textContent = "Нет данных";
  }
}

document.querySelectorAll("[data-tf]").forEach(button => {
  button.addEventListener("click", () => {
    timeframe = button.dataset.tf;

    document.querySelectorAll("[data-tf]").forEach(item => {
      item.classList.toggle("active", item === button);
    });

    loadMarket();
  });
});

$("asset")?.addEventListener("change", loadMarket);

initChart();
loadMarket();

setInterval(loadMarket, 30000);
initTerminal()
})();
