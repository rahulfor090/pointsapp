import React from 'react';
import { ActivityIndicator, View } from 'react-native';
import { NavigationContainer, createNavigationContainerRef } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useAuth } from '../context/AuthContext';
import { useLanguage } from '../context/LanguageContext';
import { COLORS } from '../theme/colors';
import UpiQuickAddModal from '../components/UpiQuickAddModal';

import OtpLoginScreen from '../screens/auth/OtpLoginScreen';
import RegistrationScreen from '../screens/auth/RegistrationScreen';
import ShopStatusScreen from '../screens/auth/ShopStatusScreen';
import DashboardScreen from '../screens/dashboard/DashboardScreen';
import CustomersScreen from '../screens/customers/CustomersScreen';
import CustomerDetailsScreen from '../screens/customers/CustomerDetailsScreen';
import AddTransactionScreen from '../screens/transactions/AddTransactionScreen';
import TransactionHistoryScreen from '../screens/transactions/TransactionHistoryScreen';
import RedeemPointsScreen from '../screens/redemptions/RedeemPointsScreen';
import ReportsScreen from '../screens/reports/ReportsScreen';
import InactiveCustomersScreen from '../screens/reports/InactiveCustomersScreen';
import ShopSettingsScreen from '../screens/settings/ShopSettingsScreen';
import ProfileScreen from '../screens/settings/ProfileScreen';
import AutoCaptureSetupScreen from '../screens/settings/AutoCaptureSetupScreen';

const Stack = createNativeStackNavigator();
const Tab = createBottomTabNavigator();
const navigationRef = createNavigationContainerRef();

function VerifiedTabs() {
  const insets = useSafeAreaInsets();
  const { t } = useLanguage();
  const bottomInset = Math.max(insets.bottom, 8);

  return (
    <Tab.Navigator
      screenOptions={({ route }) => ({
        headerStyle: { backgroundColor: COLORS.primary },
        headerTintColor: '#FFFFFF',
        tabBarActiveTintColor: COLORS.primary,
        tabBarInactiveTintColor: COLORS.textMuted,
        tabBarStyle: {
          height: 58 + bottomInset,
          paddingBottom: bottomInset,
          paddingTop: 6,
          backgroundColor: COLORS.surface,
          borderTopColor: COLORS.border,
        },
        tabBarLabelStyle: {
          fontSize: 12,
          fontWeight: '700',
        },
        tabBarIcon: ({ focused, color, size }) => {
          const iconMap = {
            DashboardTab: focused ? 'grid' : 'grid-outline',
            CustomersTab: focused ? 'people' : 'people-outline',
            RedeemTab: focused ? 'gift' : 'gift-outline',
            TransactionsTab: focused ? 'receipt' : 'receipt-outline',
          };
          return <Ionicons name={iconMap[route.name] || 'ellipse'} size={size} color={color} />;
        },
      })}
    >
      <Tab.Screen name="DashboardTab" component={DashboardScreen} options={{ title: t('tabDashboard') }} />
      <Tab.Screen name="CustomersTab" component={CustomersScreen} options={{ title: t('tabCustomers') }} />
      <Tab.Screen name="RedeemTab" component={RedeemPointsScreen} options={{ title: t('tabRedeem') }} />
      <Tab.Screen name="TransactionsTab" component={TransactionHistoryScreen} options={{ title: t('tabHistory') }} />
    </Tab.Navigator>
  );
}

export default function AppNavigator() {
  const { loading, isAuthenticated, registrationToken, shopProfile } = useAuth();
  const { t } = useLanguage();

  if (loading) {
    return (
      <View style={{ flex: 1, justifyContent: 'center', alignItems: 'center' }}>
        <ActivityIndicator size="large" color={COLORS.primary} />
      </View>
    );
  }

  const isVerifiedShop = isAuthenticated && shopProfile?.account_status === 'VERIFIED';

  return (
    <NavigationContainer ref={navigationRef}>
      <Stack.Navigator
        screenOptions={{
          headerStyle: { backgroundColor: COLORS.primary },
          headerTintColor: '#FFFFFF',
        }}
      >
        {!isAuthenticated && registrationToken ? (
          <Stack.Screen name="Registration" component={RegistrationScreen} options={{ headerShown: false }} />
        ) : !isAuthenticated ? (
          <Stack.Screen name="OtpLogin" component={OtpLoginScreen} options={{ headerShown: false }} />
        ) : shopProfile?.account_status !== 'VERIFIED' ? (
          <Stack.Screen name="ShopStatus" component={ShopStatusScreen} options={{ title: 'Verification Status' }} />
        ) : (
          <>
            <Stack.Screen name="MainTabs" component={VerifiedTabs} options={{ headerShown: false }} />
            <Stack.Screen name="AddTransaction" component={AddTransactionScreen} options={{ title: t('screenAddTransaction') }} />
            <Stack.Screen name="CustomerDetails" component={CustomerDetailsScreen} options={{ title: t('screenCustomerDetails') }} />
            <Stack.Screen name="Reports" component={ReportsScreen} options={{ title: t('screenReports') }} />
            <Stack.Screen name="InactiveCustomers" component={InactiveCustomersScreen} options={{ title: t('screenInactiveCustomers') }} />
            <Stack.Screen name="ShopSettings" component={ShopSettingsScreen} options={{ title: t('screenShopSettings') }} />
            <Stack.Screen name="Profile" component={ProfileScreen} options={{ title: t('screenProfile') }} />
            <Stack.Screen name="AutoCaptureSetup" component={AutoCaptureSetupScreen} options={{ title: t('screenAutoCapture') }} />
          </>
        )}
      </Stack.Navigator>
      {isVerifiedShop ? <UpiQuickAddModal navigationRef={navigationRef} /> : null}
    </NavigationContainer>
  );
}
