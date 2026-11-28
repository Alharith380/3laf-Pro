import { AdminApp } from "../../features/admin";

export default function AdminLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <>
      <AdminApp />
      {children}
    </>
  );
}
