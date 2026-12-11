import { redirect } from 'next/navigation'

// Inventarios (11/12/2026): la página vacía se quitó; el módulo abre directamente Inventarios Cíclicos.
export default function InventariosPage() {
    redirect('/inventarios-ciclicos')
}
