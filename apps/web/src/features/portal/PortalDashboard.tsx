"use client";

import { useEffect, useState } from "react";
import { api } from "../../lib/api";
import { formatMoneyCents } from "../../shared/lib/format";
import { BrandBanner } from "../../shared/ui/BrandBanner";
import { Icon } from "../../shared/ui/Icon";
import { PORTAL_PAGES, type PortalPageKey } from "../../shared/shell/navigation";
import { PORTAL_DASHBOARDS } from "./portal-dashboard-config";
import type { ApiRow } from "./portal-ui";

export { PORTAL_DASHBOARDS } from "./portal-dashboard-config";

export function PortalDashboard({
  role,
  userName,
  onNavigate,
}: {
  role?: string;
  userName?: string;
  onNavigate: (page: PortalPageKey) => void;
}) {
  const variant = PORTAL_DASHBOARDS[role ?? ""] ?? PORTAL_DASHBOARDS.TRADER;
  const [fundedDeals, setFundedDeals] = useState<ApiRow[]>([]);

  // Unlike the other illustrative dashboards, the investor's funded-deal list is live.
  useEffect(() => {
    if (role !== "INVESTOR") { setFundedDeals([]); return; }
    let active = true;
    api.get<ApiRow[]>("/investors/me/deals")
      .then((rows) => { if (active) setFundedDeals(rows); })
      .catch(() => { if (active) setFundedDeals([]); });
    return () => { active = false; };
  }, [role]);

  return (
    <>
      <section className="welcome">
        <div>
          <small>{variant.badge} · بوابة الحساب</small>
          <h2>{variant.title}، {userName ?? "أهلاً بك"}</h2>
          <p>{variant.note}</p>
        </div>
        <button onClick={() => onNavigate(variant.quick[0].page)}>{PORTAL_PAGES[variant.quick[0].page].title} ←</button>
      </section>
      <BrandBanner variant="hero" eyebrow="مرابيع" title="نزرع الثقة لنمو معًا" subtitle="كل ما يخص حسابك في مساحة واحدة واضحة، بلا بيانات طرف آخر." />
      <div className="dashboard-stats">
        {variant.stats.map((stat) => (
          <button key={stat.label} onClick={() => onNavigate(stat.page)}>
            <span><Icon name={stat.icon} size={14} /> {stat.label}</span>
            <strong>{stat.value}</strong><small>{stat.hint}</small>
          </button>
        ))}
      </div>
      <div className="dashboard-grid">
        {role === "INVESTOR" ? (
          <section className="panel">
            <div className="panel-title"><h2>الصفقات التي موّلها رأس مالك</h2><button className="link" onClick={() => onNavigate("investor-deals")}>كل الصفقات ←</button></div>
            {fundedDeals.length ? (
              <ul className="portal-dashboard-lines">
                {fundedDeals.slice(0, 6).map((deal) => (
                  <li key={String(deal.id)}>
                    صفقة {String(deal.dealId ?? "—")} · حصتي {typeof deal.shareBps === "number" ? `${(deal.shareBps / 100).toFixed(2)}%` : "—"}
                    {" · "}ربحي {typeof deal.profitCents === "number" ? formatMoneyCents(deal.profitCents) : "—"}
                    {deal.status === "CANCELLED" ? " · ملغية" : ""}
                  </li>
                ))}
              </ul>
            ) : <div className="empty">لا توجد صفقات موّلة بعد — تظهر هنا فور اعتماد أول صفقة.</div>}
          </section>
        ) : (
          <section className="panel">
            <div className="panel-title"><h2>{variant.spotlight.title}</h2><button className="link" onClick={() => onNavigate(variant.spotlight.page)}>التفاصيل ←</button></div>
            <ul className="portal-dashboard-lines">
              {variant.spotlight.lines.map((line) => <li key={line}>{line}</li>)}
            </ul>
          </section>
        )}
        <section className="panel follow">
          <h2>وصول سريع</h2>
          {variant.quick.map((action) => (
            <button key={action.page} onClick={() => onNavigate(action.page)}>
              <Icon name={action.icon} size={16} /> {action.label}
              <small>{PORTAL_PAGES[action.page].subtitle}</small>
            </button>
          ))}
        </section>
      </div>
    </>
  );
}
