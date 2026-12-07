// Kits de reparación ("KIT REPARACION COMPLETO MS BLANCO", "KIT DE REPARACIÓN …"): se preparan desde Pintura y no
// pasan por ningún proceso de la planta, así que no usan molde. Al pintarlos pasan directo a Digitado y en el mapa
// se pueden llevar a cualquier proceso (menos CEDI, que solo registra Logística en su módulo).
// 07/12/2026: la MASILLA (p. ej. "MASILLA MAGICA POR KILOGRAMO MARFIL") funciona igual que un kit de reparación.
export const esKitReparacion = (descripcion?: string | null) =>
    /^\s*(KIT\s+(DE\s+)?REPARACI[OÓ]N|MASILLA\b)/i.test(descripcion || '')
