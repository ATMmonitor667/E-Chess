import { useEffect, useState } from 'react'

export const canSpeak = typeof window !== 'undefined' && 'speechSynthesis' in window
// Browsers drop an utterance that is garbage collected mid-sentence, so the queue is kept here.
let queue: SpeechSynthesisUtterance[] = []

export function hush() {
  queue = []
  if (canSpeak) speechSynthesis.cancel()
}
const warm = /google us|natural.*united states|zira|samantha|ava|jenny|aria|michelle|female/i
// Natural voices first, then the ones installed on the device. Natural and Google voices are
// synthesized by the browser's own online service.
export function rank(voices: SpeechSynthesisVoice[]) {
  const points = (v: SpeechSynthesisVoice) =>
    (/natural/i.test(v.name) ? 8 : /google/i.test(v.name) ? 4 : 0) +
    (v.lang.replace('_', '-') === 'en-US' ? 2 : 0) +
    (warm.test(v.name) ? 1 : 0) +
    (v.localService ? 0.5 : 0)
  return voices.filter((v) => /^en/i.test(v.lang)).sort((a, b) => points(b) - points(a))
}
export function say(text: string, name: string, rate: number, after = false) {
  if (!after) hush()
  if (!canSpeak) return
  const voices = rank(speechSynthesis.getVoices())
  const voice = voices.find((v) => v.name === name) ?? voices[0]
  // One utterance per sentence: some browsers cut long ones off after about 15 seconds.
  const lines = text
    .split(/(?<=[.!?])\s+/)
    .filter((s) => s.trim())
    .map((s) => {
      const line = new SpeechSynthesisUtterance(s.trim())
      if (voice) line.voice = voice
      line.lang = voice?.lang ?? 'en-US'
      line.rate = rate
      return line
    })
  queue.push(...lines)
  for (const line of lines) speechSynthesis.speak(line)
}
export function useVoices() {
  const [voices, set] = useState<SpeechSynthesisVoice[]>([])
  useEffect(() => {
    if (!canSpeak) return
    const load = () => set(rank(speechSynthesis.getVoices()))
    load()
    speechSynthesis.addEventListener('voiceschanged', load)
    return () => speechSynthesis.removeEventListener('voiceschanged', load)
  }, [])
  return voices
}
