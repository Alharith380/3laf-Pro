import { useMemo, useState } from "react";

type PageKey =
  | "dashboard"
  | "shipments"
  | "prices"
  | "orders"
  | "delivery"
  | "ledger"
  | "settlements"
  | "guarantees"
  | "reports"
  | "users";

type Row = string[];

const assets = "/assets";

const pages: Record<
  PageKey,
  {
    title: string;
    subtitle: string;
    icon: string;
    stats?: [string, string][];
    section?: string;
    action?: string;
    tabs?: string[];
    headers?: string[];
    rows?: Row[];
    note?: string;
  }
> = {
  dashboard: {
    title: "لوحة التحكم",
    subtitle: "نظرة شاملة على عمليات المنصة وأدائها اليومي.",
    icon: "b9bd7.svg",
  },
  shipments: {
    title: "إدارة الشحنات",
    subtitle: "راجع الشحنات الجديدة واعتمد الجاهز منها للإدراج.",
    icon: "bc487.svg",
    stats: [
      ["قيد المراجعة", "12 شحنة"],
      ["معتمدة هذا الشهر", "38 شحنة"],
      ["إجمالي الكمية", "1,240 طن"],
    ],
    section: "سجل الشحنات",
    action: "تصدير القائمة ↓",
    tabs: ["الكل (64)", "قيد المراجعة (12)", "معتمدة (38)", "مرفوضة (14)"],
    headers: ["رقم الشحنة", "التاجر", "الكمية", "الموقع", "الحالة", "الإجراء"],
    rows: [
      ["SHP-1048", "مؤسسة الخير", "25 طن", "ريف دمشق", "قيد المراجعة", "اعتماد · رفض"],
      ["SHP-1047", "تجارة الشمال", "40 طن", "حلب", "معتمدة", "عرض التفاصيل"],
      ["SHP-1046", "مؤسسة النماء", "18 طن", "حماة", "معتمدة", "عرض التفاصيل"],
      ["SHP-1045", "تجارة الفرات", "30 طن", "حمص", "قيد المراجعة", "اعتماد · رفض"],
      ["SHP-1044", "مؤسسة الأمان", "12 طن", "طرطوس", "مرفوضة", "سبب الرفض"],
    ],
    note: "قبل الاعتماد: تحقق من الصنف والكمية والموقع. لا تُعرض الشحنة في السوق قبل تسعيرها من الإدارة.",
  },
  prices: {
    title: "الأسعار اليومية",
    subtitle: "أسعار موحّدة ومعتمدة لجميع عمليات التداول.",
    icon: "6967a.svg",
  },
  orders: {
    title: "الطلبات والبيع",
    subtitle: "متابعة الحجوزات واعتماد عمليات البيع عبر الإدارة.",
    icon: "66823.svg",
    stats: [
      ["حجوزات جديدة", "8 طلبات"],
      ["مبيعات معتمدة", "28 طلبًا"],
      ["قيمة الحجوزات", "34,650 $"],
    ],
    section: "طلبات الحجز والبيع",
    action: "تصدير الطلبات ↓",
    tabs: ["الكل (86)", "بانتظار الاعتماد (8)", "مبيعات معتمدة (28)", "مكتملة (50)"],
    headers: ["رقم الطلب", "المجرشة", "الكمية", "القيمة", "الحالة", "الإجراء"],
    rows: [
      ["ORD-2084", "مجرشة البركة", "20 طن", "6,300 $", "بانتظار الاعتماد", "اعتماد البيع"],
      ["ORD-2083", "مجرشة السلام", "30 طن", "9,300 $", "بانتظار الاعتماد", "اعتماد البيع"],
      ["ORD-2082", "مجرشة الريف", "10 طن", "3,150 $", "معتمد", "عرض التفاصيل"],
      ["ORD-2081", "مجرشة البركة", "10 طن", "3,100 $", "في النقل", "عرض التفاصيل"],
      ["ORD-2080", "مجرشة النور", "15 طن", "4,725 $", "مكتمل", "عرض التفاصيل"],
    ],
    note: "الإدارة هي حلقة الوصل: لا تظهر بيانات التاجر للمجرشة أو بيانات المجرشة للتاجر.",
  },
  delivery: {
    title: "التسليم والاستلام",
    subtitle: "تتبّع الشحنات من الانطلاق حتى تأكيد الاستلام.",
    icon: "f6959.svg",
    stats: [
      ["جاهزة للنقل", "6 شحنات"],
      ["على الطريق", "8 شحنات"],
      ["تم التسليم اليوم", "9 شحنات"],
    ],
    section: "متابعة الشحنات",
    action: "تصدير تقرير النقل ↓",
    tabs: ["الكل (23)", "جاهزة للنقل (6)", "في النقل (8)", "تم التسليم (9)"],
    headers: ["رقم الشحنة", "الناقل", "المسار", "الوصول المتوقع", "الحالة", "الإجراء"],
    rows: [
      ["SHP-1042", "خالد العلي", "حلب ← حماة", "اليوم، 04:00 م", "في النقل", "تتبّع الشحنة"],
      ["SHP-1041", "محمد حسن", "حمص ← دمشق", "اليوم، 06:00 م", "في النقل", "تتبّع الشحنة"],
      ["SHP-1040", "لم يُعيّن بعد", "حماة ← حمص", "23 نوفمبر", "جاهزة للنقل", "تعيين ناقل"],
      ["SHP-1039", "أحمد يوسف", "دمشق ← ريفها", "اليوم، 10:30 ص", "تم التسليم", "عرض الإيصال"],
      ["SHP-1038", "عمر الحسن", "حلب ← إدلب", "اليوم، 09:15 ص", "تم التسليم", "عرض الإيصال"],
    ],
    note: "تُغلق العملية بعد تأكيد التسليم من الناقل والاستلام من المجرشة، ومراجعة أي فرق في الكمية.",
  },
  ledger: {
    title: "دفتر الأستاذ المالي",
    subtitle: "سجل موحّد للحركات والأرصدة المدينة والدائنة.",
    icon: "59e8b.svg",
    stats: [
      ["إجمالي المدين", "126,500 $"],
      ["إجمالي الدائن", "42,250 $"],
      ["صافي الرصيد", "84,250 $"],
    ],
    section: "الحركات المالية",
    action: "＋ إضافة حركة مالية",
    tabs: ["جميع الحركات", "مدين", "دائن", "حركات اليوم"],
    headers: ["رقم الحركة", "البيان", "الحساب", "مدين", "دائن", "الرصيد"],
    rows: [
      ["TXN-3098", "حجز ائتماني", "مجرشة البركة", "6,300 $", "0 $", "84,250 $"],
      ["TXN-3097", "دفعة مستلمة", "مجرشة السلام", "0 $", "3,150 $", "77,950 $"],
      ["TXN-3096", "فاتورة بيع", "مجرشة النور", "4,725 $", "0 $", "81,100 $"],
      ["TXN-3095", "دفعة مستلمة", "مجرشة الريف", "0 $", "2,000 $", "76,375 $"],
      ["TXN-3094", "فاتورة بيع", "مجرشة السلام", "9,300 $", "0 $", "78,375 $"],
    ],
    note: "نطاق العرض: جميع الحسابات · الفترة: نوفمبر 2026 · الأرصدة بالدولار الأمريكي.",
  },
  settlements: {
    title: "التسويات والعمولات",
    subtitle: "راجع المستحقات وأغلق التسويات المالية.",
    icon: "e0c8b.svg",
    stats: [
      ["تسويات معلّقة", "18,450 $"],
      ["عمولات الشهر", "3,180 $"],
      ["نسبة العمولة", "2% من المبيعات"],
    ],
    section: "قائمة التسويات",
    action: "＋ إنشاء تسوية",
    tabs: ["معلّقة (5)", "تمت التسوية (32)", "العمولات", "الكل"],
    headers: ["رقم التسوية", "إجمالي البيع", "العمولة", "الصافي", "الحالة", "الإجراء"],
    rows: [
      ["SET-0418", "6,300 $", "126 $", "6,174 $", "معلّقة", "مراجعة التسوية"],
      ["SET-0417", "4,650 $", "93 $", "4,557 $", "معلّقة", "مراجعة التسوية"],
      ["SET-0416", "3,150 $", "63 $", "3,087 $", "معلّقة", "مراجعة التسوية"],
      ["SET-0415", "9,300 $", "186 $", "9,114 $", "تمت التسوية", "عرض الإيصال"],
      ["SET-0414", "6,200 $", "124 $", "6,076 $", "تمت التسوية", "عرض الإيصال"],
    ],
    note: "الصافي = إجمالي البيع − العمولة. تُعتمد التسويات من المدير المالي بعد مطابقة الحركات.",
  },
  guarantees: {
    title: "إدارة الكفالات",
    subtitle: "إدارة كفالات الحلاب والحدود الائتمانية للمجارش.",
    icon: "4b7e5.svg",
    stats: [
      ["إجمالي الكفالات", "180,000 $"],
      ["ائتمان مستخدم", "76,450 $"],
      ["تحتاج مراجعة", "3 كفالات"],
    ],
    section: "الكفالات والائتمان",
    action: "＋ إضافة كفالة",
    tabs: ["الكفالات النشطة (18)", "تحتاج مراجعة (3)", "منتهية (4)", "الكل"],
    headers: ["المجرشة", "الحد الائتماني", "المستخدم", "المتاح", "الحالة", "الإجراء"],
    rows: [
      ["مجرشة البركة", "20,000 $", "9,450 $", "10,550 $", "نشطة", "إدارة الكفالة"],
      ["مجرشة السلام", "15,000 $", "6,300 $", "8,700 $", "نشطة", "إدارة الكفالة"],
      ["مجرشة الريف", "10,000 $", "9,500 $", "500 $", "تحتاج مراجعة", "مراجعة الحد"],
      ["مجرشة النور", "25,000 $", "0 $", "25,000 $", "نشطة", "إدارة الكفالة"],
      ["مجرشة الأمل", "0 $", "0 $", "0 $", "موقوفة", "تجديد الكفالة"],
    ],
    note: "نوع الضمان: كفالة الحلاب · يمنع اعتماد طلب يتجاوز الرصيد الائتماني المتاح دون موافقة الإدارة.",
  },
  reports: {
    title: "التقارير",
    subtitle: "حوّل حركة البضائع والعمليات المالية إلى رؤى واضحة.",
    icon: "00fcd.svg",
  },
  users: {
    title: "المستخدمون والأدوار",
    subtitle: "إدارة الحسابات والصلاحيات والوصول إلى المنصة.",
    icon: "00bd8.svg",
    stats: [
      ["حسابات نشطة", "52 حسابًا"],
      ["طلبات انضمام", "4 طلبات"],
      ["أدوار الإدارة", "3 أدوار"],
    ],
    section: "حسابات المنصة",
    action: "＋ إضافة مستخدم",
    tabs: ["الكل (56)", "الإدارة (6)", "التجار (32)", "المجارش (18)"],
    headers: ["المستخدم", "البريد الإلكتروني", "الصلاحية", "آخر نشاط", "الحالة", "الإجراء"],
    rows: [
      ["سامر الأحمد", "owner@allaf.plus", "مالك المشروع", "منذ 5 دقائق", "نشط", "تعديل · حذف"],
      ["أحمد محمود", "office@allaf.plus", "مدير المكتب", "الآن", "نشط", "تعديل · حذف"],
      ["رنا خالد", "finance@allaf.plus", "المدير المالي", "منذ ساعة", "نشط", "تعديل · حذف"],
      ["مؤسسة الخير", "khair@example.com", "تاجر", "منذ ساعتين", "نشط", "تعديل · حذف"],
      ["مجرشة البركة", "baraka@example.com", "مجرشة", "لم يسجّل الدخول", "بانتظار التفعيل", "تعديل · حذف"],
    ],
    note: "مالك المشروع: جميع الصلاحيات · مدير المكتب: العمليات اليومية · المدير المالي: الحسابات والتسويات.",
  },
};

const nav = Object.entries(pages) as [PageKey, (typeof pages)[PageKey]][];

function Sidebar({
  active,
  onNavigate,
  open,
  close,
}: {
  active: PageKey;
  onNavigate: (page: PageKey) => void;
  open: boolean;
  close: () => void;
}) {
  return (
    <>
      {open && <button className="backdrop" onClick={close} aria-label="إغلاق القائمة" />}
      <aside className={`sidebar ${open ? "sidebar-open" : ""}`}>
        <button className="brand" onClick={() => onNavigate("dashboard")}>
          <strong>علاف <span>+</span></strong>
          <small>حلقة وصل، وتجارة أوثق</small>
        </button>
        <div className="space-label">مساحة الإدارة <span>◇</span></div>
        <nav>
          {nav.map(([key, page]) => (
            <button
              key={key}
              className={active === key ? "active" : ""}
              onClick={() => {
                onNavigate(key);
                close();
              }}
            >
              <img src={`${assets}/${page.icon}`} alt="" />
              <span>{page.title}</span>
            </button>
          ))}
        </nav>
        <div className="sidebar-help">
          <b>الإدارة معك في كل خطوة</b>
          <small>للاستفسار عن العمليات والتسويات</small>
          <button onClick={() => alert("سيتم التواصل معك قريبًا")}>مركز المساعدة</button>
          <span>تسجيل الخروج　↪</span>
        </div>
      </aside>
    </>
  );
}

function Topbar({ title, toggleMenu }: { title: string; toggleMenu: () => void }) {
  return (
    <header className="topbar">
      <button className="mobile-menu" onClick={toggleMenu} aria-label="فتح القائمة">☰</button>
      <button className="account">
        <img src={`${assets}/5f27d.svg`} alt="" />
        <span><b>أحمد • مدير المكتب</b><small>مساحة الإدارة</small></span>
        <span>⌄</span>
      </button>
      <button className="bell"><img src={`${assets}/0837f.svg`} alt="التنبيهات" /></button>
      <label className="global-search">
        <input placeholder="ابحث عن شحنة، طلب، أو حركة مالية..." />
        <img src={`${assets}/3e7a0.svg`} alt="" />
      </label>
      <p>الرئيسية　/　{title}</p>
    </header>
  );
}

function PageHeading({ page }: { page: (typeof pages)[PageKey] }) {
  return (
    <div className="page-heading">
      <h1>{page.title}</h1>
      <p>{page.subtitle}</p>
    </div>
  );
}

function StatCards({ stats }: { stats: [string, string][] }) {
  return (
    <div className="stats">
      {stats.map(([label, value]) => (
        <div className="stat" key={label}><span>{label}</span><strong>{value}</strong></div>
      ))}
    </div>
  );
}

function Status({ children }: { children: string }) {
  const danger = children.includes("مرفوض") || children.includes("موقوف");
  const warning = children.includes("مراجعة") || children.includes("انتظار") || children.includes("معلّقة");
  const moving = children.includes("النقل") || children.includes("جاهزة");
  return <span className={`status ${danger ? "danger" : warning ? "warning" : moving ? "moving" : ""}`}>{children}</span>;
}

function DataPage({ pageKey, notify }: { pageKey: PageKey; notify: (message: string) => void }) {
  const page = pages[pageKey];
  const [tab, setTab] = useState(page.tabs?.[0] ?? "");
  const [query, setQuery] = useState("");
  const rows = useMemo(
    () => page.rows?.filter((row) => row.join(" ").toLowerCase().includes(query.toLowerCase())) ?? [],
    [page.rows, query],
  );
  return (
    <>
      <PageHeading page={page} />
      <StatCards stats={page.stats!} />
      <section className="panel table-panel">
        <div className="panel-title">
          <h2>{page.section}</h2>
          <button className="primary" onClick={() => notify(`تم تنفيذ: ${page.action}`)}>{page.action}</button>
        </div>
        <div className="tabs">
          {page.tabs?.map((item) => <button key={item} onClick={() => setTab(item)} className={tab === item ? "selected" : ""}>{item}</button>)}
        </div>
        <div className="filters">
          <label><img src={`${assets}/3e7a0.svg`} alt="" /><input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="بحث بالرقم أو الاسم..." /></label>
          <select><option>جميع الأصناف</option><option>شعير</option><option>ذرة صفراء</option></select>
          <select><option>نوفمبر 2026</option><option>أكتوبر 2026</option></select>
          <button onClick={() => notify("تم تطبيق الفلاتر")}>تطبيق الفلاتر</button>
        </div>
        <div className="table-wrap">
          <table>
            <thead><tr>{page.headers?.map((header) => <th key={header}>{header}</th>)}</tr></thead>
            <tbody>
              {rows.map((row, index) => (
                <tr key={`${row[0]}-${index}`}>
                  {row.map((cell, cellIndex) => (
                    <td key={cellIndex}>
                      {cellIndex === 0 ? <b>{cell}</b> : cellIndex === 4 ? <Status>{cell}</Status> : cellIndex === 5 ? <button className="link" onClick={() => notify(cell)}>{cell}</button> : cell}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
          {!rows.length && <div className="empty">لا توجد نتائج مطابقة</div>}
        </div>
        <div className="pagination"><small>عرض 5 نتائج</small><div><button>السابق →</button><button>1</button><button>← التالي</button></div></div>
      </section>
      <div className="note">{page.note}</div>
    </>
  );
}

function Dashboard({ navigate }: { navigate: (page: PageKey) => void }) {
  const bars = [48, 63, 55, 76, 68, 94, 83];
  return (
    <>
      <PageHeading page={pages.dashboard} />
      <section className="welcome">
        <div><small>الأحد، 22 نوفمبر 2026</small><h2>صباح الخير، أحمد</h2><p>حركة السوق نشطة، راجع طلبات اليوم والشحنات المعلقة.</p></div>
        <button onClick={() => navigate("shipments")}>مراجعة الشحنات ←</button>
      </section>
      <img className="dashboard-banner" src={`${assets}/d656a.png`} alt="عن مرابيع، نزرع الثقة لنمو معًا" />
      <div className="dashboard-stats">
        {[
          ["شحنات معلّقة", "12", "shipments"],
          ["طلبات نشطة", "28", "orders"],
          ["السيولة المتاحة", "84,250 $", "ledger"],
          ["عمولات الشهر", "3,180 $", "settlements"],
        ].map(([label, value, target]) => <button key={label} onClick={() => navigate(target as PageKey)}><span>{label}</span><strong>{value}</strong><small>↑ تحسن عن الأسبوع السابق</small></button>)}
      </div>
      <div className="dashboard-grid">
        <section className="panel chart-card">
          <div><h2>حركة التداول الأسبوعية</h2><strong>142,600 $</strong><small>↑ 12.4% عن الأسبوع السابق</small></div>
          <div className="bars">{bars.map((bar, i) => <span key={i}><i style={{ height: `${bar}%` }} className={i === 5 ? "peak" : ""} /><small>{["السبت", "الجمعة", "الخميس", "الأربعاء", "الثلاثاء", "الاثنين", "الأحد"][i]}</small></span>)}</div>
        </section>
        <section className="panel follow">
          <h2>يتطلب متابعتك</h2>
          {["12 شحنة بانتظار المراجعة", "5 تسويات مستحقة اليوم", "8 شحنات على الطريق"].map((item) => <button key={item} onClick={() => navigate(item.includes("تسويات") ? "settlements" : "shipments")}>{item}<small>عرض التفاصيل والمتابعة</small></button>)}
        </section>
      </div>
      <section className="panel latest">
        <div className="panel-title"><h2>أحدث الشحنات</h2><button className="link" onClick={() => navigate("shipments")}>عرض الكل ←</button></div>
        <table><thead><tr><th>رقم الشحنة</th><th>الصنف</th><th>الكمية</th><th>الموقع</th><th>الحالة</th><th>الإجراء</th></tr></thead>
          <tbody>{pages.shipments.rows?.slice(0, 3).map((r) => <tr key={r[0]}>{r.map((c, i) => <td key={i}>{i === 4 ? <Status>{c}</Status> : c}</td>)}</tr>)}</tbody>
        </table>
      </section>
      <img className="about-banner" src={`${assets}/b9006.png`} alt="عن علاف وإدارتها" />
    </>
  );
}

function Prices({ notify }: { notify: (message: string) => void }) {
  const rows = [
    ["شعير", "أولى", "315 $", "▲ +8 $"],
    ["ذرة صفراء", "ثانية", "310 $", "▼ -2 $"],
    ["كسبة صويا", "ثالثة", "315 $", "▲ +8 $"],
    ["نخالة", "أولى", "302 $", "▲ +2 $"],
  ];
  return (
    <>
      <PageHeading page={pages.prices} />
      <div className="note pricing-note">● أسعار معتمدة ليوم الأحد، 22 نوفمبر 2026 <span>آخر تحديث 09:20 ص</span></div>
      <div className="price-layout">
        <section className="panel price-table"><h2>نشرة أسعار الجملة</h2><small>طن / USD</small><table><thead><tr><th>المادة</th><th>الدرجة</th><th>السعر الحالي</th><th>التغيّر</th><th>الإجراء</th></tr></thead>
          <tbody>{rows.map((r) => <tr key={r[0]}>{r.map((c, i) => <td key={i}>{c}</td>)}<td><button className="link" onClick={() => notify("فتح تعديل السعر")}>تعديل ←</button></td></tr>)}</tbody>
        </table></section>
        <section className="panel price-form"><h2>اعتماد سعر جديد</h2><label>المادة<select><option>شعير</option><option>ذرة صفراء</option></select></label><label>الدرجة<select><option>أولى</option><option>ثانية</option></select></label><label>السعر / طن بالدولار<input defaultValue="315" /></label><label>ملاحظة التحديث<input defaultValue="تحديث بحسب السوق الصباحي" /></label><button className="primary" onClick={() => notify("تم اعتماد السعر ونشره")}>اعتماد ونشر السعر</button></section>
      </div>
      <section className="panel audit"><h2>آخر اعتماد للسعر</h2><p>أحمد محمد · مدير المكتب　|　شعير درجة أولى من 307 $ إلى 315 $　|　اليوم 09:20 ص</p></section>
      <section className="panel market"><h2>بورصة الأعلاف السورية – الصورة المرفقة</h2><p>للمرجع البصري فقط؛ أسعار العلاف المعتمدة في هذه المنصة هي المرجع التشغيلي.</p><img src={`${assets}/71605.png`} alt="بورصة الأعلاف التجارية السورية" /></section>
    </>
  );
}

function Reports({ notify }: { notify: (message: string) => void }) {
  return (
    <>
      <PageHeading page={pages.reports} />
      <section className="panel report-range"><span>نطاق التقرير　 <b>1 نوفمبر — 22 نوفمبر 2026　⌄</b></span><div><button onClick={() => notify("تم تجهيز CSV")}>تصدير CSV ↓</button><button className="primary" onClick={() => notify("تم تجهيز PDF")}>تصدير PDF ↓</button></div></section>
      <div className="report-stats"><StatCards stats={[["إجمالي المبيعات", "159,000 $"], ["صافي العمولات", "3,180 $"], ["حركة البضائع", "1,240 طن"], ["متوسط سعر الطن", "315 $"]]} /></div>
      <div className="reports-grid">
        <section className="panel material"><h2>المبيعات حسب المادة</h2>{[["شعير", 100, "63,000 $"], ["ذرة صفراء", 75, "46,500 $"], ["كسبة صويا", 50, "31,500 $"], ["نخالة", 30, "18,000 $"]].map(([n,w,v]) => <div key={n}><span>{n}</span><i><b style={{ width: `${w}%` }} /></i><strong>{v}</strong></div>)}</section>
        <section className="panel shipment-status"><h2>توزيع حالات الشحنات</h2>{[["مكتملة", "38 شحنة", "done"], ["في النقل", "8 شحنات", "move"], ["بانتظار الاعتماد", "12 شحنة", "wait"], ["مرفوضة", "6 شحنات", "reject"]].map(([n,v,c]) => <div key={n}><span>{n}</span><small>{v}</small><i className={c} /></div>)}</section>
      </div>
      <section className="panel downloads"><h2>تقارير جاهزة للتنزيل</h2>{[["التقرير المالي", "المبيعات، العمولات، المدفوعات، وأرصدة الحسابات."], ["التقرير التشغيلي", "الشحنات والطلبات وحالات التسليم والاستلام."], ["تقرير حركة البضائع", "الكميات الواردة والمباعة حسب الصنف والمحافظة."]].map(([t,d]) => <div key={t}><span><b>{t}</b><small>{d}</small></span><button onClick={() => notify(`تنزيل ${t}`)}>تنزيل التقرير ↓</button></div>)}</section>
    </>
  );
}

export default function App() {
  const [pageKey, setPageKey] = useState<PageKey>("dashboard");
  const [menu, setMenu] = useState(false);
  const [toast, setToast] = useState("");
  const navigate = (key: PageKey) => {
    setPageKey(key);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };
  const notify = (message: string) => {
    setToast(message);
    window.setTimeout(() => setToast(""), 2200);
  };
  const page = pages[pageKey];
  return (
    <div className="app" dir="rtl">
      <Sidebar active={pageKey} onNavigate={navigate} open={menu} close={() => setMenu(false)} />
      <div className="workspace">
        <Topbar title={page.title} toggleMenu={() => setMenu(true)} />
        <main>
          {pageKey === "dashboard" ? <Dashboard navigate={navigate} /> : pageKey === "prices" ? <Prices notify={notify} /> : pageKey === "reports" ? <Reports notify={notify} /> : <DataPage key={pageKey} pageKey={pageKey} notify={notify} />}
          <footer><span>كل العمليات تتم عبر الإدارة · العملة USD</span><span>علاف + © 2026 · بيانات توضيحية</span></footer>
        </main>
      </div>
      {toast && <div className="toast">{toast}</div>}
    </div>
  );
}
