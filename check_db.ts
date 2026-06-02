import { createClient } from '@supabase/supabase-js';
import * as fs from 'fs';

const env = fs.readFileSync('.env', 'utf-8');
const url = env.split('\n').find(l => l.startsWith('VITE_SUPABASE_URL'))?.split('=')[1].trim() || '';
const key = env.split('\n').find(l => l.startsWith('VITE_SUPABASE_ANON_KEY'))?.split('=')[1].trim() || '';

const supabase = createClient(url, key);

async function run() {
  const { data, error } = await supabase.from('progreso_usuarios').select('puntuacion_total, actividad_semanal, racha_dias, id, usuario_id');
  if (error) console.error(error);
  else console.log(JSON.stringify(data, null, 2));
}

run();
