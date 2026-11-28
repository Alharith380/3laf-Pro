import type { ReactNode } from "react";
import { Brand } from "../../shared/ui/Brand";
import { Icon } from "../../shared/ui/Icon";
import { MaterialIcon, type MaterialKind } from "../../shared/ui/MaterialIcon";
import styles from "./AuthShell.module.css";

const ORBIT_TILES: MaterialKind[] = ["corn", "barley", "bran", "soy"];
const TILE_POSITION = [styles.t1, styles.t2, styles.t3, styles.t4];

/** Decorative art half: orbiting material tiles around the supplied full logo. */
function AuthArt() {
  return (
    <aside className={styles.art} aria-hidden="true">
      <svg className={styles.artWaves} viewBox="0 0 600 800" preserveAspectRatio="xMidYMid slice" focusable="false">
        <circle cx="-50" cy="30" r="190" fill="#AAB883" opacity=".16" />
        <circle cx="650" cy="790" r="215" fill="#CCBF9D" opacity=".22" />
        <g className={styles.drift}>
          <path d="M-60 596C110 556 300 636 470 596s250-30 350 12" fill="none" stroke="#CCBF9D" strokeWidth="1.2" opacity=".7" />
          <path d="M-60 664C130 626 310 702 480 664s240-26 340 14" fill="none" stroke="#CCBF9D" strokeWidth="1.2" opacity=".55" />
          <path d="M-60 732C110 696 320 768 490 732s230-22 330 16" fill="none" stroke="#CCBF9D" strokeWidth="1.2" opacity=".4" />
        </g>
      </svg>

      {[0, 1, 2, 3, 4].map((index) => (
        <span
          key={index}
          className={styles.speck}
          style={{
            insetInlineStart: `${14 + index * 17}%`,
            background: ["#DEAE48", "#467048", "#AAB883", "#DEAE48", "#467048"][index],
            animationDelay: `${index * 1.7}s`,
            animationDuration: `${9 + (index % 3) * 1.5}s`,
            width: 6 + (index % 3) * 1.5,
            height: 6 + (index % 3) * 1.5,
          }}
        />
      ))}

      <div className={styles.cluster}>
        <div className={styles.orbitArea} dir="ltr">
          <span className={styles.ring} />
          <span className={styles.orbit}>
            {ORBIT_TILES.map((kind, index) => (
              <span key={kind} className={`${styles.tile} ${TILE_POSITION[index]}`}>
                <span className={styles.counter}>
                  <MaterialIcon kind={kind} size={92} />
                </span>
              </span>
            ))}
          </span>
          <span className={styles.logoFloat}>
            <img src="/brand/logo-full.png" alt="" width={190} height={190} className={styles.logoFull} />
          </span>
        </div>

        <span className={styles.thread}>
          <span className={styles.threadLine} />
          {[0, 1, 2, 3, 4].map((node) => (
            <i key={node} className={node === 4 ? styles.nodeLast : styles.node} style={{ animationDelay: `${node * 0.3}s` }} />
          ))}
          <span className={styles.threadDot} />
        </span>
      </div>
    </aside>
  );
}

export function AuthShell({
  title,
  subtitle,
  children,
  footer,
  onBack,
  asideTitle,
  asideText,
  points,
}: {
  title: string;
  subtitle: string;
  children: ReactNode;
  footer?: ReactNode;
  onBack?: () => void;
  /** Optional explanatory copy (status screens). Login shows none. */
  asideTitle?: string;
  asideText?: string;
  points?: string[];
}) {
  return (
    <main className={styles.page}>
      <div className={styles.grid}>
        <AuthArt />
        <section className={styles.formSide} aria-label={title}>
          <svg className={styles.formWaves} viewBox="0 0 600 400" preserveAspectRatio="none" aria-hidden="true" focusable="false">
            <path d="M-20 330C120 300 260 356 400 330s220-24 320 6" fill="none" stroke="#CCBF9D" strokeWidth="1.2" opacity=".55" />
            <path d="M-20 372C140 344 280 396 420 372s210-20 300 8" fill="none" stroke="#CCBF9D" strokeWidth="1.2" opacity=".4" />
          </svg>

          <div className={styles.card}>
            <div className={styles.brand}>
              <Brand dark markSize={52} subtitle="" />
            </div>
            {onBack && <button type="button" className={styles.back} onClick={onBack}>← العودة</button>}
            <div className={styles.heading}>
              <h1>{title}</h1>
              <p>{subtitle}</p>
              <span className={styles.headingThread} aria-hidden="true" />
            </div>

            {(asideTitle || asideText || points) && (
              <div className={styles.note}>
                {asideTitle && <b>{asideTitle}</b>}
                {asideText && <p>{asideText}</p>}
                {points && points.length > 0 && (
                  <ul>
                    {points.map((point) => <li key={point}><Icon name="check" size={15} />{point}</li>)}
                  </ul>
                )}
              </div>
            )}

            {children}
          </div>
          {footer && <div className={styles.footer}>{footer}</div>}
        </section>
      </div>
    </main>
  );
}
