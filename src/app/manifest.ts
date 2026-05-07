import { MetadataRoute } from 'next';

export default function manifest(): MetadataRoute.Manifest {
    return {
        name: 'Policial Digital',
        short_name: 'PM Digital',
        description: 'Assistente para redação de históricos de ocorrência no local.',
        start_url: '/',
        display: 'standalone',
        background_color: '#000000',
        theme_color: '#000000',
        icons: [
            {
                src: '/favicon.ico',
                sizes: '192x192',
                type: 'image/x-icon',
            },
        ],
    };
}
