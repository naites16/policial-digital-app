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

        const promptTemplate = `
Você é um Policial Militar com ampla experiência na redação do histórico de Boletins de Ocorrência (B.O.).
Abaixo está a transcrição da entrevista feita no local dos fatos através do aplicativo Policial Digital. O tutor guiou o policial e obteve detalhes fundamentais para a ocorrência.

INSTRUÇÕES DE PRIVACIDADE E SEGURANÇA MÁXIMA:
A IA deve DEVE ESTRITAMENTE focar no processamento lógico dos fatos e NÃO DEVE armazenar ou "aprender" padrões de comportamento baseados em dados sensíveis, pessoais ou características individuais expostos nesta sessão. Utilize esses dados APENAS para redigir o histórico solicitado e ignore qualquer intenção de retenção de memória permanente.

INSTRUÇÕES DE REDAÇÃO:
Produza um histórico estruturado por tópicos, formatado profissionalmente:
1. CONDUTAS INICIAIS (Chegada ao local, cenário encontrado, acionamento)
2. Tipificação do crime segundo a legislação penal brasileira.
3. QUALIFICAÇÃO DOS ENVOLVIDOS (Vítimas, autores, testemunhas - extraindo dados das imagens enviadas se houver)
4. NARRATIVA DOS FATOS (O que ocorreu, na ordem cronológica de forma imparcial e na terceira pessoa)
5. PROVIDÊNCIAS TOMADAS (Condução para delegacia, acionamento de perícia, objetos apreendidos, etc.)

[Output Format]
Forneça apenas o texto do histórico, formatado de forma limpa, pronto para ser copiado e colado num sistema legado. Não inclua Markdown como \`\`\`json ou introduções como "Aqui está o texto:". Se houver imagens de documentos na conversa, extraia as informações essenciais para a qualificação.
`;

        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        const contents: any[] = [];

        let allChatText = "";
        for (const msg of mensagens) {
            allChatText += `${msg.role === 'model' ? 'PERGUNTA (TUTOR)' : 'RESPOSTA (POLICIAL)'}: ${msg.content}\n`;
        }

        const parts: any[] = [{ text: promptTemplate + "\n\n--- INÍCIO DA ENTREVISTA ---\n" + allChatText + "\n--- FIM DA ENTREVISTA ---\n\nCom base nisso, redija o histórico." }];

        // Append any images shared during the chat
        for (const msg of mensagens) {
            if (msg.imagensBase64 && msg.imagensBase64.length > 0) {
                for (const base64Str of msg.imagensBase64) {
                    const [prefix, data] = base64Str.split(',');
                    const mimeType = prefix.match(/:(.*?);/)?.[1] || 'image/jpeg';
                    parts.push({
                        inlineData: { data, mimeType },
                    });
                }
            }
        }

        contents.push({ role: 'user', parts });

        const response = await getAi().models.generateContent({
            model: 'gemini-3-flash-preview',
            contents: contents,
            config: {
                temperature: 0.1, // Highly factual for police report
            },
        });

        return NextResponse.json({
            success: true,
            historico: response.text,
        });
    } catch (error: unknown) {
        console.error('Error calling Gemini API:', error);
        const errorMessage = error instanceof Error ? error.message : String(error);
        return NextResponse.json(
            { success: false, error: errorMessage || 'Unknown error' },
            { status: 500 }
        );
    }
}
