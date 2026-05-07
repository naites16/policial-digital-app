/* eslint-disable @typescript-eslint/no-explicit-any */
/* eslint-disable @next/next/no-img-element */
'use client';

import { useState, useEffect, useRef, Suspense } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { db, Ocorrencia, Mensagem } from '@/lib/db';
import { Camera, Send, ArrowLeft, Trash2, Copy, Edit2, FileText } from 'lucide-react';
import Link from 'next/link';

const PERGUNTAS_INICIAIS = [
    "Qual o Local do Fato?",
    "Qual a provável natureza da ocorrência?",
    "Qual a síntese das informações preliminares?"
];

function NovaOcorrenciaForm() {
    const router = useRouter();
    const searchParams = useSearchParams();
    const idParam = searchParams.get('id');

    const [loading, setLoading] = useState(true);
    const [processing, setProcessing] = useState(false);

    // We start with an empty array. The effect will seed the first question if empty.
    const [ocorrencia, setOcorrencia] = useState<Partial<Ocorrencia>>({
        status: 'entrevista',
        mensagens: []
    });

    const [inputText, setInputText] = useState('');
    const [inputImages, setInputImages] = useState<string[]>([]);

    const messagesEndRef = useRef<HTMLDivElement>(null);
    const fileInputRef = useRef<HTMLInputElement>(null);

    // Auto-scroll to bottom of messages
    useEffect(() => {
        messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }, [ocorrencia.mensagens]);

    useEffect(() => {
        async function loadData() {
            if (idParam) {
                const id = parseInt(idParam, 10);
                const existing = await db.ocorrencias.get(id);
                if (existing) {
                    // Seed first question if still empty
                    if (!existing.mensagens || existing.mensagens.length === 0) {
                        existing.mensagens = [
                            { role: 'model', content: "Olá policial, vamos iniciar a coleta de dados da ocorrência.\n" + PERGUNTAS_INICIAIS[0] }
                        ];
                    }
                    setOcorrencia(existing);
                }
            } else {
                // Seed local explicitly
                setOcorrencia(prev => ({
                    ...prev,
                    mensagens: [
                        { role: 'model', content: "Olá policial, vamos iniciar a coleta de dados da ocorrência.\n" + PERGUNTAS_INICIAIS[0] }
                    ]
                }));
            }
            setLoading(false);
        }
        loadData();
    }, [idParam]);

    const handleSaveDraft = async (dataToSave: Partial<Ocorrencia>) => {
        const toSave = {
            ...dataToSave,
            timestamp: dataToSave.timestamp || Date.now(),
        } as Ocorrencia;

        if (toSave.id) {
            await db.ocorrencias.put(toSave);
            return toSave.id;
        } else {
            const id = await db.ocorrencias.add(toSave);
            setOcorrencia(prev => ({ ...prev, id }));
            router.replace(`/nova?id=${id}`);
            return id;
        }
    };

    const handleCaptureImage = (e: React.ChangeEvent<HTMLInputElement>) => {
        const files = e.target.files;
        if (!files) return;

        Array.from(files).forEach(file => {
            const reader = new FileReader();
            reader.onload = (ev) => {
                const base64 = ev.target?.result as string;
                setInputImages(prev => [...prev, base64]);
            };
            reader.readAsDataURL(file);
        });
    };

    const removeImage = (index: number) => {
        setInputImages(prev => {
            const newImg = [...prev];
            newImg.splice(index, 1);
            return newImg;
        });
    };

    const countUserReplies = (msgs: Mensagem[]) => {
        return msgs.filter(m => m.role === 'user').length;
    };

    const isEntrevistaConcluida = (msgs: Mensagem[]) => {
        const lastMsg = msgs[msgs.length - 1];
        return lastMsg?.role === 'model' && lastMsg.content.includes('[ENTREVISTA_CONCLUIDA]');
    };

    const sendMessage = async () => {
        if (!inputText.trim() && inputImages.length === 0) return;

        const userMsg: Mensagem = {
            role: 'user',
            content: inputText.trim(),
            imagensBase64: inputImages.length > 0 ? inputImages : undefined
        };

        const newMessages = [...(ocorrencia.mensagens || []), userMsg];

        // Reset input immediately for UX
        setInputText('');
        setInputImages([]);

        // Update local state and save draft
        const newData = { ...ocorrencia, mensagens: newMessages };
        setOcorrencia(newData);
        await handleSaveDraft(newData);

        const answeredCount = countUserReplies(newMessages);

        if (answeredCount < 3) {
            // Still in the initial fixed questions
            setTimeout(async () => {
                const nextMsg: Mensagem = {
                    role: 'model',
                    content: PERGUNTAS_INICIAIS[answeredCount]
                };
                const finalMsgs = [...newMessages, nextMsg];
                const updatedData = { ...newData, mensagens: finalMsgs };
                setOcorrencia(updatedData);
                await handleSaveDraft(updatedData);
            }, 500); // Small delay to feel natural
        } else {
            // Time to ask the LLM for the next question
            if (!navigator.onLine) {
                alert("Você está offline. O aplicativo precisa de conexão para gerar as próximas perguntas investigativas.");
                return;
            }

            setProcessing(true);
            try {
                // Fetch next question based on chat history
                const res = await fetch('/api/gemini/chat', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ mensagens: newMessages })
                });

                const data = await res.json();
                if (!data.success) throw new Error(data.error);

                const replyText = data.reply as string;

                const finishMsg: Mensagem = { role: 'model', content: replyText };
                const finalMsgs = [...newMessages, finishMsg];
                const updatedData = { ...newData, mensagens: finalMsgs };

                setOcorrencia(updatedData);
                await handleSaveDraft(updatedData);

            } catch (err: any) {
                console.error(err);
                alert('Erro ao processar: ' + err.message);
            } finally {
                setProcessing(false);
            }
        }
    };

    const handleRedigir = async () => {
        if (!navigator.onLine) {
            alert("Você está offline. O histórico só pode ser redigido quando houver conexão.");
            return;
        }

        setProcessing(true);
        try {
            const res = await fetch('/api/gemini/redigir', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ mensagens: ocorrencia.mensagens })
            });

            const data = await res.json();
            if (!data.success) throw new Error(data.error);

            // Update local db with conclusion
            const finalDoc = {
                ...ocorrencia,
                status: 'concluido' as const,
                historicoGerado: data.historico
            };

            await handleSaveDraft(finalDoc);
            setOcorrencia(finalDoc);

        } catch (err: any) {
            console.error(err);
            alert('Erro ao gerar histórico: ' + err.message);
        } finally {
            setProcessing(false);
        }
    };

    const handleCopyAndPurge = async () => {
        if (!ocorrencia.historicoGerado) return;
        try {
            await navigator.clipboard.writeText(ocorrencia.historicoGerado);
            if (ocorrencia.id) {
                await db.ocorrencias.delete(ocorrencia.id);
            }
            alert('Histórico copiado e dados apagados com sucesso!');
            router.push('/');
        } catch (err) {
            alert('Falha ao copiar. Selecione manualmente o texto.');
        }
    };

    if (loading) return <div className="p-4 text-center">Carregando...</div>;

    const concluded = ocorrencia.status === 'concluido';
    const hasInitialAnswers = countUserReplies(ocorrencia.mensagens || []) >= 3;
    const interviewFinished = isEntrevistaConcluida(ocorrencia.mensagens || []);

    return (
        <main className="flex flex-col h-[100dvh] max-w-lg mx-auto bg-brand-light font-sans">
            <header className="flex-shrink-0 flex justify-between items-center p-4 border-b-4 border-brand-dark bg-brand-dark z-10">
                <div className="flex items-center gap-3">
                    <Link href="/" className="p-2 -ml-2 text-brand-light hover:bg-brand-base transition-colors">
                        <ArrowLeft size={24} />
                    </Link>
                    <h1 className="text-xl font-black uppercase tracking-widest text-brand-light">
                        {concluded ? 'Histórico Final' : 'Entrevista'}
                    </h1>
                </div>
                {!concluded && hasInitialAnswers && (
                    <button
                        onClick={handleRedigir}
                        disabled={processing}
                        className="flex items-center gap-2 px-4 py-2 bg-brand-accent hover:opacity-90 text-brand-light text-xs font-black uppercase tracking-widest transition-all"
                    >
                        {processing ? '...' : <><FileText size={16} /> Finalizar</>}
                    </button>
                )}
            </header>

            {concluded ? (
                <div className="flex-1 overflow-y-auto p-4 space-y-6">
                    <div className="bg-white border-4 border-brand-dark p-4">
                        <div className="flex justify-between items-center mb-6 border-b-2 border-brand-light pb-4">
                            <h2 className="text-xs font-black text-brand-dark uppercase tracking-widest">Texto Redigido</h2>
                            <button
                                onClick={handleCopyAndPurge}
                                className="flex items-center gap-2 text-brand-light bg-brand-dark px-4 py-2 text-[10px] font-black uppercase tracking-widest hover:bg-brand-black transition-all"
                            >
                                <Copy size={16} /> Copiar e Limpar
                            </button>
                        </div>
                        <textarea
                            readOnly
                            className="w-full bg-brand-light text-brand-black border-2 border-brand-dark p-4 min-h-[400px] text-sm font-mono whitespace-pre-wrap leading-relaxed outline-none"
                            value={ocorrencia.historicoGerado || ''}
                        />
                    </div>
                    <button
                        onClick={() => {
                            setOcorrencia(prev => ({ ...prev, status: 'entrevista' }));
                        }}
                        className="w-full py-5 text-center font-black text-brand-dark border-4 border-brand-dark uppercase tracking-widest flex justify-center items-center gap-3 transition-all hover:bg-brand-dark hover:text-brand-light"
                    >
                        <Edit2 size={18} /> Editar entrevista
                    </button>
                </div>
            ) : (
                <>
                    {/* Chat Area */}
                    <div className="flex-1 overflow-y-auto p-4 space-y-6 bg-brand-light">
                        {ocorrencia.mensagens?.map((msg, idx) => (
                            <div key={idx} className={`flex flex-col ${msg.role === 'user' ? 'items-end' : 'items-start'}`}>
                                <div className={`max-w-[90%] p-4 border-2 border-brand-dark shadow-[4px_4px_0px_0px_rgba(89,81,57,1)] ${msg.role === 'user' ? 'bg-brand-base text-brand-light' : 'bg-white text-brand-black'}`}>
                                    {msg.content === '[ENTREVISTA_CONCLUIDA]' ? (
                                        <p className="font-black text-brand-accent text-center uppercase text-xs flex items-center justify-center gap-2 italic">
                                            <FileText size={18} /> Coleta finalizada. Clique em "Finalizar" acima.
                                        </p>
                                    ) : (
                                        <p className="whitespace-pre-wrap text-sm font-bold leading-relaxed">{msg.content}</p>
                                    )}
                                    {msg.imagensBase64 && msg.imagensBase64.length > 0 && (
                                        <div className="mt-4 flex gap-2 flex-wrap">
                                            {msg.imagensBase64.map((img, imgIdx) => (
                                                <img key={imgIdx} src={img} alt="Anexo" className="h-28 w-28 object-cover border-2 border-brand-dark" />
                                            ))}
                                        </div>
                                    )}
                                </div>
                            </div>
                        ))}
                        {processing && (
                            <div className="flex items-start">
                                <div className="bg-white text-brand-dark max-w-[85%] p-4 border-2 border-brand-dark text-xs font-black uppercase tracking-widest flex items-center gap-3">
                                    <span>Processando</span>
                                    <div className="flex gap-1">
                                        <div className="w-1.5 h-1.5 bg-brand-accent animate-pulse"></div>
                                        <div className="w-1.5 h-1.5 bg-brand-accent animate-pulse delay-75"></div>
                                        <div className="w-1.5 h-1.5 bg-brand-accent animate-pulse delay-150"></div>
                                    </div>
                                </div>
                            </div>
                        )}
                        <div ref={messagesEndRef} />
                    </div>

                    {/* Input Area */}
                    <div className="flex-shrink-0 bg-brand-dark p-4 pb-safe border-t-4 border-brand-black">
                        {!interviewFinished ? (
                            <div className="flex flex-col gap-3">
                                {inputImages.length > 0 && (
                                    <div className="flex gap-3 overflow-x-auto pb-4">
                                        {inputImages.map((img, i) => (
                                            <div key={i} className="relative flex-shrink-0">
                                                <img src={img} className="h-24 w-24 object-cover border-2 border-brand-light" alt="draft" />
                                                <button
                                                    onClick={() => removeImage(i)}
                                                    className="absolute -top-3 -right-3 bg-brand-accent text-brand-light p-1.5 border-2 border-brand-light hover:bg-red-700 transition"
                                                >
                                                    <Trash2 size={16} />
                                                </button>
                                            </div>
                                        ))}
                                    </div>
                                )}
                                <div className="flex items-stretch gap-2">
                                    <button
                                        onClick={() => fileInputRef.current?.click()}
                                        className="px-4 bg-brand-base text-brand-light border-2 border-brand-light hover:bg-brand-dark transition-colors flex items-center justify-center"
                                    >
                                        <Camera size={24} />
                                    </button>

                                    <textarea
                                        value={inputText}
                                        onChange={e => setInputText(e.target.value)}
                                        onKeyDown={e => {
                                            if (e.key === 'Enter' && !e.shiftKey) {
                                                e.preventDefault();
                                                sendMessage();
                                            }
                                        }}
                                        placeholder="Resposta do policial..."
                                        className="flex-1 bg-white border-2 border-brand-black p-3 text-brand-black font-bold text-sm resize-none outline-none focus:border-brand-accent transition-colors"
                                        rows={1}
                                        style={{ minHeight: '52px' }}
                                    />

                                    <button
                                        onClick={sendMessage}
                                        disabled={(!inputText.trim() && inputImages.length === 0) || processing}
                                        className="px-5 bg-brand-accent text-brand-light font-black uppercase tracking-widest text-xs disabled:opacity-50 disabled:bg-gray-600 border-2 border-brand-light transition-all"
                                    >
                                        Enviar
                                    </button>
                                </div>
                                <input
                                    type="file"
                                    accept="image/*"
                                    multiple
                                    capture="environment"
                                    ref={fileInputRef}
                                    className="hidden"
                                    onChange={handleCaptureImage}
                                />
                            </div>
                        ) : (
                            <div className="text-center p-4 bg-brand-black/20 text-brand-light text-xs font-black uppercase tracking-widest border-2 border-brand-light/20 italic">
                                Entrevista finalizada no campo.
                            </div>
                        )}
                    </div>
                </>
            )}
        </main>
    );
}

export default function NovaOcorrencia() {
    return (
        <Suspense fallback={<div className="h-screen flex items-center justify-center text-gray-400">Carregando interface...</div>}>
            <NovaOcorrenciaForm />
        </Suspense>
    );
}
