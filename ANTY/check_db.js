const { createClient } = require('@supabase/supabase-js');
const fs = require('fs');

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
const supabaseKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

const supabase = createClient(supabaseUrl, supabaseKey);

async function checkUniqueness() {
    let output = 'Checking uniqueness of Modified column...\n';
    const { data, error } = await supabase
        .from('REPUESTOS_MANTENIMIENTO')
        .select('Modified')
        .limit(100);

    if (error) {
        output += `Error: ${JSON.stringify(error, null, 2)}\n`;
    } else if (data) {
        const values = data.map(d => d.Modified);
        const uniqueValues = new Set(values);
        output += `Total rows checked: ${data.length}\n`;
        output += `Unique Modified values: ${uniqueValues.size}\n`;

        if (values.length === uniqueValues.size) {
            output += 'Modified column is UNIQUE in this sample.\n';
        } else {
            output += 'Modified column is NOT unique.\n';
            // Show duplicates
            const counts = {};
            values.forEach(v => counts[v] = (counts[v] || 0) + 1);
            const duplicates = Object.keys(counts).filter(v => counts[v] > 1);
            output += `Duplicates: ${duplicates.join(', ')}\n`;
        }
    }

    fs.writeFileSync('uniqueness_check.txt', output);
    console.log('Result written to uniqueness_check.txt');
}

checkUniqueness();
