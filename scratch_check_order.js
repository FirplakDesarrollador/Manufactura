import { createClient } from '@supabase/supabase-js'

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL
const supabaseKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
const supabase = createClient(supabaseUrl, supabaseKey)

async function checkOrder() {
  const { data, error } = await supabase
    .from('query_ordenes_fabricacion')
    .select('*')
    .eq('orden_fabricacion', '2258877')

  if (error) {
    console.error('Error fetching from query_ordenes_fabricacion:', error)
  } else {
    console.log('Result from query_ordenes_fabricacion:', data)
  }

  const { data: rawData, error: rawError } = await supabase
    .from('ordenes_fabricacion')
    .select('*')
    .eq('orden_fabricacion', '2258877')

  if (rawError) {
    console.error('Error fetching from ordenes_fabricacion:', rawError)
  } else {
    console.log('Result from ordenes_fabricacion:', rawData)
  }
}

checkOrder()
