const { createClient } = require('@supabase/supabase-js');
const fs = require('fs');

const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL,
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
);

const supabaseTH = createClient(
  process.env.NEXT_PUBLIC_TALENTO_HUMANO_URL,
  process.env.NEXT_PUBLIC_TALENTO_HUMANO_ANON_KEY
);

async function check() {
  let out = '';
  const log = (...args) => {
    out += args.join(' ') + '\n';
  };

  const { data: empleados, error: empErr } = await supabaseTH.from('empleados').select('*');
  if (empErr) {
    log('Empleados error:', empErr);
  } else {
    log('Total employees:', empleados.length);
    const plantas = new Set(empleados.map(e => e.planta));
    log('Unique plantas in empleados:', JSON.stringify(Array.from(plantas)));
    const active = empleados.filter(e => e.activo);
    log('Active employees:', active.length);
    const activePlantas = new Set(active.map(e => e.planta));
    log('Unique plantas in active employees:', JSON.stringify(Array.from(activePlantas)));

    const activeCargosByPlanta = {};
    active.forEach(e => {
      if (!activeCargosByPlanta[e.planta]) activeCargosByPlanta[e.planta] = new Set();
      if (e.cargo) activeCargosByPlanta[e.planta].add(e.cargo);
    });

    for (const p in activeCargosByPlanta) {
      log(`Plant: ${p}, Total active cargos: ${activeCargosByPlanta[p].size}`);
      log(`Sample cargos:`, JSON.stringify(Array.from(activeCargosByPlanta[p]).slice(0, 10)));
    }
  }

  fs.writeFileSync('tmp/out_th.txt', out);
  console.log('Done!');
}

check();
