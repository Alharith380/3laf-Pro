# Web Application

Next.js administration and portal frontend.

## تشغيل التجربة المحلية

الوضع التجريبي مفعل افتراضياً داخل `apps/web/.env.local`:

```powershell
cd "C:\Users\DELL\Desktop\مجلد جديد (2)"
pnpm.cmd --filter @platform/web dev:demo
```

افتح `http://localhost:3000/login`.

حسابات التجربة وكلمة المرور الموحدة `123456`:

| الدور | رقم الهاتف |
|---|---|
| OWNER | 0911000001 |
| OFFICE_MANAGER | 0911000002 |
| FINANCE_MANAGER | 0911000003 |
| TRADER | 0911000004 |
| CRUSHER | 0911000005 |
| FARMER | 0911000006 |
| MILK_COLLECTOR | 0911000007 |

حسابات حالات الحساب الإضافية:

| الحالة | رقم الهاتف |
|---|---|
| PENDING | 0911000008 |
| FROZEN | 0911000009 |
| REJECTED | 0911000010 |

تعطيل البيانات التجريبية والاتصال بالباك:

```env
NEXT_PUBLIC_MOCK_API=0
NEXT_PUBLIC_API_URL=http://localhost:3001/api/v1
```
