const { createClient } = require('@supabase/supabase-js');

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

const supabase = createClient(supabaseUrl, supabaseAnonKey);

async function inspectRow() {
    console.log("--- INSPECCIONANDO UN REGISTRO COMPLETO DE TRAZABILIDAD ---");
    const { data: records, error } = await supabase
        .from('registros_trazabilidad')
        .select('*')
        .limit(1);
    
    if (error) {
        console.error("Error al consultar:", error);
    } else if (records && records.length > 0) {
        // Obtenemos las claves
        const keys = Object.keys(records[0]);
        console.log("Columnas:", keys.length);
        
        // El registro completo
        console.log(JSON.stringify(records[0], null, 2));
    } else {
        console.log("No se encontraron registros.");
    }
}

inspectRow();
