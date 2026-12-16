import type { Metadata } from "next";
import localFont from "next/font/local";
import "./globals.css";
import { Toaster } from "sonner";
import NombresVisibles from "@/components/NombresVisibles";
import SinScrollEnNumeros from "@/components/SinScrollEnNumeros";

// Fuentes guardadas en el proyecto (app/fonts, de Google Fonts, subconjunto latino: incluye tildes y ñ).
// Antes se descargaban de Google en cada compilación (next/font/google) y la descarga fallaba a ratos en Vercel
// ("next/font/google queries have exactly one entry"), tumbando el despliegue.
const montserrat = localFont({
  src: "./fonts/montserrat-latin.woff2",
  variable: "--font-montserrat",
  weight: "300 900",
  display: "swap",
});

const jost = localFont({
  src: "./fonts/jost-latin.woff2",
  variable: "--font-jost",
  weight: "300 600",
  display: "swap",
});

export const metadata: Metadata = {
  title: "Manufactura",
  description: "Sistema de Control de Piso - Manufactura",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="es">
      <body className={`${montserrat.variable} ${jost.variable} antialiased`}>
        {children}
        <Toaster position="top-right" richColors />
        {/* Nombres que se muestran distinto en pantalla (Carolina Escobar → Estiven Londoño); no cambia los registros */}
        <NombresVisibles />
        <SinScrollEnNumeros />
      </body>
    </html>
  );
}