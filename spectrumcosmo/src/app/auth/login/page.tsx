import { redirect } from 'next/navigation';

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ redirect?: string; next?: string }>;
}) {
  const params = await searchParams;
  const target = params.redirect || params.next;
  if (target && target.startsWith('/') && !target.startsWith('//')) {
    redirect(`/auth?redirect=${encodeURIComponent(target)}`);
  }
  redirect('/auth');
}
