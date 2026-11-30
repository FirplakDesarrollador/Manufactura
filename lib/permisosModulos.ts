// Reglas únicas de qué módulos ve cada usuario según usuarios.permisos (28/11/2026).
// Las usa la página de inicio; el menú lateral debe usar estas mismas para que nunca se separen.

export type Permisos = Record<string, unknown> | null | undefined

/** true si el permiso existe (booleano true u objeto de opciones), igual que la regla original del inicio */
export function tienePermiso(p: Permisos, clave: string): boolean {
  return !!p?.[clave]
}

export type ModuloApp =
  | 'control_piso' | 'informe_turno' | 'esquema_personal' | 'tarjetas_tpm' | 'calidad' | 'sistema_produccion'
  | 'mantenimiento' | 'tablero_control' | 'inventarios' | 'inventarios_ciclicos' | 'sap' | 'moldes' | 'talento_humano'
  | 'notificaciones' | 'firplak_com' | 'cultura' | 'asistencia' | 'agente_manufactura' | 'configuracion'

/** ¿El usuario puede ver el módulo? */
export function puedeVerModulo(modulo: ModuloApp, p: Permisos, email?: string | null): boolean {
  switch (modulo) {
    case 'control_piso': return tienePermiso(p, 'modulos') || tienePermiso(p, 'muebles') || tienePermiso(p, 'fibra')
    case 'calidad': return tienePermiso(p, 'calidad')
    case 'mantenimiento':
      return tienePermiso(p, 'opt') || tienePermiso(p, 'mtto_autonomo') || tienePermiso(p, 'mantenimiento') || tienePermiso(p, 'gestor_mantenimiento')
    case 'tablero_control': return tienePermiso(p, 'indicadores_productividad')
    case 'asistencia': return tienePermiso(p, 'asistencia')
    case 'configuracion': return tienePermiso(p, 'configuracion')
    case 'inventarios_ciclicos':
      return (email || '').toLowerCase() === 'analista2.desarrollo@firplak.com' || tienePermiso(p, 'inventarios_ciclicos')
    // Abiertos para todos
    default: return true
  }
}
