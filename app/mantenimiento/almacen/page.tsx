'use client'

// Mantenimiento → Almacén (02/12/2026): el inventario de repuestos pasó a ser una pestaña del Gestor de Mantenimiento
// ("Repuestos") y su gráfica de bajo mínimo está en Indicadores. Esta dirección queda para los enlaces viejos.
import { useEffect } from 'react'
import { useRouter } from 'next/navigation'

export default function AlmacenRedirect() {
  const router = useRouter()
  useEffect(() => { router.replace('/mantenimiento/gestion-mantenimiento?tab=repuestos') }, [router])
  return (
    <div className="min-h-screen bg-[#F6F3EE] flex items-center justify-center">
      <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-[#324354]"></div>
    </div>
  )
}
