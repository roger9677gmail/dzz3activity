import { redirect } from 'next/navigation';
import { getActiveSession } from '@/lib/auth';
import AdminSidebar from '@/components/layout/AdminSidebar';

export default async function AdminLayout({ children }) {
  const session = await getActiveSession();
  if (!session) redirect('/login?disabled=1');
  if (!session.is_admin) redirect('/events');

  return (
    <div className="min-h-screen bg-temple-cream pb-20 md:flex md:pb-0">
      <AdminSidebar permissions={session.permissions || []} />
      <main className="min-h-screen flex-1 bg-temple-cream">{children}</main>
    </div>
  );
}
