import {useIsFocused} from '@react-navigation/native';
import {StatusBar} from 'expo-status-bar';
import {useEffect, useState} from 'react';

import type {AuthScreenProps} from '../../navigation/types';
import {useAuth} from '../../services/AuthContext';
import {FirstTimeGuideView} from './FirstTimeGuideView';

/**
 * The last onboarding screen, after the account is created and the location
 * question is answered. Sign-up is still "finishing" (isFinishingSignUp), so
 * the root keeps showing these screens until Got it.
 *
 * Got it reloads the profile and only lets the root switch to the main tabs
 * (on the Map) once it has the username, so a failed reload can be retried
 * here. If the app is closed before Got it, it reopens on the Map without the
 * guide. FirstTimeGuideView draws the screen.
 */
export function FirstTimeGuideScreen({navigation}: AuthScreenProps<'FirstTimeGuide'>) {
  const {refreshProfile, setFinishingSignUp} = useAuth();
  const [isFinishing, setIsFinishing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const isFocused = useIsFocused();

  // No way back: the account already exists, so the sign-up screens behind
  // would create it again. (The iOS back swipe is off in AuthStack; this
  // stops Android's back button.)
  useEffect(() => {
    return navigation.addListener('beforeRemove', (event) => event.preventDefault());
  }, [navigation]);

  async function handleGotIt() {
    if (isFinishing) return;
    setIsFinishing(true);
    setError(null);
    const profile = await refreshProfile();
    if (profile?.username) {
      // The root switches to the main tabs, which removes this screen.
      setFinishingSignUp(false);
    } else {
      setError("Couldn't load your profile. Try again.");
      setIsFinishing(false);
    }
  }

  return (
    <>
      {/* White clock and battery on the dark screen. */}
      {isFocused ? <StatusBar style="light" /> : null}
      <FirstTimeGuideView
        onGotIt={() => void handleGotIt()}
        isFinishing={isFinishing}
        error={error}
      />
    </>
  );
}
