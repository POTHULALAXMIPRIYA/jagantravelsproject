import { useState } from "react";

function niceAxisMax(rawMax, minFloor = 40) {
  const safe = Math.max(minFloor, rawMax || 0);
  const magnitude = Math.pow(10, Math.floor(Math.log10(safe)));
  const stepCandidates = [1, 2, 2.5, 5, 10];
  for (const c of stepCandidates) {
    const step = (c * magnitude) / 2;
    const candidate = Math.ceil(safe / step) * step;
    if (candidate >= safe * 1.08) {
      return Math.round(candidate);
    }
  }
  return Math.ceil(safe * 1.15);
}

function buildDailyForecastSeries(forecasts, routeFilter, horizonDays) {
  const rows = Array.isArray(forecasts) ? forecasts : [];
  if (rows.length === 0) return [];

  if (routeFilter === "ALL") {
    const byDate = {};
    rows.forEach((r) => {
      if (!r || !r.date) return;
      if (!byDate[r.date]) {
        byDate[r.date] = {
          key: r.date,
          date: r.date,
          dayOfWeek: r.dayOfWeek || "",
          isWeekend: Boolean(r.isWeekend),
          routeLabel: "All 6 Key Routes",
          predictedPassengers: 0,
          lastYearPassengers: 0,
          capacitySeats: 0,
          busesNeeded: 0,
          scheduledBuses: 0,
          hasRouteShortage: false,
          festivals: new Set(),
        };
      }
      const bucket = byDate[r.date];
      bucket.predictedPassengers += r.predictedPassengers || 0;
      bucket.lastYearPassengers += r.lastYearPassengers || 0;
      bucket.capacitySeats += r.capacitySeats || 0;
      bucket.busesNeeded += r.busesNeeded || 0;
      bucket.scheduledBuses += r.scheduledBuses || 0;
      if ((r.busGap || 0) > 0) bucket.hasRouteShortage = true;
      if (r.festivalName) bucket.festivals.add(r.festivalName);
    });

    return Object.values(byDate)
      .sort((a, b) => a.date.localeCompare(b.date))
      .slice(0, horizonDays)
      .map((b) => {
        const busGap = Math.max(0, b.busesNeeded - b.scheduledBuses);
        const vsLastYearPct =
          b.lastYearPassengers > 0
            ? Math.round(((b.predictedPassengers - b.lastYearPassengers) / b.lastYearPassengers) * 1000) / 10
            : 0;
        const occPct = b.capacitySeats > 0 ? Math.round((b.predictedPassengers / b.capacitySeats) * 1000) / 10 : 0;
        return {
          ...b,
          busGap,
          vsLastYearPct,
          predictedOccupancyPct: occPct,
          festivalName: b.festivals.size > 0 ? Array.from(b.festivals).join(", ") : null,
          reasonSummary:
            busGap > 0
              ? `Network needs +${busGap} extra ${busGap === 1 ? "bus" : "buses"} across routes`
              : b.hasRouteShortage
                ? "At least one route exceeds planned capacity"
                : "Total planned capacity covers expected demand",
        };
      });
  }

  return [...rows]
    .filter((r) => r && r.date)
    .sort((a, b) => a.date.localeCompare(b.date))
    .slice(0, horizonDays)
    .map((r) => ({
      ...r,
      key: `${r.routeId}-${r.date}`,
      hasRouteShortage: (r.busGap || 0) > 0,
    }));
}

function buildRouteBreakdownSeries(forecasts) {
  const rows = Array.isArray(forecasts) ? forecasts : [];
  const byRoute = {};
  rows.forEach((r) => {
    if (!r || !r.routeId) return;
    if (!byRoute[r.routeId]) {
      byRoute[r.routeId] = {
        routeId: r.routeId,
        routeLabel: r.routeLabel || r.routeId,
        predictedPassengers: 0,
        lastYearPassengers: 0,
        capacitySeats: 0,
        shortageDays: 0,
      };
    }
    const bucket = byRoute[r.routeId];
    bucket.predictedPassengers += r.predictedPassengers || 0;
    bucket.lastYearPassengers += r.lastYearPassengers || 0;
    bucket.capacitySeats += r.capacitySeats || 0;
    if ((r.busGap || 0) > 0) bucket.shortageDays += 1;
  });

  return Object.values(byRoute).sort((a, b) => a.routeId.localeCompare(b.routeId));
}

export function ForecastComparisonChart({ forecasts, routeFilter, horizonDays }) {
  const [hoveredIdx, setHoveredIdx] = useState(null);
  const series = buildDailyForecastSeries(forecasts, routeFilter, horizonDays);

  if (series.length === 0) {
    return null;
  }

  const rawMax = Math.max(
    60,
    ...series.map((d) => Math.max(d.predictedPassengers || 0, d.lastYearPassengers || 0, d.capacitySeats || 0))
  );
  const maxY = niceAxisMax(rawMax, 100);

  const svgWidth = Math.max(780, series.length * 36);
  const svgHeight = 278;
  const padLeft = 52;
  const padRight = 18;
  const padTop = 34;
  const padBottom = 48;
  const plotW = svgWidth - padLeft - padRight;
  const plotH = svgHeight - padTop - padBottom;

  const yPos = (val) => padTop + plotH - (Math.min(maxY, Math.max(0, val)) / maxY) * plotH;
  const colW = plotW / series.length;
  const groupW = Math.min(34, Math.max(14, colW * 0.72));
  const barW = Math.max(6, Math.floor((groupW - 3) / 2));
  const compactLabels = series.length > 18;

  const ticks = [0, 0.25, 0.5, 0.75, 1].map((t) => Math.round(maxY * t));
  const capacityPoints = series
    .map((d, i) => {
      const cx = padLeft + i * colW + colW / 2;
      const cy = yPos(d.capacitySeats || 0);
      return `${cx.toFixed(1)},${cy.toFixed(1)}`;
    })
    .join(" ");

  const activeRow =
    hoveredIdx !== null && series[hoveredIdx]
      ? series[hoveredIdx]
      : series.reduce((best, r) => (!best || r.predictedPassengers > best.predictedPassengers ? r : best), series[0]);

  return (
    <div style={{ background: "#f8fafc", border: "1px solid #e2e8f0", borderRadius: "12px", padding: "14px", marginBottom: "16px" }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "10px", flexWrap: "wrap", gap: "8px", fontSize: "0.76rem", fontWeight: "700" }}>
        <span style={{ color: "#0f172a", fontWeight: "800" }}>
          Day-by-Day Expected Passengers vs. Last Year ({routeFilter === "ALL" ? "All 6 Key Routes Combined" : series[0]?.routeLabel})
        </span>
        <div style={{ display: "flex", gap: "12px", alignItems: "center", flexWrap: "wrap" }}>
          <span style={{ color: "#2563eb" }}>■ Normal Forecast</span>
          <span style={{ color: "#dc2626" }}>■ Needs Extra Bus</span>
          <span style={{ color: "#7c3aed" }}>★ Festival Rush</span>
          <span style={{ color: "#94a3b8" }}>■ Last Year (Same Weekday)</span>
          <span style={{ color: "#0f766e" }}>-- Planned Bus Seats</span>
        </div>
      </div>

      {/* Interactive Day Focus Strip */}
      {activeRow && (
        <div style={{
          display: "flex", flexWrap: "wrap", gap: "12px", alignItems: "center", justifyContent: "space-between",
          background: "#ffffff", border: "1px solid #cbd5e1", borderRadius: "8px", padding: "8px 12px", marginBottom: "10px", fontSize: "0.75rem"
        }}>
          <div style={{ fontWeight: "800", color: "#0f172a" }}>
            {hoveredIdx !== null ? "Inspecting:" : "Peak Day:"} {activeRow.dayOfWeek}, {activeRow.date}
            {activeRow.festivalName ? (
              <span style={{ marginLeft: "8px", background: "#ede9fe", color: "#6d28d9", padding: "2px 8px", borderRadius: "999px", fontSize: "0.68rem" }}>
                ★ {activeRow.festivalName}
              </span>
            ) : null}
          </div>
          <div style={{ display: "flex", gap: "14px", flexWrap: "wrap", color: "#334155", fontWeight: "700" }}>
            <span>Expected: <strong style={{ color: "#1d4ed8" }}>{activeRow.predictedPassengers.toLocaleString()} pax</strong></span>
            <span>Planned Capacity: <strong style={{ color: "#0f766e" }}>{(activeRow.capacitySeats || 0).toLocaleString()} seats ({activeRow.scheduledBuses || 0} buses)</strong></span>
            <span>Last Year: <strong>{(activeRow.lastYearPassengers || 0).toLocaleString()} pax</strong></span>
            <span style={{ color: (activeRow.vsLastYearPct || 0) >= 0 ? "#059669" : "#dc2626" }}>
              ({(activeRow.vsLastYearPct || 0) >= 0 ? `+${activeRow.vsLastYearPct}%` : `${activeRow.vsLastYearPct}%`} YoY)
            </span>
          </div>
        </div>
      )}

      <div style={{ overflowX: "auto", overflowY: "hidden" }}>
        <svg
          viewBox={`0 0 ${svgWidth} ${svgHeight}`}
          style={{ width: "100%", minWidth: series.length > 16 ? `${svgWidth}px` : "560px", height: "auto", display: "block" }}
          role="img"
          aria-label="Day-by-Day Expected Passengers vs Last Year"
        >
          {/* Horizontal Gridlines & Y-Axis Ticks */}
          {ticks.map((tickVal) => {
            const y = yPos(tickVal);
            return (
              <g key={tickVal}>
                <line x1={padLeft} y1={y} x2={svgWidth - padRight} y2={y} stroke="#e2e8f0" strokeWidth="1" strokeDasharray={tickVal === 0 ? undefined : "3 3"} />
                <text x={padLeft - 8} y={y + 4} textAnchor="end" fontSize="10" fontWeight="700" fill="#64748b">
                  {tickVal >= 1000 ? `${(tickVal / 1000).toFixed(1)}k` : tickVal}
                </text>
              </g>
            );
          })}

          {/* Axes */}
          <line x1={padLeft} y1={padTop} x2={padLeft} y2={padTop + plotH} stroke="#cbd5e1" strokeWidth="1.2" />
          <line x1={padLeft} y1={padTop + plotH} x2={svgWidth - padRight} y2={padTop + plotH} stroke="#94a3b8" strokeWidth="1.4" />

          {/* Paired Bars */}
          {series.map((row, idx) => {
            const cx = padLeft + idx * colW + colW / 2;
            const totalBarsW = barW * 2 + 2;
            const xPred = cx - totalBarsW / 2;
            const xLy = xPred + barW + 2;

            const yPredRaw = yPos(row.predictedPassengers || 0);
            const hPred = row.predictedPassengers > 0 ? Math.max(3, padTop + plotH - yPredRaw) : 0;
            const yPred = padTop + plotH - hPred;
            const yLyRaw = yPos(row.lastYearPassengers || 0);
            const hLy = row.lastYearPassengers > 0 ? Math.max(3, padTop + plotH - yLyRaw) : 0;
            const yLy = padTop + plotH - hLy;

            const overCap = (row.busGap || 0) > 0 || row.hasRouteShortage;
            const predColor = overCap ? "#dc2626" : (row.festivalName ? "#7c3aed" : "#2563eb");
            const isHovered = hoveredIdx === idx;
            const showValueLabel = !compactLabels || isHovered || Boolean(row.festivalName) || overCap;

            return (
              <g
                key={row.key}
                style={{ cursor: "pointer" }}
                onMouseEnter={() => setHoveredIdx(idx)}
                onMouseLeave={() => setHoveredIdx(null)}
              >
                {/* Hover Column Highlight */}
                <rect
                  x={padLeft + idx * colW + 1}
                  y={padTop - 8}
                  width={Math.max(4, colW - 2)}
                  height={plotH + padBottom + 4}
                  rx="4"
                  fill={isHovered ? "#e2e8f0" : "transparent"}
                  fillOpacity={isHovered ? 0.55 : 0}
                />

                {/* Expected Passengers Bar */}
                <rect x={xPred} y={yPred} width={barW} height={hPred} rx="3" fill={predColor} />

                {/* Last Year Bar */}
                <rect x={xLy} y={yLy} width={barW} height={hLy} rx="3" fill="#cbd5e1" />

                {/* Value Label Above Bar */}
                {showValueLabel && (
                  <text
                    x={cx}
                    y={Math.max(12, yPred - 6)}
                    textAnchor="middle"
                    fontSize={compactLabels ? "9" : "10"}
                    fontWeight="800"
                    fill={predColor}
                  >
                    {row.festivalName ? "★ " : ""}{row.predictedPassengers}
                  </text>
                )}

                {/* X-Axis Date Label */}
                {(!compactLabels || idx % 2 === 0 || isHovered) && (
                  <text
                    x={cx}
                    y={padTop + plotH + 15}
                    textAnchor="middle"
                    fontSize="9.5"
                    fontWeight={row.isWeekend ? "800" : "600"}
                    fill={row.isWeekend ? "#0f172a" : "#64748b"}
                  >
                    {row.date.slice(5)}
                  </text>
                )}

                {/* X-Axis Weekday Label */}
                {(!compactLabels || idx % 2 === 0 || isHovered) && (
                  <text
                    x={cx}
                    y={padTop + plotH + 29}
                    textAnchor="middle"
                    fontSize="9"
                    fontWeight="700"
                    fill={row.isWeekend ? "#2563eb" : "#94a3b8"}
                  >
                    {row.dayOfWeek}
                  </text>
                )}
              </g>
            );
          })}

          {/* Planned Bus Capacity Reference Polyline */}
          <polyline
            fill="none"
            stroke="#0f766e"
            strokeWidth="2.2"
            strokeDasharray="6 4"
            points={capacityPoints}
          />
          {series.map((row, idx) => {
            const cx = padLeft + idx * colW + colW / 2;
            const cy = yPos(row.capacitySeats || 0);
            return (
              <circle
                key={`cap-${row.key}`}
                cx={cx}
                cy={cy}
                r={hoveredIdx === idx ? 4 : 2.5}
                fill="#0f766e"
                stroke="#ffffff"
                strokeWidth="1"
              />
            );
          })}
        </svg>
      </div>
    </div>
  );
}

export function ForecastSecondaryChart({ forecasts, routeFilter, horizonDays }) {
  const [hoveredIdx, setHoveredIdx] = useState(null);
  const rows = Array.isArray(forecasts) ? forecasts : [];
  if (rows.length === 0) return null;

  if (routeFilter === "ALL") {
    const routes = buildRouteBreakdownSeries(rows);
    if (routes.length === 0) return null;

    const maxY = niceAxisMax(
      Math.max(100, ...routes.map((r) => Math.max(r.predictedPassengers, r.capacitySeats))),
      100
    );

    const svgWidth = 780;
    const svgHeight = 235;
    const padLeft = 58;
    const padRight = 20;
    const padTop = 28;
    const padBottom = 46;
    const plotW = svgWidth - padLeft - padRight;
    const plotH = svgHeight - padTop - padBottom;
    const yPos = (v) => padTop + plotH - (Math.min(maxY, Math.max(0, v)) / maxY) * plotH;
    const colW = plotW / routes.length;
    const barW = 24;
    const ticks = [0, 0.25, 0.5, 0.75, 1].map((t) => Math.round(maxY * t));

    return (
      <div style={{ background: "#f8fafc", border: "1px solid #e2e8f0", borderRadius: "12px", padding: "14px", marginBottom: "18px" }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "10px", flexWrap: "wrap", gap: "8px", fontSize: "0.76rem", fontWeight: "700" }}>
          <span style={{ color: "#0f172a", fontWeight: "800" }}>
            Route-by-Route Expected Passengers vs. Planned Bus Seats (Next {horizonDays} Days Total)
          </span>
          <div style={{ display: "flex", gap: "12px", alignItems: "center" }}>
            <span style={{ color: "#2563eb" }}>■ Expected Passengers</span>
            <span style={{ color: "#0f766e" }}>■ Planned Seats</span>
            <span style={{ color: "#dc2626" }}>■ Route Over-Capacity</span>
          </div>
        </div>
        <div style={{ overflowX: "auto", overflowY: "hidden" }}>
          <svg viewBox={`0 0 ${svgWidth} ${svgHeight}`} style={{ width: "100%", minWidth: "540px", height: "auto", display: "block" }}>
            {ticks.map((tickVal) => {
              const y = yPos(tickVal);
              return (
                <g key={tickVal}>
                  <line x1={padLeft} y1={y} x2={svgWidth - padRight} y2={y} stroke="#e2e8f0" strokeWidth="1" strokeDasharray={tickVal === 0 ? undefined : "3 3"} />
                  <text x={padLeft - 8} y={y + 4} textAnchor="end" fontSize="10" fontWeight="700" fill="#64748b">
                    {tickVal >= 1000 ? `${(tickVal / 1000).toFixed(1)}k` : tickVal}
                  </text>
                </g>
              );
            })}
            <line x1={padLeft} y1={padTop + plotH} x2={svgWidth - padRight} y2={padTop + plotH} stroke="#94a3b8" strokeWidth="1.4" />

            {routes.map((r, idx) => {
              const cx = padLeft + idx * colW + colW / 2;
              const xPred = cx - barW - 2;
              const xCap = cx + 2;
              const yPredRaw = yPos(r.predictedPassengers);
              const hPred = r.predictedPassengers > 0 ? Math.max(3, padTop + plotH - yPredRaw) : 0;
              const yPred = padTop + plotH - hPred;
              const yCapRaw = yPos(r.capacitySeats);
              const hCap = r.capacitySeats > 0 ? Math.max(3, padTop + plotH - yCapRaw) : 0;
              const yCap = padTop + plotH - hCap;
              const fillPct = r.capacitySeats > 0 ? Math.round((r.predictedPassengers / r.capacitySeats) * 100) : 0;
              const isOver = r.shortageDays > 0 || fillPct > 100;

              return (
                <g
                  key={r.routeId}
                  onMouseEnter={() => setHoveredIdx(idx)}
                  onMouseLeave={() => setHoveredIdx(null)}
                >
                  <rect
                    x={padLeft + idx * colW + 4}
                    y={padTop - 6}
                    width={colW - 8}
                    height={plotH + padBottom}
                    rx="6"
                    fill={hoveredIdx === idx ? "#e2e8f0" : "transparent"}
                    fillOpacity={hoveredIdx === idx ? 0.5 : 0}
                  />
                  <rect x={xPred} y={yPred} width={barW} height={hPred} rx="4" fill={isOver ? "#dc2626" : "#2563eb"} />
                  <rect x={xCap} y={yCap} width={barW} height={hCap} rx="4" fill="#0f766e" fillOpacity="0.32" stroke="#0f766e" strokeWidth="1.2" />
                  <text x={xPred + barW / 2} y={Math.max(12, yPred - 6)} textAnchor="middle" fontSize="10" fontWeight="800" fill={isOver ? "#dc2626" : "#1e3a8a"}>
                    {r.predictedPassengers.toLocaleString()}
                  </text>
                  <text x={xCap + barW / 2} y={Math.max(12, yCap - 6)} textAnchor="middle" fontSize="9.5" fontWeight="700" fill="#0f766e">
                    {r.capacitySeats.toLocaleString()}
                  </text>
                  <text x={cx} y={padTop + plotH + 16} textAnchor="middle" fontSize="10" fontWeight="800" fill="#1e293b">
                    {r.routeLabel.replace(" -> ", " ➔ ")}
                  </text>
                  <text x={cx} y={padTop + plotH + 31} textAnchor="middle" fontSize="9.5" fontWeight="800" fill={isOver ? "#dc2626" : "#059669"}>
                    {fillPct}% full{r.shortageDays > 0 ? ` (${r.shortageDays}d short)` : ""}
                  </text>
                </g>
              );
            })}
          </svg>
        </div>
      </div>
    );
  }

  // Single route: Daily Bus Seat Fill % (showing 100% Over-Capacity & 60% Low-Load thresholds)
  const daily = buildDailyForecastSeries(rows, routeFilter, horizonDays);
  const maxPct = Math.max(120, Math.ceil(Math.max(...daily.map((d) => d.predictedOccupancyPct || 0), 100) / 10) * 10);
  const svgWidth = Math.max(780, daily.length * 36);
  const svgHeight = 205;
  const padLeft = 48;
  const padRight = 18;
  const padTop = 26;
  const padBottom = 38;
  const plotW = svgWidth - padLeft - padRight;
  const plotH = svgHeight - padTop - padBottom;
  const yPos = (pct) => padTop + plotH - (Math.min(maxPct, Math.max(0, pct)) / maxPct) * plotH;
  const colW = plotW / daily.length;
  const barW = Math.min(24, Math.max(10, colW * 0.52));
  const compact = daily.length > 18;

  return (
    <div style={{ background: "#f8fafc", border: "1px solid #e2e8f0", borderRadius: "12px", padding: "14px", marginBottom: "18px" }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "8px", flexWrap: "wrap", gap: "8px", fontSize: "0.76rem", fontWeight: "700" }}>
        <span style={{ color: "#0f172a", fontWeight: "800" }}>
          Daily Bus Seat Fill % ({daily[0]?.routeLabel})
        </span>
        <div style={{ display: "flex", gap: "12px", alignItems: "center", flexWrap: "wrap" }}>
          <span style={{ color: "#dc2626" }}>-- 100% Full (Extra Bus Needed)</span>
          <span style={{ color: "#d97706" }}>-- 60% Low Load (Reduce Bus Check)</span>
        </div>
      </div>
      <div style={{ overflowX: "auto", overflowY: "hidden" }}>
        <svg viewBox={`0 0 ${svgWidth} ${svgHeight}`} style={{ width: "100%", minWidth: daily.length > 16 ? `${svgWidth}px` : "560px", height: "auto", display: "block" }}>
          {[0, 60, 100].map((pct) => {
            const y = yPos(pct);
            const stroke = pct === 100 ? "#dc2626" : pct === 60 ? "#d97706" : "#cbd5e1";
            return (
              <g key={pct}>
                <line x1={padLeft} y1={y} x2={svgWidth - padRight} y2={y} stroke={stroke} strokeWidth={pct === 0 ? "1.3" : "1.5"} strokeDasharray={pct === 0 ? undefined : "5 4"} />
                <text x={padLeft - 8} y={y + 4} textAnchor="end" fontSize="10" fontWeight="800" fill={pct === 0 ? "#64748b" : stroke}>
                  {pct}%
                </text>
              </g>
            );
          })}

          {daily.map((d, idx) => {
            const occ = Math.round(d.predictedOccupancyPct || 0);
            const cx = padLeft + idx * colW + colW / 2;
            const yRaw = yPos(occ);
            const h = occ > 0 ? Math.max(3, padTop + plotH - yRaw) : 0;
            const y = padTop + plotH - h;
            const barColor = occ > 100 || (d.busGap || 0) > 0 ? "#dc2626" : occ < 60 ? "#f59e0b" : "#059669";
            const isHovered = hoveredIdx === idx;
            return (
              <g key={d.key} onMouseEnter={() => setHoveredIdx(idx)} onMouseLeave={() => setHoveredIdx(null)}>
                <rect x={cx - barW / 2} y={y} width={barW} height={h} rx="3" fill={barColor} fillOpacity={isHovered ? 1 : 0.88} />
                {(!compact || isHovered || occ > 100 || occ < 60) && (
                  <text x={cx} y={Math.max(12, y - 5)} textAnchor="middle" fontSize="9.5" fontWeight="800" fill={barColor}>
                    {occ}%
                  </text>
                )}
                {(!compact || idx % 2 === 0 || isHovered) && (
                  <text x={cx} y={padTop + plotH + 15} textAnchor="middle" fontSize="9.5" fontWeight="700" fill="#64748b">
                    {d.date.slice(5)}
                  </text>
                )}
              </g>
            );
          })}
        </svg>
      </div>
    </div>
  );
}

export function LiveActivityTrendsSection({ dailyAggregatedList }) {
  const list = Array.isArray(dailyAggregatedList) ? dailyAggregatedList : [];

  const renderEmpty = (title, message) => (
    <div style={{
      height: "190px", display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center",
      background: "#f8fafc", border: "1px dashed #cbd5e1", borderRadius: "12px", padding: "16px", textAlign: "center"
    }}>
      <div style={{ fontSize: "0.85rem", fontWeight: "800", color: "#334155", marginBottom: "6px" }}>{title}</div>
      <div style={{ fontSize: "0.76rem", color: "#64748b", maxWidth: "360px", lineHeight: "1.4" }}>{message}</div>
    </div>
  );

  const renderPassengerTrend = () => {
    if (list.length === 0) {
      return renderEmpty(
        "No Live Passenger Bookings Recorded Yet",
        "Bars appear here automatically as passengers book tickets on the website for the selected date range."
      );
    }

    const maxP = niceAxisMax(Math.max(...list.map((d) => d.passengers || 0), 10), 10);
    const svgWidth = Math.max(460, list.length * 46);
    const svgHeight = 200;
    const padLeft = 40;
    const padRight = 14;
    const padTop = 24;
    const padBottom = 34;
    const plotW = svgWidth - padLeft - padRight;
    const plotH = svgHeight - padTop - padBottom;
    const yPos = (v) => padTop + plotH - (Math.min(maxP, Math.max(0, v)) / maxP) * plotH;
    const colW = plotW / list.length;
    const barW = Math.min(34, Math.max(12, colW * 0.56));
    const ticks = [0, 0.5, 1].map((t) => Math.round(maxP * t));

    return (
      <div style={{ overflowX: "auto", overflowY: "hidden" }}>
        <svg viewBox={`0 0 ${svgWidth} ${svgHeight}`} style={{ width: "100%", height: "auto", display: "block" }}>
          {ticks.map((tv) => {
            const y = yPos(tv);
            return (
              <g key={tv}>
                <line x1={padLeft} y1={y} x2={svgWidth - padRight} y2={y} stroke="#e2e8f0" strokeWidth="1" strokeDasharray={tv === 0 ? undefined : "3 3"} />
                <text x={padLeft - 6} y={y + 4} textAnchor="end" fontSize="10" fontWeight="700" fill="#64748b">{tv}</text>
              </g>
            );
          })}
          <line x1={padLeft} y1={padTop + plotH} x2={svgWidth - padRight} y2={padTop + plotH} stroke="#94a3b8" strokeWidth="1.4" />
          {list.map((d, i) => {
            const cx = padLeft + i * colW + colW / 2;
            const yRaw = yPos(d.passengers || 0);
            const h = (d.passengers || 0) > 0 ? Math.max(3, padTop + plotH - yRaw) : 0;
            const y = padTop + plotH - h;
            return (
              <g key={d.date || i}>
                <rect x={cx - barW / 2} y={y} width={barW} height={h} rx="4" fill="#cf2e2e" />
                <text x={cx} y={Math.max(12, y - 5)} textAnchor="middle" fontSize="10" fontWeight="800" fill="#991b1b">
                  {d.passengers || 0}
                </text>
                <text x={cx} y={padTop + plotH + 16} textAnchor="middle" fontSize="9.5" fontWeight="700" fill="#64748b">
                  {String(d.date || "").slice(5)}
                </text>
              </g>
            );
          })}
        </svg>
      </div>
    );
  };

  const renderBookingTrend = () => {
    if (list.length === 0) {
      return renderEmpty(
        "No Live Search / Booking Activity Recorded Yet",
        "Search intents vs. confirmed bookings will appear here once passengers search routes or reserve seats."
      );
    }

    const maxI = niceAxisMax(Math.max(...list.map((d) => Math.max(d.intents || 0, d.bookings || 0)), 10), 10);
    const svgWidth = Math.max(460, list.length * 48);
    const svgHeight = 200;
    const padLeft = 40;
    const padRight = 14;
    const padTop = 24;
    const padBottom = 34;
    const plotW = svgWidth - padLeft - padRight;
    const plotH = svgHeight - padTop - padBottom;
    const yPos = (v) => padTop + plotH - (Math.min(maxI, Math.max(0, v)) / maxI) * plotH;
    const colW = plotW / list.length;
    const barW = Math.min(18, Math.max(7, colW * 0.28));
    const ticks = [0, 0.5, 1].map((t) => Math.round(maxI * t));

    return (
      <>
        <div style={{ overflowX: "auto", overflowY: "hidden" }}>
          <svg viewBox={`0 0 ${svgWidth} ${svgHeight}`} style={{ width: "100%", height: "auto", display: "block" }}>
            {ticks.map((tv) => {
              const y = yPos(tv);
              return (
                <g key={tv}>
                  <line x1={padLeft} y1={y} x2={svgWidth - padRight} y2={y} stroke="#e2e8f0" strokeWidth="1" strokeDasharray={tv === 0 ? undefined : "3 3"} />
                  <text x={padLeft - 6} y={y + 4} textAnchor="end" fontSize="10" fontWeight="700" fill="#64748b">{tv}</text>
                </g>
              );
            })}
            <line x1={padLeft} y1={padTop + plotH} x2={svgWidth - padRight} y2={padTop + plotH} stroke="#94a3b8" strokeWidth="1.4" />
            {list.map((d, i) => {
              const cx = padLeft + i * colW + colW / 2;
              const yIntRaw = yPos(d.intents || 0);
              const hInt = (d.intents || 0) > 0 ? Math.max(3, padTop + plotH - yIntRaw) : 0;
              const yInt = padTop + plotH - hInt;
              const yBkgRaw = yPos(d.bookings || 0);
              const hBkg = (d.bookings || 0) > 0 ? Math.max(3, padTop + plotH - yBkgRaw) : 0;
              const yBkg = padTop + plotH - hBkg;
              return (
                <g key={d.date || i}>
                  <rect x={cx - barW - 1.5} y={yInt} width={barW} height={hInt} rx="3" fill="#4f46e5" />
                  <rect x={cx + 1.5} y={yBkg} width={barW} height={hBkg} rx="3" fill="#059669" />
                  <text x={cx - barW / 2 - 1.5} y={Math.max(12, yInt - 4)} textAnchor="middle" fontSize="9.5" fontWeight="800" fill="#4338ca">
                    {d.intents || 0}
                  </text>
                  <text x={cx + barW / 2 + 1.5} y={Math.max(12, yBkg - 4)} textAnchor="middle" fontSize="9.5" fontWeight="800" fill="#047857">
                    {d.bookings || 0}
                  </text>
                  <text x={cx} y={padTop + plotH + 16} textAnchor="middle" fontSize="9.5" fontWeight="700" fill="#64748b">
                    {String(d.date || "").slice(5)}
                  </text>
                </g>
              );
            })}
          </svg>
        </div>
        <div style={{ display: "flex", gap: "16px", marginTop: "8px", justifyContent: "center", fontSize: "0.72rem", fontWeight: "700" }}>
          <span style={{ color: "#4f46e5" }}>● Passenger Searches / Intents</span>
          <span style={{ color: "#059669" }}>● Confirmed Bookings</span>
        </div>
      </>
    );
  };

  return (
    <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(380px, 1fr))", gap: "24px", marginBottom: "24px" }}>
      <div style={{ background: "#ffffff", padding: "20px", borderRadius: "16px", border: "1.5px solid #cbd5e1" }}>
        <h4 style={{ margin: "0 0 12px 0", fontSize: "0.95rem", fontWeight: "800", color: "#0f172a", display: "flex", alignItems: "center" }}>
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#0f172a" strokeWidth="2.5" style={{ marginRight: "8px" }}>
            <polyline points="23 6 13.5 15.5 8.5 10.5 1 18" />
            <polyline points="17 6 23 6 23 12" />
          </svg>
          Live Passenger Bookings (Website Daily Trend)
        </h4>
        {renderPassengerTrend()}
      </div>

      <div style={{ background: "#ffffff", padding: "20px", borderRadius: "16px", border: "1.5px solid #cbd5e1" }}>
        <h4 style={{ margin: "0 0 12px 0", fontSize: "0.95rem", fontWeight: "800", color: "#0f172a", display: "flex", alignItems: "center" }}>
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#0f172a" strokeWidth="2.5" style={{ marginRight: "8px" }}>
            <polyline points="22 12 18 12 15 21 9 3 6 12 2 12" />
          </svg>
          Live Searches vs. Confirmed Bookings Trend
        </h4>
        {renderBookingTrend()}
      </div>
    </div>
  );
}
