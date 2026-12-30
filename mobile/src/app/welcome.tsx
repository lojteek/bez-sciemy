import { Redirect } from 'expo-router';

/** Start bez samouczka: od razu wybór języka i logowanie. */
export default function Welcome() {
  return <Redirect href="/onboarding/lang" />;
}
