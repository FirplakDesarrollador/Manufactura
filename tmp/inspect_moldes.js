const { createClient } = require('@supabase/supabase-js');

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

const supabase = createClient(supabaseUrl, supabaseAnonKey);

async function inspectMoldes() {
    console.log("--- INSPECCIONANDO EL TIEMPO DE LA ESTRUCTURA DE MOLDES ---");
    const { data: moldes, error } = await supabase
        .from('moldes')
        .select('*')
        .limit(1);
    
    if (error) {
        console.error("Error al consultar moldes:", error);
    } else if (moldes && moldes.length > 0) {
        console.log("Columnas de moldes:", Object.keys(moldes[0]).join(', '));
    } else {
        console.log("No se encontraron moldes.");
    }
}

inspectMoldes();
