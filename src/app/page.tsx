'use client';

import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '@/lib/db';
import Link from 'next/link';
import { PlusCircle, FileText, Trash2, Clock, CheckCircle } from 'lucide-react';

export default function Home() {
  const ocorrencias = useLiveQuery(() => db.ocorrencias.orderBy('timestamp').reverse().toArray());

  const handlePurge = async () => {
    if (confirm("Tem certeza que deseja apagar todas as ocorrências locais? Isso NÃO pode ser desfeito.")) {
      await db.purgeAll();
    }
  };

  const handleRemove = async (id?: number) => {
    if (!id) return;
    if (confirm("Apagar esta ocorrência local?")) {
      await db.ocorrencias.delete(id);
    }
  };

  return (
    <main className="p-4 max-w-lg mx-auto bg-brand-light min-h-screen">
      <header className="flex items-center justify-between py-6 border-b-2 border-brand-dark mb-8">
        <h1 className="text-2xl font-black uppercase tracking-widest text-brand-dark">
          Policial Digital
        </h1>
        <button
          onClick={handlePurge}
          className="text-brand-light p-2 rounded-none bg-brand-accent hover:opacity-90 transition-all uppercase text-xs font-bold"
          title="Limpar todos os dados locais"
        >
          <Trash2 size={20} />
        </button>
      </header>

      <div className="space-y-4">
        <Link
          href="/nova"
          className="flex items-center justify-center gap-3 w-full py-5 rounded-none font-bold bg-brand-base hover:bg-brand-dark text-brand-light transition-all uppercase tracking-wider"
        >
          <PlusCircle size={24} />
          <span>Nova Ocorrência</span>
        </Link>
      </div>

      <div className="mt-12">
        <h2 className="text-xs font-black text-brand-dark uppercase tracking-widest mb-6 border-l-4 border-brand-accent pl-2">
          Registros Locais
        </h2>

        {!ocorrencias && <p className="text-brand-dark/50 text-center py-8 font-medium">Carregando...</p>}
        {ocorrencias?.length === 0 && (
          <div className="text-center py-16 bg-white border-2 border-brand-base rounded-none">
            <FileText className="mx-auto text-brand-base mb-4" size={48} />
            <p className="text-brand-dark font-bold uppercase text-sm">Nenhum registro encontrado</p>
          </div>
        )}

        <ul className="space-y-4">
          {ocorrencias?.map(oc => (
            <li key={oc.id} className="bg-white border-2 border-brand-base p-5 flex flex-col gap-4 hover:border-brand-dark transition-colors">
              <div className="flex justify-between items-start">
                <div className="flex-1">
                  <h3 className="font-bold text-brand-black uppercase text-sm tracking-tight leading-tight">
                    {oc.dadosBrutos?.natureza || 'Natureza não informada'}
                  </h3>
                  <div className="flex items-center gap-2 mt-2">
                    <Clock size={12} className="text-brand-dark" />
                    <p className="text-[10px] font-bold text-brand-dark/70 uppercase tracking-tighter">
                      {new Date(oc.timestamp).toLocaleString('pt-BR')}
                    </p>
                  </div>
                </div>
                <div className="flex flex-col items-end gap-2">
                  {oc.status === 'concluido' ? (
                    <span className="bg-green-100 text-green-700 text-[10px] font-black px-2 py-0.5 uppercase">Concluído</span>
                  ) : oc.status === 'processando' ? (
                    <span className="bg-yellow-100 text-yellow-700 text-[10px] font-black px-2 py-0.5 uppercase animate-pulse">Processando</span>
                  ) : (
                    <span className="bg-brand-light text-brand-dark text-[10px] font-black px-2 py-0.5 uppercase border border-brand-dark">Rascunho</span>
                  )}
                </div>
              </div>
              <div className="flex justify-between items-center pt-4 border-t border-brand-light">
                <Link
                  href={`/nova?id=${oc.id}`}
                  className="bg-brand-dark text-brand-light px-4 py-2 text-xs font-black uppercase tracking-widest hover:bg-brand-black transition-colors"
                >
                  {oc.status === 'concluido' ? 'Ver histórico' : 'Retomar'}
                </Link>
                <button
                  onClick={() => handleRemove(oc.id)}
                  className="text-brand-accent hover:underline text-[10px] font-black uppercase tracking-widest"
                >
                  Excluir
                </button>
              </div>
            </li>
          ))}
        </ul>
      </div>
    </main>
  );
}
