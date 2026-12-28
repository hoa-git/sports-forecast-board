import { useEffect, useRef } from "react";
import * as echarts from "echarts/core";
import { HeatmapChart, LineChart, ScatterChart } from "echarts/charts";
import { GridComponent, MarkLineComponent, TooltipComponent, VisualMapComponent } from "echarts/components";
import { SVGRenderer } from "echarts/renderers";
import type { EChartsCoreOption } from "echarts/core";

echarts.use([HeatmapChart, LineChart, ScatterChart, GridComponent, MarkLineComponent, TooltipComponent, VisualMapComponent, SVGRenderer]);

export type Ink = (name: string) => string;
/** Thin wrapper: give it a function from theme colors to an ECharts option. Redraws on data, size and theme change. */
export function Chart({ option, height, label }: { option: (ink: Ink) => EChartsCoreOption; height: number; label: string }) {
  const box = useRef<HTMLDivElement>(null);
  const chart = useRef<echarts.ECharts | null>(null);
  const draw = useRef(() => {});
  draw.current = () => {
    const css = getComputedStyle(document.documentElement);
    const ink: Ink = (n) => css.getPropertyValue(n).trim();
    chart.current?.setOption({ animationDuration: 250, textStyle: { fontFamily: "system-ui, sans-serif", color: ink("--ink2") }, ...option(ink) }, true);
  };
  useEffect(() => {
    const c = echarts.init(box.current!, undefined, { renderer: "svg" });
    chart.current = c;
    const ro = new ResizeObserver(() => c.resize());
    ro.observe(box.current!);
    const mq = matchMedia("(prefers-color-scheme: dark)");
    const redraw = () => draw.current();
    mq.addEventListener("change", redraw);
    return () => { ro.disconnect(); mq.removeEventListener("change", redraw); c.dispose(); };
  }, []);
  useEffect(() => draw.current());
  return <div ref={box} style={{ height }} role="img" aria-label={label} />;
}

export const axis = (ink: Ink, extra: object = {}) => ({
  axisLine: { show: false }, axisTick: { show: false }, axisLabel: { color: ink("--ink2"), fontSize: 11 },
  splitLine: { lineStyle: { color: ink("--grid"), width: 1 } }, nameTextStyle: { color: ink("--ink2"), fontSize: 11 }, ...extra,
});
export const tip = (ink: Ink) => ({
  backgroundColor: ink("--card"), borderColor: ink("--line"), textStyle: { color: ink("--ink"), fontSize: 12 }, extraCssText: "box-shadow:0 4px 16px rgba(0,0,0,.14)",
});
