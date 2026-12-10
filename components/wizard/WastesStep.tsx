"use client";

import { useRef } from "react";
import { useStore } from "@/lib/store";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Checkbox } from "@/components/ui/checkbox";

const LEAN_WASTES = [
    "Sobreproducción",
    "Espera / Ocio",
    "Transporte",
    "Sobreprocesamiento",
    "Inventario",
    "Movimiento Innecesario",
    "Defectos / Retrabajos",
    "Talento No Utilizado"
];

// Cada desperdicio seleccionado agrega en las observaciones un renglón "Desperdicio: " para justificarlo.
// El título se reconoce sin importar mayúsculas, tildes ni plural ("Movimientos innecesarios", "defectos", "espera").
const normalizar = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().trim();
const escaparRegex = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const patronPalabra = (w: string) => `${escaparRegex(w.replace(/s$/, ""))}(?:e?s)?`;
const regexDe = (waste: string) => {
    const alias = [waste, ...waste.split("/")].map(normalizar).filter(Boolean);
    return new RegExp(`^(?:${alias.map(a => a.split(/\s+/).map(patronPalabra).join("\\s*")).join("|")})$`);
};

function partir(linea: string): { titulo: string; resto: string } | null {
    const i = linea.indexOf(":");
    return i < 0 ? null : { titulo: linea.slice(0, i), resto: linea.slice(i + 1) };
}

const esDe = (linea: string, waste: string) => {
    const p = partir(linea);
    return !!p && regexDe(waste).test(normalizar(p.titulo));
};

export function desperdiciosSinJustificar(desperdicios: string[] = [], comentario = ""): string[] {
    const lineas = comentario.split("\n");
    return desperdicios.filter(w => {
        const l = lineas.find(x => esDe(x, w));
        return !l || !partir(l)!.resto.trim();
    });
}

function agregarSubtitulo(comentario: string, waste: string): string {
    if (comentario.split("\n").some(l => esDe(l, waste))) return comentario;
    const base = comentario.replace(/\n+$/, "");
    return `${base}${base.trim() ? "\n" : ""}${waste}: `;
}

// Al quitar el desperdicio solo se borra su renglón si quedó sin justificar (no se pierde lo escrito)
function quitarSubtitulo(comentario: string, waste: string): string {
    const lineas = comentario.split("\n");
    const i = lineas.findIndex(l => esDe(l, waste) && !partir(l)!.resto.trim());
    if (i < 0) return comentario;
    lineas.splice(i, 1);
    return lineas.join("\n").replace(/\n+$/, "");
}

export default function WastesStep() {
    const { evaluacionActual, actualizarEvaluacion } = useStore();
    const fondoRef = useRef<HTMLDivElement>(null);

    const handleToggle = (waste: string) => {
        const current = evaluacionActual?.desperdicios || [];
        const texto = evaluacionActual?.comentarioGeneral || "";
        if (current.includes(waste)) {
            actualizarEvaluacion({ desperdicios: current.filter(w => w !== waste), comentarioGeneral: quitarSubtitulo(texto, waste) });
        } else {
            actualizarEvaluacion({ desperdicios: [...current, waste], comentarioGeneral: agregarSubtitulo(texto, waste) });
        }
    };

    const handleChangeComentario = (e: React.ChangeEvent<HTMLTextAreaElement>) => {
        actualizarEvaluacion({ comentarioGeneral: e.target.value });
    };

    const selectedWastes = evaluacionActual?.desperdicios || [];
    const comentario = evaluacionActual?.comentarioGeneral || "";
    const sinJustificar = desperdiciosSinJustificar(selectedWastes, comentario);

    // Capa detrás del cuadro de texto que resalta los títulos de los desperdicios (mismo texto, letra transparente)
    const resaltado = comentario.split("\n").map((linea, i) => {
        const waste = selectedWastes.find(w => esDe(linea, w));
        const p = waste ? partir(linea) : null;
        return (
            <span key={i}>
                {i > 0 && "\n"}
                {p ? (
                    <>
                        <mark className={`rounded text-transparent ${p.resto.trim() ? "bg-purple-200" : "bg-rose-200"}`}>{p.titulo}:</mark>
                        {p.resto}
                    </>
                ) : linea}
            </span>
        );
    });

    return (
        <Card className="shadow-lg border-t-4 border-t-purple-600 animate-in slide-in-from-right fade-in duration-500">
            <CardHeader>
                <CardTitle className="text-2xl text-slate-800">Identificación de Desperdicios Lean</CardTitle>
                <CardDescription>
                    Seleccione los desperdicios que identificó durante la evaluación.
                </CardDescription>
            </CardHeader>
            <CardContent>
                <div className="space-y-8">

                    <div className="bg-slate-50 p-6 rounded-xl border border-slate-200">
                        <h3 className="text-lg font-bold text-slate-700 mb-6 uppercase tracking-wider flex items-center justify-between">
                            <span>8 Desperdicios del Lean Manufacturing</span>
                            <span className="bg-purple-100 text-purple-700 py-1 px-3 text-sm rounded-full">{selectedWastes.length} seleccionados</span>
                        </h3>

                        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                            {LEAN_WASTES.map((waste) => {
                                const checked = selectedWastes.includes(waste);
                                return (
                                    <div
                                        key={waste}
                                        className={`flex items-center space-x-3 p-4 rounded-lg border-2 cursor-pointer transition-all duration-200 ${checked
                                                ? "border-purple-500 bg-purple-50 shadow-md transform sm:hover:scale-105"
                                                : "border-slate-200 bg-white hover:border-purple-200 hover:bg-slate-50"
                                            }`}
                                        onClick={() => handleToggle(waste)}
                                    >
                                        <Checkbox id={`waste-${waste}`} checked={checked} onCheckedChange={() => handleToggle(waste)} className="w-6 h-6 border-2 data-[state=checked]:bg-purple-600" />
                                        <Label
                                            htmlFor={`waste-${waste}`}
                                            className={`text-lg cursor-pointer flex-1 font-medium ${checked ? "text-purple-900" : "text-slate-600"}`}
                                        >
                                            {waste}
                                        </Label>
                                    </div>
                                );
                            })}
                        </div>
                    </div>

                    <div className="bg-white p-6 rounded-xl border border-slate-200 shadow-sm">
                        <div className="flex items-center justify-between mb-3">
                            <Label htmlFor="comentario" className="text-lg text-slate-700 font-bold block">
                                Comentarios Adicionales y Observaciones <span className="text-rose-600 font-bold text-sm ml-1">* (Obligatorio)</span>
                            </Label>
                            {!comentario.trim() && (
                                <span className="text-xs text-rose-500 font-semibold bg-rose-50 px-2.5 py-1 rounded-full border border-rose-200">
                                    Requerido para avanzar
                                </span>
                            )}
                        </div>
                        <div className={`relative rounded-lg ${!comentario.trim() ? "bg-rose-50/20" : "bg-white"}`}>
                            <div
                                ref={fondoRef}
                                aria-hidden
                                className="absolute inset-0 overflow-hidden whitespace-pre-wrap break-words border border-transparent px-2.5 py-2 text-base text-transparent pointer-events-none"
                            >
                                {resaltado}{"\n "}
                            </div>
                            <Textarea
                                id="comentario"
                                placeholder="Escriba las observaciones u oportunidades de mejora encontradas durante la evaluación (campo obligatorio)..."
                                className={`relative min-h-32 text-base md:text-base bg-transparent shadow-inner focus-visible:ring-purple-500 ${
                                    !comentario.trim() ? "border-rose-300 focus:border-rose-500" : "border-slate-300"
                                }`}
                                value={comentario}
                                onChange={handleChangeComentario}
                                onScroll={e => { if (fondoRef.current) fondoRef.current.scrollTop = e.currentTarget.scrollTop; }}
                            />
                        </div>
                        {sinJustificar.length > 0 && (
                            <p className="mt-2 text-xs font-semibold text-rose-600">
                                Justifique después de los dos puntos: {sinJustificar.join(", ")}
                            </p>
                        )}
                    </div>

                </div>
            </CardContent>
        </Card>
    );
}
