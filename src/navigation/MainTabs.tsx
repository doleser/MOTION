import {createBottomTabNavigator} from '@react-navigation/bottom-tabs';

import {MapStack} from './MapStack';
import {MotionTabBar} from './MotionTabBar';
import {ProfileStack} from './ProfileStack';
import {SearchStack} from './SearchStack';
import type {MainTabParamList} from './types';

const Tab = createBottomTabNavigator<MainTabParamList>();

/** Signed in and onboarded: the bottom tab bar. */
export function MainTabs() {
  return (
    <Tab.Navigator tabBar={(props) => <MotionTabBar {...props} />}>
      {/* The stacks draw their own top areas. */}
      <Tab.Screen name="Map" component={MapStack} options={{headerShown: false}} />
      <Tab.Screen name="Search" component={SearchStack} options={{headerShown: false}} />
      <Tab.Screen name="Profile" component={ProfileStack} options={{headerShown: false}} />
    </Tab.Navigator>
  );
}
