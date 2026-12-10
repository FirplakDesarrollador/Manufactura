const { createClient } = require('@supabase/supabase-js');

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

const supabase = createClient(supabaseUrl, supabaseAnonKey);

async function checkUsers() {
    console.log("--- BUSCANDO ESTRUCTURA DE USUARIOS ---");
    const { data: users, error } = await supabase
        .from('usuarios')
        .select('*')
        .limit(1);
    
    if (error) {
        console.log("Error usuarios:", error.message);
    } else if (users && users.length > 0) {
        console.log("Campos usuarios:", Object.keys(users[0]).join(', '));
    } else {
        console.log("No hay usuarios.");
    }
}

checkUsers();
