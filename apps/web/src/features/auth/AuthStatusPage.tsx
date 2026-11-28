"use client";

import { useRouter } from "next/navigation";
import { BRAND_NAME } from "../../shared/lib/brand";
import { clearSession } from "./session";
import { AuthShell } from "./AuthShell";
import { Button } from "../../shared/ui/Button";
import { Alert } from "../../shared/ui/Alert";
import styles from "./AuthForms.module.css";

export type AuthStatus = "PENDING" | "FROZEN";

const CONTENT: Record<AuthStatus, { title: string; subtitle: string; tone: "info" | "warning"; alertTitle: string; alert: string; note: string }> = {
  PENDING: {
    title: "طلبك قيد المراجعة",
    subtitle: "تم استلام طلب انضمامك وهو بانتظار موافقة مدير المكتب.",
    tone: "info",
    alertTitle: "ماذا يحدث الآن؟",
    alert: "يراجع مدير المكتب بيانات الهوية، وسيصلك إشعار داخل المنصة فور اتخاذ القرار. لا حاجة لإرسال طلب جديد.",
    note: "بعد الموافقة يمكنك تسجيل الدخول مباشرة إلى مساحتك.",
  },
  FROZEN: {
    title: "حسابك مجمّد",
    subtitle: "يُطلب التواصل مع الإدارة لإعادة تفعيل الحساب.",
    tone: "warning",
    alertTitle: "لماذا يحدث هذا؟",
    alert: "يُجمَّد الحساب بقرار من الإدارة — مثلاً لتأخر في السداد أو لمراجعة بيانات. لا يمكن الدخول للمساحة حتى يُعاد التفعيل.",
    note: "راجع الإدارة المختصة لمعرفة السبب وخطوات إعادة التفعيل.",
  },
};

export function AuthStatusPage({ status }: { status: AuthStatus }) {
  const router = useRouter();
  const content = CONTENT[status];
  return (
    <AuthShell
      title={content.title}
      subtitle={content.subtitle}
      asideTitle={status === "PENDING" ? "خطوة واحدة تفصلك عن البداية" : "الوصول محمي بقرار إداري"}
      asideText={status === "PENDING"
        ? "نراجع بياناتك بدقة كي تبقى الصفقات والمسارات المالية موثوقة لكل الأطراف."
        : "تجميد الحساب إجراء وقائي مؤقت لحماية الحقوق وضبط الالتزامات."}
      footer={<span>{BRAND_NAME} © 2026</span>}
    >
      <Alert tone={content.tone} title={content.alertTitle}>{content.alert}</Alert>
      <div className={styles.success}>
        <h3>{content.note}</h3>
      </div>
      <Button fullWidth size="lg" onClick={() => { clearSession(); router.replace("/login"); }}>العودة إلى تسجيل الدخول</Button>
    </AuthShell>
  );
}
