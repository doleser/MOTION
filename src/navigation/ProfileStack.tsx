import {createNativeStackNavigator} from '@react-navigation/native-stack';

import {BlockedPlayersScreen} from '../screens/main/BlockedPlayersScreen';
import {ProfileScreen} from '../screens/main/ProfileScreen';
import type {ProfileStackParamList} from './types';

const Stack = createNativeStackNavigator<ProfileStackParamList>();

/**
 * The Profile tab: your profile, and the players you've blocked. Living inside
 * the tab keeps the tab bar visible, like the Map and Search stacks.
 */
export function ProfileStack() {
  return (
    // Every screen draws its own top bar with ScreenHeader.
    <Stack.Navigator screenOptions={{headerShown: false}}>
      <Stack.Screen name="ProfileHome" component={ProfileScreen} />
      <Stack.Screen name="BlockedPlayers" component={BlockedPlayersScreen} />
    </Stack.Navigator>
  );
}
