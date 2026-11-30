import type * as echarts from "echarts";
import { formatMoney } from "@/lib/format";

export type ChartPeriod = "1M" | "3M" | "1Y" | "ALL";

const NET_WORTH_SERIES: Record<
  ChartPeriod,
  { labels: string[]; values: number[]; delta: string }
> = {
  "1M": {
    labels: ["11/01", "11/06", "11/11", "11/16", "11/21", "11/26", "11/30"],
    values: [6243, 6280, 6255, 6310, 6365, 6398, 6427],
    delta: "지난달보다 +1,840,000원 (+2.95%)",
  },
  "3M": {
    labels: ["9월 초", "9월 말", "10월 초", "10월 말", "11월 초", "11월 말"],
    values: [5890, 5980, 6050, 6190, 6280, 6427],
    delta: "3개월 전보다 +5,370,000원 (+9.12%)",
  },
  "1Y": {
    labels: ["12월", "2월", "4월", "6월", "8월", "10월", "11월"],
    values: [4820, 5100, 5290, 5580, 5810, 6190, 6427],
    delta: "1년 전보다 +16,070,000원 (+33.34%)",
  },
  ALL: {
    labels: ["2023", "2024 상", "2024 하", "2025 상", "2025 하", "2026"],
    values: [2450, 3320, 4150, 4980, 5760, 6427],
    delta: "시작 대비 +39,770,000원 (+162.3%)",
  },
};

export function getNetWorthDelta(period: ChartPeriod): string {
  return NET_WORTH_SERIES[period].delta;
}

const FONT_FAMILY =
  '"Pretendard Variable", "Pretendard", -apple-system, BlinkMacSystemFont, "Apple SD Gothic Neo", "Noto Sans KR", sans-serif';

function getThemePalette(dark: boolean) {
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

export function buildNetWorthOption(
  period: ChartPeriod,
  dark: boolean
): echarts.EChartsCoreOption {
  const t = getThemePalette(dark);
  const series = NET_WORTH_SERIES[period];

  return {
    animationDuration: 350,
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
                <div style="font-weight:700;color:${t.brand};">${formatMoney(first.value * 10000)}</div>`;
      },
    },
    xAxis: {
      type: "category",
      boundaryGap: false,
      data: series.labels,
      axisLine: { show: false },
      axisTick: { show: false },
      axisLabel: { color: t.textTertiary, fontSize: 11, margin: 10 },
    },
    yAxis: {
      type: "value",
      show: false,
      min: (val: { min: number }) => Math.floor(val.min * 0.96),
      max: (val: { max: number }) => Math.ceil(val.max * 1.02),
    },
    series: [
      {
        type: "line",
        smooth: 0.35,
        showSymbol: false,
        symbolSize: 8,
        data: series.values,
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

export function buildAllocationOption(dark: boolean): echarts.EChartsCoreOption {
  const t = getThemePalette(dark);
  const data = [
    { name: "해외주식", value: 24800000, itemStyle: { color: t.rise } },
    { name: "ISA", value: 18450000, itemStyle: { color: t.brand } },
    { name: "파킹통장", value: 12300000, itemStyle: { color: t.positive } },
    { name: "코인", value: 5120000, itemStyle: { color: t.warning } },
    { name: "입출금·현금", value: 3600000, itemStyle: { color: t.slate } },
  ];

  return {
    animationDuration: 350,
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
      textStyle: { color: t.textSecondary, fontSize: 12 },
    },
    series: [
      {
        type: "pie",
        radius: ["54%", "78%"],
        center: ["50%", "42%"],
        avoidLabelOverlap: true,
        itemStyle: {
          borderRadius: 6,
          borderColor: t.surface,
          borderWidth: 3,
        },
        label: { show: false },
        data,
      },
    ],
  };
}

export function buildCashflowSankeyOption(dark: boolean): echarts.EChartsCoreOption {
  const t = getThemePalette(dark);

  return {
    animationDuration: 400,
    textStyle: { fontFamily: FONT_FAMILY },
    tooltip: {
      trigger: "item",
      backgroundColor: t.surface,
      borderColor: t.border,
      borderWidth: 1,
      textStyle: { color: t.textPrimary, fontSize: 13, fontFamily: FONT_FAMILY },
      formatter: (p: { dataType: string; name: string; value: number }) =>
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
        data: [
          { name: "급여", itemStyle: { color: t.positive } },
          { name: "이자·배당", itemStyle: { color: t.brand } },
          { name: "총 수입", itemStyle: { color: t.brand } },
          { name: "ISA·주식 투자", itemStyle: { color: t.rise } },
          { name: "파킹 저축", itemStyle: { color: t.positive } },
          { name: "주거·공과금", itemStyle: { color: t.slate } },
          { name: "식비", itemStyle: { color: t.warning } },
          { name: "생활·쇼핑", itemStyle: { color: t.violet } },
        ],
        links: [
          { source: "급여", target: "총 수입", value: 4200000 },
          { source: "이자·배당", target: "총 수입", value: 245000 },
          { source: "총 수입", target: "ISA·주식 투자", value: 1800000 },
          { source: "총 수입", target: "파킹 저축", value: 1400000 },
          { source: "총 수입", target: "주거·공과금", value: 580000 },
          { source: "총 수입", target: "식비", value: 425000 },
          { source: "총 수입", target: "생활·쇼핑", value: 240000 },
        ],
      },
    ],
  };
}
