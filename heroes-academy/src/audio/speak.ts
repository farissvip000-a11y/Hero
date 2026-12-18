import * as Speech from 'expo-speech';
import { Vibration } from 'react-native';
// أولوية الصوت: تسجيل بشري (يُضاف لاحقًا في HUMAN_AUDIO) ثم نطق الجهاز ثم بديل بصري.
export const HUMAN_AUDIO: Record<string, number> = {};
export function speakArabic(text: string): void { Speech.speak(text, { language: 'ar', rate: 0.9 }); }
export function speakEnglish(text: string): void { Speech.speak(text, { language: 'en', rate: 0.9 }); }
export function speakLetter(name: string, word: string): void { speakArabic(`${name}، ${word}`); }
export function successFeedback(): void { Vibration.vibrate(60); speakArabic('أحسنت يا بطل'); }
export function gentleFeedback(): void { speakArabic('محاولة جميلة، جرّب مرة أخرى'); }
