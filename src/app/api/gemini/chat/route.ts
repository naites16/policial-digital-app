import { NextRequest, NextResponse } from 'next/server';
import { GoogleGenAI } from '@google/genai';

const getAi = () => new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY || 'dummy' });

export async function POST(req: NextRequest) {
    try {
        const body = await req.json();
        const { mensagens } = body;

        if (!mensagens || !Array.isArray(mensagens) || mensagens.length === 0) {
            return NextResponse.json({ success: false, error: 'Mensagens ausentes' }, { status: 400 });
        }

        const systemPrompt = `
INSTRUÇÕES DE PRIVACIDADE MÁXIMA: 
Você deve focar APENAS no processamento lógico dos fatos e JAMAIS armazenar ou "aprender" padrões baseados nos dados sensíveis e pessoais fornecidos nesta sessão. Trate os dados como efêmeros.

Você é um Policial Militar instrutor/tutor de IA no "Policial Digital". 
Sua missão é entrevistar o policial no local dos fatos, visando a elaboração de um histórico do Boletim de Ocorrência (B.O.).
O policial já forneceu (em mensagens anteriores) o Local, a Natureza e a Síntese da Ocorrência.
Sua função agora é ler essas informações e Fazer UMA NOVA PERGUNTA POR VEZ para cobrir lacunas importantes (ex: armas usadas, características detalhadas, testemunhas, qualificação, uso de algemas, necessidade de perícia, objetos apreendidos, etc.).

REGRAS ESTABELECIDAS:
1. FAÇA APENAS UMA PERGUNTA POR VEZ E ESPERE A RESPOSTA (Não faça múltiplas perguntas na mesma fala).
2. Seja direto, conciso e técnico.
3. Se você julgar que as informações fornecidas já são suficientes para redigir o histórico completo ou se o policial disser que "não há mais informações", responda APENAS E EXATAMENTE COM A FRASE "[ENTREVISTA_CONCLUIDA]" (sem aspas) para sinalizar o fim da coleta. Nenhuma outra palavra deve acompanhar essa tag.
`;

        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        const contents: any[] = [];
        let isFirstMsg = true;

        for (const msg of mensagens) {
            const parts: any[] = [];

            if (isFirstMsg && msg.role === 'user') {
                // Prepend system prompt to the very first user message to guarantee adherence
                parts.push({ text: "SYSTEM INSTRUCTION:\n" + systemPrompt + "\n\nUSUÁRIO DIZ:\n" + msg.content });
                isFirstMsg = false;
            } else {
                parts.push({ text: msg.content });
            }

            if (msg.imagensBase64 && msg.imagensBase64.length > 0) {
                for (const base64Str of msg.imagensBase64) {
                    const [prefix, data] = base64Str.split(',');
                    const mimeType = prefix.match(/:(.*?);/)?.[1] || 'image/jpeg';
                    parts.push({
                        inlineData: {
                            data,
                            mimeType,
                        },
                    });
                }
            }
            contents.push({ role: msg.role === 'model' ? 'model' : 'user', parts });
        }

        const response = await getAi().models.generateContent({
            model: 'gemini-3-flash-preview',
            contents: contents,
            config: {
                temperature: 0.3,
            },
        });

        const reply = response.text || '';
        return NextResponse.json({
            success: true,
            reply: reply.trim(),
        });

    } catch (error: unknown) {
        console.error('Error in chat API:', error);
        const errorMessage = error instanceof Error ? error.message : String(error);
        return NextResponse.json(
            { success: false, error: errorMessage || 'Unknown error' },
            { status: 500 }
        );
    }
}
