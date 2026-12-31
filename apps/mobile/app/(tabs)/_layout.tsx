import { Tabs } from "expo-router";

import { TabBar } from "@/components/marea/tab-bar";

export default function TabLayout() {
  return (
    <Tabs screenOptions={{ headerShown: false }} tabBar={(props) => <TabBar {...props} />}>
      <Tabs.Screen name="index" />
      <Tabs.Screen name="wallet" />
      <Tabs.Screen name="activity" />
    </Tabs>
  );
}
