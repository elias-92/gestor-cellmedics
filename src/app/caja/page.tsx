import { Suspense } from 'react';
import { createClient } from '@/lib/supabase/server';
import type { MovimientoCaja } from '@/types/database';
import { CajaClient } from '@/components/caja/CajaClient';
import { connection } from 'next/server';

async function CajaLoader() {
  await connection();
  const supabase = await createClient();

  const thirtyDaysAgo = new Date();
  thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);

  const { data: movimientos } = await supabase
    .from('movimientos_caja')
    .select('*')
    .gte('fecha', thirtyDaysAgo.toISOString())
    .order('fecha', { ascending: false })
    .limit(300);

  return <CajaClient movimientos={(movimientos as MovimientoCaja[]) || []} />;
}

export default function CajaPage() {
  return (
    <Suspense
      fallback={
        <div className="max-w-7xl mx-auto p-6 text-sm text-slate-500">
          Cargando caja diaria...
        </div>
      }
    >
      <CajaLoader />
    </Suspense>
  );
}