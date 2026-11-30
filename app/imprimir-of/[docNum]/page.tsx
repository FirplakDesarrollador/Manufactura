'use client';

import { use } from 'react';
import ImpresionOrdenes from '@/components/imprimir-of/ImpresionOrdenes';

// Impresión de una orden de fabricación: /imprimir-of/2264411
export default function ImprimirOfPage(props: { params: Promise<{ docNum: string }> }) {
    const { docNum } = use(props.params);
    return <ImpresionOrdenes ofs={[docNum]} />;
}
