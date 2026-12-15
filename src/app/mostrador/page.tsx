import { Suspense } from 'react';
import { createClient } from '@/lib/supabase/server';
import type { Configuracion, Producto } from '@/types/database';
import { MostradorClient } from '@/components/mostrador/MostradorClient';
import { connection } from 'next/server';

async function MostradorLoader() {
    await connection()
  const supabase = await createClient();

  const [{ data: products }, { data: config }] = await Promise.all([
    supabase
      .from('productos')
      .select('*')
      .eq('activo', true)
      .order('categoria', { ascending: true })
      .order('nombre', { ascending: true }),
    supabase.from('configuracion').select('*').eq('id', 1).single(),
  ]);

  return (
    <MostradorClient
      products={(products as Producto[]) || []}
      config={config as Configuracion}
    />
  );
}

export default function MostradorPage() {
  return (
    <Suspense
      fallback={
        <div className="max-w-7xl mx-auto p-6 text-sm text-slate-500">
          Cargando inventario de mostrador...
        </div>
      }
    >
      <MostradorLoader />
    </Suspense>
  );
}