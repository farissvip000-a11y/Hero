// Merged into the textbook subject map (meeting 004). Route preserved.
import { Redirect, useLocalSearchParams } from 'expo-router';
export default function RecoverySubjectRedirect() {
  const { subject } = useLocalSearchParams<{ subject: string }>();
  const target = subject === 'quran' ? 'islamic' : subject ?? 'arabic';
  return <Redirect href={`/subject/${target}` as never} />;
}
