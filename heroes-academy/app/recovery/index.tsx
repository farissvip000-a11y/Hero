// One home (meeting 004): the old recovery home merged into /home.
// Route preserved (no page loss); recovery lessons remain content nodes
// in their subject maps.
import { Redirect } from 'expo-router';
export default function RecoveryHomeRedirect() {
  return <Redirect href={'/home' as never} />;
}
