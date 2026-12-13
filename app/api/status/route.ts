import {json} from '@/lib/server-ai';
export function GET(){return json({openai:!!process.env.OPENAI_API_KEY,music:!!process.env.ELEVENLABS_API_KEY})}
