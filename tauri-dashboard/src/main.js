import * as echarts from "echarts";
import Papa from "papaparse";

const COLORS = ["#3B82F6", "#10B981", "#F59E0B", "#8B5CF6"];

async function loadCSV(path) {
  const text = await fetch(path).then(r => r.text());
  return Papa.parse(text, { header: true, dynamicTyping: true, skipEmptyLines: true }).data;
}

const quarter = dateStr => `Q${Math.ceil(parseInt(dateStr.slice(5, 7)) / 3)}`;
const euros   = n => "€" + n.toLocaleString("de-DE", { minimumFractionDigits: 0, maximumFractionDigits: 0 });

async function main() {
  const [sales, depts] = await Promise.all([
    loadCSV("/data/sales.csv"),
    loadCSV("/data/departments.csv"),
  ]);

  const deptName = Object.fromEntries(depts.map(d => [d.department_id, d.department_name]));
  const departments = depts.map(d => d.department_name);
  const quarters = ["Q1", "Q2", "Q3", "Q4"];

  // aggregations
  const byQD    = {};  // { Q1: { Dept: amount } }
  const byDept  = {};  // { Dept: amount }
  const byMonth = {};  // { "2024-01": amount }
  let totalSales = 0;

  for (const row of sales) {
    const dept  = deptName[row.department_id];
    const q     = quarter(row.date);
    const month = row.date.slice(0, 7);

    byQD[q]        = byQD[q] || {};
    byQD[q][dept]  = (byQD[q][dept]  || 0) + row.amount;
    byDept[dept]   = (byDept[dept]   || 0) + row.amount;
    byMonth[month] = (byMonth[month] || 0) + row.amount;
    totalSales += row.amount;
  }

  // KPI cards
  document.getElementById("kpi-total-sales").textContent = euros(totalSales);
  document.getElementById("kpi-orders").textContent      = sales.length;
  document.getElementById("kpi-avg").textContent         = euros(totalSales / sales.length);
  document.getElementById("kpi-top-dept").textContent    =
    Object.entries(byDept).sort((a, b) => b[1] - a[1])[0][0];

  // ── Clustered bar: sales by quarter & department ──────────────────────────
  const bar = echarts.init(document.getElementById("chart-bar"));
  bar.setOption({
    title: { text: "Sales by Quarter & Department", textStyle: { fontSize: 14, fontWeight: "bold", color: "#0F172A" } },
    tooltip: { trigger: "axis", valueFormatter: euros },
    legend: { right: 0, top: 2, textStyle: { fontSize: 12 } },
    grid: { left: 64, right: 16, bottom: 36, top: 52 },
    xAxis: { type: "category", data: quarters, axisLabel: { fontWeight: "bold" } },
    yAxis: {
      type: "value",
      axisLabel: { formatter: v => "€" + (v / 1000).toFixed(0) + "k" },
    },
    series: departments.map((dept, i) => ({
      name: dept,
      type: "bar",
      barMaxWidth: 32,
      data: quarters.map(q => +((byQD[q]?.[dept] || 0).toFixed(2))),
      itemStyle: { color: COLORS[i], borderRadius: [4, 4, 0, 0] },
    })),
  });

  // ── Donut: share by department ────────────────────────────────────────────
  const donut = echarts.init(document.getElementById("chart-donut"));
  donut.setOption({
    title: { text: "Share by Department", textStyle: { fontSize: 14, fontWeight: "bold", color: "#0F172A" } },
    tooltip: { trigger: "item", valueFormatter: euros },
    legend: { orient: "vertical", right: 8, top: "middle", textStyle: { fontSize: 12 } },
    series: [{
      type: "pie",
      radius: ["44%", "72%"],
      center: ["38%", "58%"],
      data: departments.map((dept, i) => ({
        name: dept,
        value: +((byDept[dept] || 0).toFixed(2)),
        itemStyle: { color: COLORS[i] },
      })),
      label: { show: false },
      emphasis: { label: { show: true, fontSize: 13, fontWeight: "bold" } },
    }],
  });

  // ── Line: monthly sales trend ─────────────────────────────────────────────
  const months = Object.keys(byMonth).sort();
  const line = echarts.init(document.getElementById("chart-line"));
  line.setOption({
    title: { text: "Monthly Sales Trend", textStyle: { fontSize: 14, fontWeight: "bold", color: "#0F172A" } },
    tooltip: { trigger: "axis", valueFormatter: euros },
    grid: { left: 64, right: 16, bottom: 48, top: 52 },
    xAxis: {
      type: "category",
      data: months,
      axisLabel: { rotate: 40, fontSize: 11, formatter: v => v.slice(5) + "/" + v.slice(2, 4) },
    },
    yAxis: {
      type: "value",
      axisLabel: { formatter: v => "€" + (v / 1000).toFixed(0) + "k" },
    },
    series: [{
      type: "line",
      data: months.map(m => +((byMonth[m] || 0).toFixed(2))),
      smooth: true,
      symbol: "circle",
      symbolSize: 6,
      itemStyle: { color: "#3B82F6" },
      lineStyle: { width: 2.5, color: "#3B82F6" },
      areaStyle: { color: { type: "linear", x: 0, y: 0, x2: 0, y2: 1,
        colorStops: [{ offset: 0, color: "rgba(59,130,246,.25)" }, { offset: 1, color: "rgba(59,130,246,0)" }] } },
    }],
  });

  // resize on window change
  window.addEventListener("resize", () => { bar.resize(); donut.resize(); line.resize(); });
}

main().catch(err => {
  document.getElementById("app").innerHTML =
    `<p style="color:red;padding:2rem">Failed to load data: ${err.message}</p>`;
});
