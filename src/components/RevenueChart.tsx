"use client";

import { Bar, BarChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import styles from "./ui.module.css";

export function RevenueChart({
  agreed,
  pending,
  waived,
  labor,
}: {
  agreed: number | null;
  pending: number | null;
  waived: number | null;
  labor: number | null;
}) {
  const data = [
    { name: "Согласовано", fact: agreed === null ? 0 : agreed / 100, forecast: 0 },
    { name: "Ждёт ответа", fact: 0, forecast: pending === null ? 0 : pending / 100 },
    { name: "Не выставлено", fact: waived === null ? 0 : waived / 100, forecast: 0 },
    { name: "Себестоимость", fact: labor === null ? 0 : labor / 100, forecast: 0 },
  ];
  return (
    <div className={styles.chart} aria-hidden="true">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} margin={{ top: 8, right: 0, left: 0, bottom: 0 }}>
          <XAxis dataKey="name" tick={{ fill: "#3a3834", fontSize: 12 }} axisLine={{ stroke: "#c4bdb0" }} tickLine={false} />
          <YAxis tick={{ fill: "#3a3834", fontSize: 12 }} axisLine={false} tickLine={false} width={56} />
          <Tooltip
            cursor={{ fill: "rgba(31, 77, 58, 0.06)" }}
            contentStyle={{
              background: "#fbfaf6",
              border: "1px solid #7a766c",
              borderRadius: 2,
              boxShadow: "none",
              color: "#1c1c19",
            }}
          />
          <Bar dataKey="fact" name="Факт" fill="#1f4d3a" />
          <Bar dataKey="forecast" name="Прогноз" fill="#7a766c" />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
