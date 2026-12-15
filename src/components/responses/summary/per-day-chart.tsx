"use client";

import type { ApexOptions } from "apexcharts";
import { useFormatter, useTranslations } from "next-intl";
import dynamic from "next/dynamic";

const ReactApexChart = dynamic(() => import("react-apexcharts"), { ssr: false });

interface PerDayChartProps {
  data: { day: string; count: number }[];
}

/** Completed responses per day (Somaliland time). */
export default function PerDayChart({ data }: PerDayChartProps) {
  const t = useTranslations("responses.summary");
  const format = useFormatter();
  const options: ApexOptions = {
    colors: ["#465fff"], // brand-500
    chart: { type: "bar", fontFamily: "Outfit, sans-serif", toolbar: { show: false }, animations: { enabled: false } },
    plotOptions: { bar: { borderRadius: 4, borderRadiusApplication: "end", columnWidth: "60%" } },
    dataLabels: { enabled: false },
    grid: { yaxis: { lines: { show: true } }, xaxis: { lines: { show: false } } },
    xaxis: {
      categories: data.map((d) => format.dateTime(new Date(`${d.day}T12:00:00Z`), { day: "numeric", month: "short", timeZone: "UTC" })),
      axisBorder: { show: false },
      axisTicks: { show: false },
      labels: { rotate: 0, hideOverlappingLabels: true },
      tickAmount: 10,
    },
    yaxis: { min: 0, forceNiceScale: true, labels: { formatter: (v) => String(Math.round(v)) } },
    tooltip: { y: { formatter: (v) => t("completedTooltip", { count: v }) } },
  };
  return (
    <div className="-ms-3 max-w-full relative overflow-x-auto custom-scrollbar">
      <div className="min-w-xl">
        <ReactApexChart options={options} series={[{ name: t("completed"), data: data.map((d) => d.count) }]} type="bar" height={240} />
      </div>
    </div>
  );
}
