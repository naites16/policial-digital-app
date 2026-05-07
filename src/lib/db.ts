import Dexie, { type Table } from 'dexie';

export interface Mensagem {
    role: 'user' | 'model';
    content: string;
    imagensBase64?: string[]; // Arrays of base64 strings attached to the message
}

export interface Ocorrencia {
    id?: number;
    timestamp: number;
    status: 'entrevista' | 'processando' | 'concluido';
    mensagens: Mensagem[];
    historicoGerado?: string;
    // Keep old fields structurally optional for safe migration/fallback
    dadosBrutos?: any;
}

export class PolicialDigitalDB extends Dexie {
    ocorrencias!: Table<Ocorrencia, number>;

    constructor() {
        super('PolicialDigitalDB');
        this.version(2).stores({
            ocorrencias: '++id, timestamp, status' // Primary key and indexed props
        });
        // Keep version 1 in history for transparent upgrades
        this.version(1).stores({
            ocorrencias: '++id, timestamp, status'
        });
    }

    // Helper method to clear all data
    async purgeAll() {
        await this.ocorrencias.clear();
    }
}

export const db = new PolicialDigitalDB();
