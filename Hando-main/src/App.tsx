/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React from 'react';
import { ErrorBoundary } from './components/ErrorBoundary';
import { PhoneFrame } from './components/PhoneFrame';
import { AcceptedScreen } from './components/screens/AcceptedScreen';
import { ConfirmScreen } from './components/screens/ConfirmScreen';
import { CustomersScreen } from './components/screens/CustomersScreen';
import { DeclinedScreen } from './components/screens/DeclinedScreen';
import { DeliveredScreen } from './components/screens/DeliveredScreen';
import { DeliverScreen } from './components/screens/DeliverScreen';
import { EditProfileScreen } from './components/screens/EditProfileScreen';
import { HandoverScreen } from './components/screens/HandoverScreen';
import { LanguageScreen } from './components/screens/LanguageScreen';
import { ListeningScreen } from './components/screens/ListeningScreen';
import { LoadingScreen } from './components/screens/LoadingScreen';
import { LoginScreen } from './components/screens/LoginScreen';
import { LookupScreen } from './components/screens/LookupScreen';
import { MainScreen } from './components/screens/MainScreen';
import { NewCustomerScreen } from './components/screens/NewCustomerScreen';
import { ProfileScreen } from './components/screens/ProfileScreen';
import { SettingsScreen } from './components/screens/SettingsScreen';
import { SignUpScreen } from './components/screens/SignUpScreen';
import { TermsScreen } from './components/screens/TermsScreen';
import { HandoProvider, useHando } from './context/HandoContext';

const ScreenRouter: React.FC = () => {
  const { currentScreen, syncError } = useHando();

  if (syncError) {
    throw syncError;
  }

  switch (currentScreen) {
    case 'loading':
      return <LoadingScreen />;
    case 'login':
      return <LoginScreen />;
    case 'signup':
      return <SignUpScreen />;
    case 'terms':
      return <TermsScreen />;
    case 'language':
      return <LanguageScreen />;
    case 'main':
      return <MainScreen />;
    case 'listening':
      return <ListeningScreen />;
    case 'confirm':
      return <ConfirmScreen />;
    case 'handover':
      return <HandoverScreen />;
    case 'accepted':
      return <AcceptedScreen />;
    case 'declined':
      return <DeclinedScreen />;
    case 'deliver':
      return <DeliverScreen />;
    case 'delivered':
      return <DeliveredScreen />;
    case 'lookup':
      return <LookupScreen />;
    case 'customers':
      return <CustomersScreen />;
    case 'new_customer':
      return <NewCustomerScreen />;
    case 'profile':
      return <ProfileScreen />;
    case 'settings':
      return <SettingsScreen />;
    case 'edit_profile':
      return <EditProfileScreen />;
    default:
      return <MainScreen />;
  }
};

const AppShell: React.FC = () => {
  const { clearSyncError, goHome } = useHando();
  return (
    <PhoneFrame>
      <ErrorBoundary
        onReset={() => {
          clearSyncError();
          goHome();
        }}
      >
        <ScreenRouter />
      </ErrorBoundary>
    </PhoneFrame>
  );
};

export default function App() {
  return (
    <HandoProvider>
      <AppShell />
    </HandoProvider>
  );
}
