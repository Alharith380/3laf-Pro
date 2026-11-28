"use client";

import { AdminPageHeading as PageHeading, AdminStatus as Status } from "../../shared/ui/admin-parts";
import { BrandBanner } from "../../shared/ui/BrandBanner";
import { DataTable } from "../../shared/ui/Surface";
import { PAGES as pages } from "../../shared/shell/admin-page-details";
import type { AdminPageKey } from "../../shared/shell/navigation";
import { DASHBOARDS } from "./dashboard-config";

export { DASHBOARDS } from "./dashboard-config";

/** Every admin role gets a distinct dashboard built from the same shared blocks. */
export function Dashboard({
  navigate,
  role = "OWNER",
  userName,
}: {
  navigate: (page: AdminPageKey) => void;
  role?: string;
  userName?: string;
}) {
  const variant = DASHBOARDS[role as keyof typeof DASHBOARDS] ?? DASHBOARDS.OWNER;
  const today = new Intl.DateTimeFormat("ar", {
    calendar: "gregory", numberingSystem: "latn", timeZone: "UTC",
    weekday: "long", day: "numeric", month: "long", year: "numeric",
  }).format(new Date());
  const bars = [48, 63, 55, 76, 68, 94, 83];

  return (
    <>
      <PageHeading page={{ ...pages.dashboard, subtitle: `${pages.dashboard.subtitle} · ${variant.title}` }} />
      <section className="welcome">
        <div>
          <small>{today}</small>
          <h2>{variant.title}، {userName ?? "مدير المنصة"}</h2>
          <p>{variant.note}</p>
        </div>
        <button onClick={() => navigate(variant.cta.target)}>{variant.cta.label} ←</button>
      </section>
      <BrandBanner variant="hero" eyebrow="مرابيع" title="نزرع الثقة لنمو معًا" subtitle="من الحقل إلى المجرشة، مسار واحد واضح لكل شحنة وصفقة." />
      <div className="dashboard-stats">
        {variant.stats.map((stat) => (
          <button key={stat.label} onClick={() => navigate(stat.target)}>
            <span>{stat.label}</span><strong>{stat.value}</strong><small>{stat.hint}</small>
          </button>
        ))}
      </div>
      <div className="dashboard-grid">
        <section className="panel chart-card">
          <div><h2>حركة التداول الأسبوعية</h2><strong>142,600 $</strong><small>↑ 12.4% عن الأسبوع السابق</small></div>
          <div className="bars">{bars.map((bar, i) => <span key={i}><i style={{ height: `${bar}%` }} className={i === 5 ? "peak" : ""} /><small>{["السبت", "الجمعة", "الخميس", "الأربعاء", "الثلاثاء", "الاثنين", "الأحد"][i]}</small></span>)}</div>
        </section>
        <section className="panel follow">
          <h2>يتطلب متابعتك</h2>
          {variant.followUps.map((item) => (
            <button key={item.label} onClick={() => navigate(item.target)}>{item.label}<small>{item.detail}</small></button>
          ))}
        </section>
      </div>
      <section className="panel latest">
        <div className="panel-title"><h2>{variant.latest.title}</h2><button className="link" onClick={() => navigate(variant.latest.target)}>عرض الكل ←</button></div>
        <DataTable headers={["رقم العملية", "الصنف / الطرف", "الكمية", "الموقع / المرجع", "الحالة", "الإجراء"]}>
          {variant.latest.rows?.slice(0, 3).map((row, index) => (
            <tr key={index}>{row.map((cell, i) => <td key={i}>{i === 4 ? <Status>{cell}</Status> : cell}</td>)}</tr>
          ))}
        </DataTable>
      </section>
      <BrandBanner variant="story" eyebrow={variant.story.eyebrow} title={variant.story.title} subtitle={variant.story.subtitle} />
    </>
  );
}
