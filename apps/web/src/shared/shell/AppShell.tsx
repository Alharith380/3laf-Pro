"use client";

import { useEffect, useState, type FormEvent, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { BRAND_NAME } from "../lib/brand";
import { clearSession } from "../lib/session";
import { BackgroundLayer } from "../ui/BackgroundLayer";
import { Brand, BrandMark } from "../ui/Brand";
import { Icon } from "../ui/Icon";
import { PageTransition } from "../ui/PageTransition";
import type { NavMeta } from "./navigation";
import styles from "./AppShell.module.css";

export type ShellUser = { fullName?: string; role?: string; status?: string } | null;

export function AppShell<K extends string>({
  items,
  activeKey,
  user,
  brandSubtitle,
  spaceLabel,
  breadcrumbRoot,
  breadcrumbSeparator = " / ",
  breadcrumbTitle,
  heading,
  footer,
  children,
  onNavigate,
  onLogout,
  onSearch,
  searchPlaceholder,
  notificationsHref,
  onHelp,
  showHelp = false,
}: {
  items: Array<NavMeta<K>>;
  activeKey: K;
  user: ShellUser;
  brandSubtitle: string;
  spaceLabel: string;
  breadcrumbRoot: string;
  breadcrumbSeparator?: string;
  /** Overrides the active nav label for pages that live outside the sidebar. */
  breadcrumbTitle?: string;
  heading?: { title: string; subtitle?: string };
  footer?: ReactNode;
  children: ReactNode;
  onNavigate?: (item: NavMeta<K>) => void;
  onLogout?: () => void;
  onSearch?: (query: string) => void;
  searchPlaceholder?: string;
  notificationsHref?: string;
  onHelp?: () => void;
  showHelp?: boolean;
}) {
  const router = useRouter();
  const [menuOpen, setMenuOpen] = useState(false);
  const [collapsed, setCollapsed] = useState(false);
  const [rail, setRail] = useState(false);
  const [narrow, setNarrow] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const [hidden, setHidden] = useState(false);
  const [query, setQuery] = useState("");
  const active = items.find((item) => item.key === activeKey) ?? items[0];

  // Cache is read after mount so SSR and the first client render stay identical.
  useEffect(() => {
    setCollapsed(window.localStorage.getItem("shell_sidebar_collapsed") === "1");
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setMenuOpen(false);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  // 821–1100px: the sidebar becomes an icon rail (presentational only).
  useEffect(() => {
    const media = window.matchMedia("(min-width: 821px) and (max-width: 1100px)");
    const narrowMedia = window.matchMedia("(max-width: 820px)");
    const apply = () => {
      setRail(media.matches);
      setNarrow(narrowMedia.matches);
    };
    apply();
    media.addEventListener("change", apply);
    narrowMedia.addEventListener("change", apply);
    return () => {
      media.removeEventListener("change", apply);
      narrowMedia.removeEventListener("change", apply);
    };
  }, []);

  // One passive, rAF-throttled scroll listener drives topbar/bottom-nav state.
  useEffect(() => {
    let frame = 0;
    let lastY = window.scrollY;
    const update = () => {
      frame = 0;
      const y = window.scrollY;
      const delta = y - lastY;
      setScrolled(y > 8);
      if (Math.abs(delta) >= 6) {
        const nearEdge = y < 90 || y + window.innerHeight >= document.documentElement.scrollHeight - 4;
        const inDialog = Boolean(document.querySelector('[role="dialog"]'));
        setHidden(!nearEdge && !inDialog && delta > 0);
        lastY = y;
      }
    };
    const onScroll = () => {
      if (!frame) frame = window.requestAnimationFrame(update);
    };
    const onFocusIn = () => setHidden(false);
    window.addEventListener("scroll", onScroll, { passive: true });
    document.addEventListener("focusin", onFocusIn);
    update();
    return () => {
      window.removeEventListener("scroll", onScroll);
      document.removeEventListener("focusin", onFocusIn);
      if (frame) window.cancelAnimationFrame(frame);
    };
  }, []);

  /** Mobile: close the drawer. Desktop: collapse the sidebar to an icon rail. */
  function toggleSidebar() {
    if (window.matchMedia("(max-width: 820px)").matches) setMenuOpen((open) => !open);
    else setCollapsed((value) => {
      window.localStorage.setItem("shell_sidebar_collapsed", value ? "0" : "1");
      return !value;
    });
  }

  function navigate(item: NavMeta<K>) {
    setMenuOpen(false);
    if (onNavigate) onNavigate(item);
    else router.push(item.href);
  }

  function logout() {
    if (onLogout) onLogout();
    else {
      clearSession();
      router.replace("/login");
    }
  }

  function submitSearch(event: FormEvent) {
    event.preventDefault();
    onSearch?.(query.trim());
  }

  /** Bottom nav: up to 4 items, plus "More" when the role has more pages. */
  const moreExists = items.length > 4;
  const navItems = (() => {
    if (!moreExists) return items;
    const first = items.slice(0, 4);
    if (first.some((item) => item.key === activeKey)) return first;
    const current = items.find((item) => item.key === activeKey);
    return current ? [...items.slice(0, 3), current] : first;
  })();

  const railMode = (collapsed || rail) && !narrow;

  return (
    <div className={styles.shell} dir="rtl">
      <BackgroundLayer />
      {menuOpen && (
        <button
          type="button"
          className={styles.backdrop}
          onClick={() => setMenuOpen(false)}
          aria-label="إغلاق القائمة الجانبية"
        />
      )}
      <aside
        id="app-sidebar"
        className={`${styles.sidebar} ${menuOpen ? styles.sidebarOpen : ""} ${railMode ? styles.sidebarCollapsed : ""}`}
        aria-label={spaceLabel}
      >
        <div className={styles.sidebarTop}>
          <button type="button" className={styles.brandButton} onClick={() => navigate(items[0])}>
            {railMode ? <BrandMark size={40} /> : <Brand compact dark subtitle={brandSubtitle} />}
          </button>
          {!railMode && (
            <button
              type="button"
              className={styles.sidebarToggle}
              onClick={toggleSidebar}
              aria-label={collapsed ? "فتح القائمة" : "إغلاق القائمة"}
              aria-expanded={!collapsed}
              aria-controls="app-sidebar"
              title={collapsed ? "فتح القائمة" : "إغلاق القائمة"}
            >
              <Icon name={collapsed ? "menu" : "close"} size={18} />
            </button>
          )}
        </div>
        <div className={styles.spaceLabel}>
          <span>{spaceLabel}</span>
          <Icon name="chevronDown" size={14} />
        </div>
        <nav className={styles.nav}>
          {items.map((item) => (
            <button
              key={item.key}
              type="button"
              className={`${styles.navButton} ${item.key === activeKey ? styles.active : ""}`}
              aria-current={item.key === activeKey ? "page" : undefined}
              title={railMode ? item.title : undefined}
              onClick={() => navigate(item)}
            >
              <Icon name={item.icon} size={19} />
              <span>{item.title}</span>
            </button>
          ))}
        </nav>
        <div className={styles.sidebarHelp}>
          <b>{BRAND_NAME} معك في كل خطوة</b>
          <small>للاستفسار عن العمليات والتسويات</small>
          {showHelp && (
            <button type="button" onClick={() => { onHelp?.(); setMenuOpen(false); }}>
              مركز المساعدة
            </button>
          )}
          <button type="button" className={styles.logout} onClick={logout}>
            تسجيل الخروج
            <Icon name="logout" size={15} />
          </button>
        </div>
      </aside>

      <div className={`${styles.workspace} ${railMode ? styles.workspaceCollapsed : ""}`}>
        <header
          className={[
            styles.topbar,
            scrolled ? styles.topbarScrolled : "",
            hidden ? styles.topbarHidden : "",
          ].join(" ")}
        >
          <span className={styles.mobileMark}>
            <BrandMark size={32} />
          </span>
          <button
            type="button"
            className={`${styles.iconButton} ${styles.menuButton}`}
            onClick={toggleSidebar}
            aria-label={menuOpen ? "إغلاق القائمة الجانبية" : "فتح القائمة الجانبية"}
            aria-expanded={menuOpen}
            aria-controls="app-sidebar"
          >
            <Icon name={menuOpen ? "close" : "menu"} size={22} />
          </button>

          <p className={styles.breadcrumb}>
            {breadcrumbRoot}{breadcrumbSeparator}<b>{breadcrumbTitle ?? active?.title}</b>
          </p>

          {onSearch && (
            <form className={styles.search} onSubmit={submitSearch} role="search">
              <input
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder={searchPlaceholder}
                aria-label="بحث"
              />
              <Icon name="search" size={17} />
            </form>
          )}

          {notificationsHref && (
            <button
              type="button"
              className={`${styles.iconButton} ${styles.notificationDot}`}
              onClick={() => router.push(notificationsHref)}
              aria-label="الإشعارات"
            >
              <Icon name="bell" size={22} />
            </button>
          )}

          <button type="button" className={styles.accountButton} onClick={() => router.push("/account")}>
            <span className={styles.avatar}><Icon name="user" size={18} /></span>
            <span className={styles.accountText}>
              <b>{user?.fullName ?? "حسابك"} {user?.role ? `• ${user.role}` : ""}</b>
              <small>{spaceLabel}</small>
            </span>
            <Icon name="chevronDown" size={15} />
          </button>
        </header>

        <main className={styles.main}>
          {heading && (
            <div className={styles.heading}>
              <h1>{heading.title}</h1>
              {heading.subtitle && <p>{heading.subtitle}</p>}
            </div>
          )}
          <PageTransition>{children}</PageTransition>
          {footer && <footer className={styles.footer}>{footer}</footer>}
        </main>
      </div>

      <nav className={`${styles.bottomNav} ${hidden ? styles.bottomNavHidden : ""}`} aria-label="التنقل السريع">
        {navItems.map((item) => (
          <button
            key={item.key}
            type="button"
            className={`${styles.bottomItem} ${item.key === activeKey ? styles.bottomActive : ""}`}
            aria-current={item.key === activeKey ? "page" : undefined}
            title={item.title}
            onClick={() => navigate(item)}
          >
            <Icon name={item.icon} size={20} />
            <span>{item.title}</span>
          </button>
        ))}
        {moreExists && (
          <button
            type="button"
            className={styles.bottomItem}
            onClick={() => setMenuOpen(true)}
            aria-expanded={menuOpen}
            aria-controls="app-sidebar"
            title="المزيد من الصفحات"
          >
            <Icon name="menu" size={20} />
            <span>المزيد</span>
          </button>
        )}
      </nav>
    </div>
  );
}
