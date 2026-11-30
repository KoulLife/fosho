import { useEffect, useRef } from "react";
import * as echarts from "echarts";
import { cn } from "@/lib/cn";

export interface EChartProps {
  option: echarts.EChartsCoreOption;
  className?: string;
  height?: number;
}

/**
 * Responsive Apache ECharts wrapper for Fosho Design System.
 * - Uses SVG renderer so Pretendard webfont & labels render razor-sharp on all displays
 * - Auto-resizes via ResizeObserver when viewport or sidebar changes
 */
export function EChart({ option, className, height = 220 }: EChartProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const instanceRef = useRef<echarts.ECharts | null>(null);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    const chart = echarts.init(el, undefined, { renderer: "svg" });
    instanceRef.current = chart;

    const handleResize = () => chart.resize();
    const observer = new ResizeObserver(handleResize);
    observer.observe(el);
    window.addEventListener("resize", handleResize);

    return () => {
      window.removeEventListener("resize", handleResize);
      observer.disconnect();
      chart.dispose();
      instanceRef.current = null;
    };
  }, []);

  useEffect(() => {
    instanceRef.current?.setOption(option, { notMerge: true });
  }, [option]);

  return (
    <div
      ref={containerRef}
      style={{ height }}
      className={cn("w-full max-w-full overflow-hidden select-none", className)}
    />
  );
}
