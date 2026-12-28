// Permiso para la sub-pestaña "Editar Tablas" de Productividad:
// editar paros y valores de las bases de datos de productividad.
// Solo estas personas (Roberto Aguilar, Juliana Ramírez, Jakeline Chaverra, Estiven Londoño y Héctor Chinchilla).
const EDITORES_TABLAS_PRODUCTIVIDAD = ['roberto.aguilar', 'juliana.ramirez', 'jakeline.chaverra', 'estiven.londono', 'hector.chinchilla'];

export const puedeEditarTablasProductividad = (correo: string | null | undefined) =>
    !!correo && EDITORES_TABLAS_PRODUCTIVIDAD.some(a => correo.toLowerCase() === `${a}@firplak.com`);
