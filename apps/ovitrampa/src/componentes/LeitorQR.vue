<script setup lang="ts">
/**
 * Lê o QR code da palheta com a câmera. Usa o leitor do próprio navegador quando existe
 * (Chrome do Android) e, se não, o jsQR. Sempre dá para digitar o código à mão.
 */
import { onBeforeUnmount, onMounted, ref } from 'vue';
import jsQR from 'jsqr';

defineProps<{ titulo?: string; dica?: string }>();
const emit = defineEmits<{ lido: [codigo: string]; fechar: [] }>();

const video = ref<HTMLVideoElement | null>(null);
const erro = ref('');
const manual = ref('');
let stream: MediaStream | null = null, raf = 0, parado = false;
const canvas = document.createElement('canvas');
type Detector = { detect: (v: HTMLVideoElement) => Promise<{ rawValue: string }[]> };
let detector: Detector | null = null;

function parar() { parado = true; cancelAnimationFrame(raf); stream?.getTracks().forEach((t) => t.stop()); stream = null; }
function lido(txt: string) { const t = txt.trim(); if (!t) return; parar(); navigator.vibrate?.(60); emit('lido', t); }

async function quadro() {
  if (parado || !video.value) return;
  const v = video.value;
  if (v.readyState >= 2 && v.videoWidth) {
    try {
      if (detector) { const r = await detector.detect(v); if (r[0]?.rawValue) return lido(r[0].rawValue); }
      else {
        const w = 480, h = Math.round((v.videoHeight / v.videoWidth) * w);
        canvas.width = w; canvas.height = h;
        const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
        ctx.drawImage(v, 0, 0, w, h);
        const r = jsQR(ctx.getImageData(0, 0, w, h).data, w, h, { inversionAttempts: 'dontInvert' });
        if (r?.data) return lido(r.data);
      }
    } catch { /* quadro ruim: tenta o próximo */ }
  }
  raf = requestAnimationFrame(() => { void quadro(); });
}

onMounted(async () => {
  const BD = (window as unknown as { BarcodeDetector?: new (o: { formats: string[] }) => Detector }).BarcodeDetector;
  if (BD) { try { detector = new BD({ formats: ['qr_code'] }); } catch { detector = null; } }
  if (!navigator.mediaDevices?.getUserMedia) { erro.value = 'Este aparelho ou navegador não deixa usar a câmera aqui. Digite o código abaixo.'; return; }
  try {
    stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' }, audio: false });
    if (parado) { parar(); return; }
    video.value!.srcObject = stream;
    await video.value!.play();
    void quadro();
  } catch (e) {
    erro.value = (e as DOMException)?.name === 'NotAllowedError'
      ? 'A câmera foi bloqueada. Permita o uso da câmera no navegador, ou digite o código abaixo.'
      : 'Não consegui abrir a câmera. Digite o código abaixo.';
  }
});
onBeforeUnmount(parar);
function fechar() { parar(); emit('fechar'); }
</script>

<template>
  <div class="qr-fundo" role="dialog" aria-modal="true" :aria-label="titulo || 'Ler QR code da palheta'" @click.self="fechar">
    <div class="qr-caixa">
      <div class="qr-topo"><b>{{ titulo || '📷 Ler QR code da palheta' }}</b><button class="qr-x" aria-label="Fechar" @click="fechar">✕</button></div>
      <p v-if="dica" class="dica">{{ dica }}</p>
      <div v-if="!erro" class="qr-video"><video ref="video" playsinline muted /><div class="qr-mira" /></div>
      <p v-else class="alerta">{{ erro }}</p>
      <form class="linha" @submit.prevent="lido(manual)">
        <label>Ou digite o código<input v-model="manual" autocomplete="off" autocapitalize="characters" placeholder="Código da palheta"></label>
        <button type="submit" class="principal" :disabled="!manual.trim()">Usar</button>
      </form>
    </div>
  </div>
</template>
