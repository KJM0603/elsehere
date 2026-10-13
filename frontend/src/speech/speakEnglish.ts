/**
 * 브라우저 내장 음성 합성으로 영어 문장을 읽는다.
 * TTS 벤더가 정해지지 않아 프로토타입에서만 쓰는 대체 수단이며, 지원하지 않는 브라우저에서는 조용히 건너뛴다.
 */
export function speakEnglish(text: string, onEnd?: () => void): boolean {
  if (!('speechSynthesis' in window)) {
    onEnd?.();
    return false;
  }
  window.speechSynthesis.cancel();
  const utterance = new SpeechSynthesisUtterance(text);
  utterance.lang = 'en-US';
  utterance.rate = 0.95;
  if (onEnd) {
    utterance.onend = () => onEnd();
    utterance.onerror = () => onEnd();
  }
  window.speechSynthesis.speak(utterance);
  return true;
}

export function stopSpeaking() {
  if ('speechSynthesis' in window) {
    window.speechSynthesis.cancel();
  }
}
