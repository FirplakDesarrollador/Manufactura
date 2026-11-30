// Imprime órdenes de fabricación sin abrir otra pestaña: carga la hoja en un marco oculto dentro de la misma página
// y desde ahí se abre el diálogo de imprimir (el navegador no permite mandar directo a la impresora sin ese diálogo).
// En el diálogo se elige la impresora o "Guardar como PDF" (todas las órdenes quedan en un solo PDF).

const ID_MARCO = 'marco-imprimir-of';

export function imprimirOrdenes(
    ofs: string[],
    onProgreso?: (cargadas: number, total: number) => void
): Promise<{ total: number; errores: string[] }> {
    const lista = [...new Set(ofs.map(o => String(o).trim()).filter(o => /^\d+$/.test(o)))];
    if (!lista.length) return Promise.reject(new Error('No hay órdenes para imprimir'));

    document.getElementById(ID_MARCO)?.remove();
    const marco = document.createElement('iframe');
    marco.id = ID_MARCO;
    marco.setAttribute('aria-hidden', 'true');
    // Fuera de la vista pero con tamaño de hoja, para que la impresión salga con el diseño correcto
    Object.assign(marco.style, { position: 'fixed', left: '-10000px', top: '0', width: '820px', height: '1100px', border: '0', opacity: '0' });

    return new Promise((resolve, reject) => {
        const alRecibir = (e: MessageEvent) => {
            if (e.origin !== window.location.origin || e.source !== marco.contentWindow || e.data?.tipo !== 'imprimir-of') return;
            const d = e.data as { estado: string; cargadas?: number; total?: number; errores?: string[]; texto?: string };
            if (d.estado === 'progreso') onProgreso?.(d.cargadas ?? 0, d.total ?? lista.length);
            else if (d.estado === 'listo') { window.removeEventListener('message', alRecibir); resolve({ total: d.total ?? 0, errores: d.errores || [] }); }
            else if (d.estado === 'error') { window.removeEventListener('message', alRecibir); marco.remove(); reject(new Error(d.texto || 'No se pudieron imprimir las órdenes')); }
        };
        window.addEventListener('message', alRecibir);
        marco.src = lista.length === 1 ? `/imprimir-of/${lista[0]}` : `/imprimir-ofs?ofs=${lista.join(',')}`;
        document.body.appendChild(marco);
    });
}
