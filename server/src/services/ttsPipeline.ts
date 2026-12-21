import { execFile } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';

const execFileAsync = promisify(execFile);
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PROJECT_ROOT = path.resolve(__dirname, '../../../');
const AUDIO_DIR = path.join(PROJECT_ROOT, 'data', 'audio');

if (!fs.existsSync(AUDIO_DIR)) {
  fs.mkdirSync(AUDIO_DIR, { recursive: true });
}

export interface ResultadoAudio {
  archivo_mp3: string | null;
  guion_texto: string;
  modo: 'piper_ffmpeg' | 'solo_guion';
  aviso?: string;
}

export async function generarCapsulaAudio(
  nombreBase: string,
  guionTexto: string
): Promise<ResultadoAudio> {
  const piperBin = process.env.PIPER_BIN_PATH || 'piper';
  const modelPath = process.env.PIPER_MODEL_PATH || '';

  const wavPath = path.join(AUDIO_DIR, `${nombreBase}.wav`);
  const mp3Path = path.join(AUDIO_DIR, `${nombreBase}.mp3`);
  const txtPath = path.join(AUDIO_DIR, `${nombreBase}.txt`);

  // Guardamos siempre el guion en disco para auditoría/revisión
  fs.writeFileSync(txtPath, guionTexto, 'utf-8');

  if (!modelPath || !fs.existsSync(modelPath)) {
    return {
      archivo_mp3: null,
      guion_texto: guionTexto,
      modo: 'solo_guion',
      aviso: 'Configura PIPER_MODEL_PATH en .env para sintetizar el MP3 automáticamente.'
    };
  }

  try {
    // 1. Texto -> WAV con Piper TTS
    await new Promise<void>((resolve, reject) => {
      const child = execFile(
        piperBin,
        ['--model', modelPath, '--output_file', wavPath],
        (err) => (err ? reject(err) : resolve())
      );
      child.stdin?.write(guionTexto);
      child.stdin?.end();
    });

    // 2. WAV -> MP3 ligero (64k mono, ideal para voz) con FFmpeg
    await execFileAsync('ffmpeg', [
      '-y',
      '-i', wavPath,
      '-ac', '1',
      '-b:a', '64k',
      mp3Path
    ]);

    // Limpiar WAV temporal
    if (fs.existsSync(wavPath)) fs.unlinkSync(wavPath);

    return {
      archivo_mp3: `/audio/${nombreBase}.mp3`,
      guion_texto: guionTexto,
      modo: 'piper_ffmpeg'
    };
  } catch (err: any) {
    return {
      archivo_mp3: null,
      guion_texto: guionTexto,
      modo: 'solo_guion',
      aviso: `No se pudo ejecutar Piper/FFmpeg: ${err.message}`
    };
  }
}
