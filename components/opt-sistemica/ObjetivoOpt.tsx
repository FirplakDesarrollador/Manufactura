import { Target, ClipboardCheck } from 'lucide-react';

// Objetivo (por qué se hace) y qué se evalúa en cada OPT sistémica. Se muestra debajo del título de cada formulario.
export const OBJETIVOS_OPT: Record<string, { objetivo: string; evalua: string }> = {
  gi: {
    objetivo: 'Asegurar que el líder use los indicadores del día para tomar decisiones y definir planes de acción.',
    evalua: 'Que el tablero esté al día, que mencione productividad, seguridad, presentismo, calidad, saldos y destrucciones con planes de acción acordes, y que la reunión siga la tarjeta guía.',
  },
  ee: {
    objetivo: 'Asegurar que cada colaborador aprenda su tarea de forma correcta y segura, siempre del mismo modo.',
    evalua: 'El plan de entrenamiento, la HILU, el uso del desglose (HDT) en el orden de la tarjeta con sus pasos, puntos clave y razones, y que el espacio sea adecuado.',
  },
  be: {
    objetivo: 'Asegurar que el líder detecte a tiempo a los colaboradores o grupos con bajo desempeño y actúe sobre ellos.',
    evalua: 'Que el líder conozca el ciclo de bajas estadísticas, lo gestione y defina acciones y compromisos adecuados, de acuerdo a la tarjeta.',
  },
  af: {
    objetivo: 'Asegurar que el líder acompañe a su equipo en el puesto (hora a hora) de acuerdo a la tarjeta, para corregir desviaciones y mejorar el desempeño.',
    evalua: 'La elección del colaborador por resultados y HILU, la preparación del formato hora a hora, la observación (6M y 8 desperdicios), la toma de tiempos de ciclo, la conversación con el colaborador y los planes de acción.',
  },
  '5s': {
    objetivo: 'Mantener el puesto de trabajo ordenado, limpio y estandarizado para trabajar seguro y sin desperdicios.',
    evalua: 'Las 5S en una zona: elementos innecesarios, orden, limpieza con checklist, estado de referencia y demarcación, rejilla de observación y comunicación de mejoras.',
  },
  ma: {
    objetivo: 'Asegurar que los operarios cuiden su máquina para prevenir fallas y mantenerla en condición básica.',
    evalua: 'La inspección de la máquina, el checklist autónomo, el estado del tablero, el entrenamiento y la HILU.',
  },
  opt: {
    objetivo: 'Asegurar que quien hace la OPT la ejecute de acuerdo a la tarjeta guía, para encontrar y corregir desviaciones del estándar en el puesto.',
    evalua: 'La elección del puesto por resultados, la preparación con la HDT, la observación lejana y cercana (6M y 8 desperdicios), la conversación con el colaborador y el registro de hallazgos con plan de acción.',
  },
  te: {
    objetivo: 'Asegurar que la tarea se haga siempre según el estándar definido.',
    evalua: 'El cumplimiento del desglose de proceso de la Hoja de división de trabajo (HDT).',
  },
};

export default function ObjetivoOpt({ modulo }: { modulo: keyof typeof OBJETIVOS_OPT | string }) {
  const o = OBJETIVOS_OPT[modulo];
  if (!o) return null;
  return (
    <div className="bg-[#F6F3EE] border border-[#e2ded5] rounded-2xl p-4 mb-6 grid gap-3 sm:grid-cols-2 text-sm text-[#324354]">
      <div className="flex gap-2.5">
        <Target size={18} className="shrink-0 mt-0.5 text-[#7B8E90]" />
        <div>
          <span className="block text-[11px] font-black uppercase tracking-wider text-[#7B8E90]">Objetivo</span>
          {o.objetivo}
        </div>
      </div>
      <div className="flex gap-2.5">
        <ClipboardCheck size={18} className="shrink-0 mt-0.5 text-[#7B8E90]" />
        <div>
          <span className="block text-[11px] font-black uppercase tracking-wider text-[#7B8E90]">Qué se evalúa</span>
          {o.evalua}
        </div>
      </div>
    </div>
  );
}
