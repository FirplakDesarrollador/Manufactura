const { createClient } = require('@supabase/supabase-js');

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
const supabaseKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
const supabase = createClient(supabaseUrl, supabaseKey);

async function checkImagesFull() {
    const { data, error } = await supabase
        .from('REPUESTOS_MANTENIMIENTO')
        .select('Imagen')
        .not('Imagen', 'is', null)
        .limit(5);

    if (error) {
        console.error('Error:', error);
        return;
    }

    data.forEach((row, i) => {
        console.log(`Row ${i} length: ${row.Imagen?.length}, content: "${row.Imagen}"`);
    });
}

checkImagesFull();
