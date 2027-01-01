import { Redirect } from "expo-router";

/** The profile moved into the Ajustes tab; old links still land there. */
export default function ProfileRedirect() {
  return <Redirect href="/(tabs)/settings" />;
}
