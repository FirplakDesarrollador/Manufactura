const { createClient } = require('@supabase/supabase-js');

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

const supabase = createClient(supabaseUrl, supabaseAnonKey);

async function checkTrazabilidadMS() {
    console.log("--- CHEQUEANDO TABLA trazabilidad_ms ---");
    const { data, error } = await supabase
        .from('trazabilidad_ms')
        .select('*')
        .limit(1);
    
    if (error) {
        console.error("Error:", error.message);
    } else if (data && data.length > 0) {
        console.log("¡ENCONTRADA! Columnas:", Object.keys(data[0]).join(', '));
    } else {
        console.log("Tabla vacía o no encontrada.");
    }
}

checkTrazabilidadMS();
