import type * as echarts from "echarts";
import type {
  AllocationItem,
  CashFlowResponse,
  NetWorthPoint,
} from "@/lib/api";
import { formatMoney } from "@/lib/format";

const FONT_FAMILY =
  '"Pretendard Variable", "Pretendard", -apple-system, BlinkMacSystemFont, "Apple SD Gothic Neo", "Noto Sans KR", sans-serif';

function getPalette(dark: boolean) {
  return {
    textPrimary: dark ? "#f4f5f7" : "#191f28",
    textSecondary: dark ? "#b0b8c1" : "#4e5968",
    textTertiary: dark ? "#6b7684" : "#8b95a1",
    surface: dark ? "#1c1c1f" : "#ffffff",
    border: dark ? "#2c2c31" : "#e5e8eb",
    brand: dark ? "#3b8bff" : "#3182f6",
    rise: dark ? "#ff5a67" : "#f04452",
    positive: dark ? "#1fd198" : "#00b27a",
    warning: dark ? "#ffb020" : "#f59f00",
    violet: dark ? "#9b8afb" : "#7a5af8",
    slate: dark ? "#6b7684" : "#8b95a1",
  };
}

export function buildNetWorthChartOption(
  points: NetWorthPoint[],
  dark: boolean
): echarts.EChartsCoreOption {
  const t = getPalette(dark);
  const labels = points.map((p) => p.date.slice(5));
  const values = points.map((p) => Number(p.net_worth));

  return {
    animationDuration: 320,
    textStyle: { fontFamily: FONT_FAMILY },
    grid: { top: 14, right: 12, bottom: 24, left: 12, containLabel: false },
    tooltip: {
      trigger: "axis",
      backgroundColor: t.surface,
      borderColor: t.border,
      borderWidth: 1,
      textStyle: { color: t.textPrimary, fontSize: 13, fontFamily: FONT_FAMILY },
      axisPointer: {
        type: "line",
        lineStyle: { color: t.brand, width: 1.5, type: "dashed" },
      },
      formatter: (params: unknown) => {
        const list = Array.isArray(params) ? params : [params];
        const first = list[0] as { axisValue: string; value: number };
        return `<div style="font-weight:600;margin-bottom:2px;">${first.axisValue}</div>
                <div style="font-weight:700;color:${t.brand};">${formatMoney(first.value)}</div>`;
      },
    },
    xAxis: {
      type: "category",
      boundaryGap: false,
      data: labels,
      axisLine: { show: false },
      axisTick: { show: false },
      axisLabel: { color: t.textTertiary, fontSize: 11, margin: 10 },
    },
    yAxis: {
      type: "value",
      show: false,
      min: (val: { min: number }) => Math.floor(val.min * 0.97),
      max: (val: { max: number }) => Math.ceil(val.max * 1.03) || 100000,
    },
    series: [
      {
        type: "line",
        smooth: 0.35,
        showSymbol: points.length <= 2,
        symbolSize: 8,
        data: values,
        lineStyle: { color: t.brand, width: 2.5 },
        itemStyle: { color: t.brand },
        areaStyle: {
          color: {
            type: "linear",
            x: 0,
            y: 0,
            x2: 0,
            y2: 1,
            colorStops: [
              { offset: 0, color: dark ? "rgba(59,139,255,0.28)" : "rgba(49,130,246,0.20)" },
              { offset: 1, color: dark ? "rgba(59,139,255,0.0)" : "rgba(49,130,246,0.0)" },
            ],
          },
        },
      },
    ],
  };
}

export function buildAllocationChartOption(
  items: AllocationItem[],
  dark: boolean
): echarts.EChartsCoreOption {
  const t = getPalette(dark);
  const colorByKey: Record<string, string> = {
    isa: t.brand,
    brokerage: t.rise,
    parking: t.positive,
    crypto: t.warning,
    checking: t.slate,
    cash: t.violet,
  };

  return {
    animationDuration: 320,
    textStyle: { fontFamily: FONT_FAMILY },
    tooltip: {
      trigger: "item",
      backgroundColor: t.surface,
      borderColor: t.border,
      borderWidth: 1,
      textStyle: { color: t.textPrimary, fontSize: 13, fontFamily: FONT_FAMILY },
      formatter: (p: { name: string; value: number; percent: number }) =>
        `<div style="font-weight:600;">${p.name}</div>
         <div style="font-weight:700;">${formatMoney(p.value)} (${p.percent}%)</div>`,
    },
    legend: {
      bottom: 0,
      icon: "circle",
      itemWidth: 9,
      itemHeight: 9,
      itemGap: 14,
      textStyle: { color: t.textSecondary, fontSize: 12, fontFamily: FONT_FAMILY },
    },
    series: [
      {
        type: "pie",
        radius: ["54%", "78%"],
        center: ["50%", "42%"],
        itemStyle: {
          borderRadius: 6,
          borderColor: t.surface,
          borderWidth: 3,
        },
        label: { show: false },
        data: items.map((item) => ({
          name: item.label,
          value: Number(item.amount),
          itemStyle: { color: colorByKey[item.key] ?? t.brand },
        })),
      },
    ],
  };
}

export function buildSankeyChartOption(
  flow: CashFlowResponse,
  dark: boolean
): echarts.EChartsCoreOption {
  const t = getPalette(dark);
  const colorByKind: Record<string, string> = {
    income: t.positive,
    hub: t.brand,
    investment: t.rise,
    savings: t.positive,
    expense: t.warning,
  };

  return {
    animationDuration: 380,
    textStyle: { fontFamily: FONT_FAMILY },
    tooltip: {
      trigger: "item",
      backgroundColor: t.surface,
      borderColor: t.border,
      borderWidth: 1,
      textStyle: { color: t.textPrimary, fontSize: 13, fontFamily: FONT_FAMILY },
      formatter: (p: { name: string; value: number }) =>
        `<div style="font-weight:600;">${p.name}</div>
         <div style="font-weight:700;color:${t.brand};">${formatMoney(p.value)}</div>`,
    },
    series: [
      {
        type: "sankey",
        left: 6,
        right: 108,
        top: 10,
        bottom: 10,
        nodeWidth: 10,
        nodeGap: 14,
        draggable: false,
        emphasis: { focus: "adjacency" },
        lineStyle: { color: "gradient", curveness: 0.5, opacity: dark ? 0.32 : 0.24 },
        label: {
          color: t.textPrimary,
          fontFamily: FONT_FAMILY,
          fontSize: 13,
          fontWeight: 600,
          distance: 8,
          textBorderColor: t.surface,
          textBorderWidth: 3,
        },
        data: flow.nodes.map((n) => ({
          name: n.name,
          itemStyle: { color: colorByKind[n.kind] ?? t.slate },
        })),
        links: flow.links.map((l) => ({
          source: l.source,
          target: l.target,
          value: Number(l.value),
        })),
      },
    ],
  };
}
