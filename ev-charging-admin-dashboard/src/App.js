
import React from 'react';
import { BrowserRouter as Router, Routes, Route } from 'react-router-dom';
import { AuthProvider } from './components/Authentication/AuthContext';
import ProtectedRoute from './components/ProtectedRoute';

// Authentication Pages
import SignIn from './components/Authentication/SignIn';
import ForgotPassword from './components/Authentication/ForgotPassword';

// Main Pages
import Dashboard from './components/cms/Dashboard/Dashboard';
import Profile from './components/Profile/Profile';
import Sidebar from './components/Sidebar/Sidebar';
import ChargerSessions from './components/cms/ChargerSessions/ChargerList';

import AddChargerForm from './components/cms/ChargerSessions/AddChargerForm';

import Alerts from './components/Alerts';

import Organization from './components/Organization/Organization';
import ManageHub from './components/cms/Hubs/Managehubs';
import Addhub from './components/cms/Hubs/Addhub';
import HubwiseDetails from './components/cms/Hubs/ViewHubwise';
import RevenueOverview from './components/Revenue/Overview';
import HelpandSupportPage from './components/HelpAndSupport/Help';
import PaymentIntegration from './components/PaymentIntegration/Payment';
import ChargerDetails from './components/cms/ChargerSessions/ChargerDetails';
import ChargerSession from './components/cms/ChargerSessions/Session';
import Customers from './components/cms/CustomerandVehicles/Customer';

// Customer Groups Pages
import CustomerGroups from './components/cms/CustomerandVehicles/CustomerGroup';
import CustomerGroupDetail from './components/cms/CustomerandVehicles/CustomerGroupDetailsPage';
import AddCustomerGroup from './components/cms/CustomerandVehicles/AddCustomerGroup';

// Revenue Pages
import CustomerTariff from './components/Revenue/CustomerTarrifDetails';
import AddCustomerTariff from './components/Revenue/AddCustomerTarriff';
import Tax from './components/Revenue/tax';
import GSTProfile from './components/Revenue/GSTProfile';
import Settings from './components/Revenue/settings';
import CreateInvoice from './components/Revenue/CreateInvoice';
import HubTariff from './components/Revenue/HubTarrif';
import AddHubTariff from './components/Revenue/AddHubTarriff';
import ChargerTariff from './components/Revenue/Chargertarrifs';
import AddChargerTariff from './components/Revenue/AddChargerTarrif';
import AppWalletSettings from './components/AppManagement/Wallet';
import SupportTicket from './components/cms/Support/SupportTicket';
import UserAccess from './components/UserAccess/UserAccess';
import AddStaff from './components/UserAccess/AddStaffAccess';
import ReportAnalytics from './components/ReportandAnalytics/Report';
import Vehicles from './components/cms/CustomerandVehicles/Vehicles';
import ChargerOperations from './components/cms/ChargerSessions/ChargerOperation';
import CustomerAlerts from './components/cms/CustomerandVehicles/CustomerAlerts';
import ChargerOnWheels from './components/ChargerOnWheels/DriversPolicies/ChargerOnWheelsDrivers';
import CowDashboard from './components/ChargerOnWheels/Dashboard/CowDashboard';
import CowChargersSessions from './components/ChargerOnWheels/ChargersSessions/CowChargersSessions';
import CowSessions from './components/ChargerOnWheels/ChargersSessions/CowSessions';
import CowRevenueManagement from './components/ChargerOnWheels/ZonesPricing/CowRevenueManagement';
import CowPairableChargers from './components/ChargerOnWheels/FleetSetup/CowPairableChargers';
import CowPairedChargers from './components/ChargerOnWheels/FleetSetup/CowPairedChargers';
import CowUnits from './components/ChargerOnWheels/UnitsTelemetry/CowUnits';
import CowFixedUnits from './components/ChargerOnWheels/UnitsTelemetry/CowFixedUnits';
import CowTelemetry from './components/ChargerOnWheels/UnitsTelemetry/CowTelemetry';
import CowDutyPolicyPage from './components/ChargerOnWheels/DriversPolicies/CowDutyPolicyPage';
import CowZones from './components/ChargerOnWheels/ZonesPricing/CowZones';
import CowPricing from './components/ChargerOnWheels/ZonesPricing/CowPricing';
import CowVehicles from './components/ChargerOnWheels/FleetSetup/CowVehicles';
import CowRoamingBookings from './components/ChargerOnWheels/Roaming/CowRoamingBookings';
import CowVanBoard from './components/ChargerOnWheels/FleetSetup/CowVanBoard';
import CowDriverBoard from './components/ChargerOnWheels/DriversPolicies/CowDriverBoard';
import CpoActivityLog from './components/ActivityLog/CpoActivityLog';
import NotificationCentre from './components/Notifications/NotificationCentre';
import './index.css';

function App() {
  return (
    <Router>
      <AuthProvider>
        <Routes>
          {/* ===== PUBLIC ROUTES ===== */}
          <Route path="/" element={<SignIn />} />
          <Route path="/signin" element={<SignIn />} />
          <Route path="/forgot-password" element={<ForgotPassword />} />

          {/* ===== PROTECTED ROUTES ===== */}
          
          {/* Dashboard & Profile */}
          <Route path="/dashboard" element={<ProtectedRoute><Dashboard /></ProtectedRoute>} />
          <Route path="/profile" element={<ProtectedRoute><Profile /></ProtectedRoute>} />
          <Route path="/sidebar" element={<ProtectedRoute><Sidebar /></ProtectedRoute>} />
          <Route path="/organization" element={<ProtectedRoute><Organization /></ProtectedRoute>} />

          {/* Charger Management */}
          <Route path="/charger-session" element={<ProtectedRoute><ChargerSessions /></ProtectedRoute>} />
          <Route path="/charger-on-wheels" element={<ProtectedRoute><ChargerOnWheels /></ProtectedRoute>} />
          <Route path="/charger-on-wheels/dashboard" element={<ProtectedRoute><CowDashboard /></ProtectedRoute>} />
          <Route path="/charger-on-wheels/chargers-sessions" element={<ProtectedRoute><CowChargersSessions /></ProtectedRoute>} />
          <Route path="/charger-on-wheels/sessions" element={<ProtectedRoute><CowSessions /></ProtectedRoute>} />
          <Route path="/charger-on-wheels/zones" element={<ProtectedRoute><CowZones /></ProtectedRoute>} />
          <Route path="/charger-on-wheels/vehicles" element={<ProtectedRoute><CowVehicles /></ProtectedRoute>} />
          <Route path="/charger-on-wheels/units" element={<ProtectedRoute><CowUnits /></ProtectedRoute>} />
          <Route path="/charger-on-wheels/fixed-spots" element={<ProtectedRoute><CowFixedUnits /></ProtectedRoute>} />
          <Route path="/charger-on-wheels/telemetry" element={<ProtectedRoute><CowTelemetry /></ProtectedRoute>} />
          <Route path="/charger-on-wheels/pairable-chargers" element={<ProtectedRoute><CowPairableChargers /></ProtectedRoute>} />
          <Route path="/charger-on-wheels/paired-chargers" element={<ProtectedRoute><CowPairedChargers /></ProtectedRoute>} />
          <Route path="/charger-on-wheels/pricing" element={<ProtectedRoute><CowPricing /></ProtectedRoute>} />
          <Route path="/charger-on-wheels/duty-policy" element={<ProtectedRoute><CowDutyPolicyPage /></ProtectedRoute>} />
          <Route path="/charger-on-wheels/driver-board" element={<ProtectedRoute><CowDriverBoard /></ProtectedRoute>} />
          <Route path="/charger-on-wheels/van-board" element={<ProtectedRoute><CowVanBoard /></ProtectedRoute>} />
          <Route path="/notifications" element={<ProtectedRoute><NotificationCentre /></ProtectedRoute>} />
          <Route path="/charger-on-wheels/roaming-bookings" element={<ProtectedRoute><CowRoamingBookings /></ProtectedRoute>} />
          <Route path="/activity-log" element={<ProtectedRoute><CpoActivityLog /></ProtectedRoute>} />
          <Route path="/add-charger" element={<ProtectedRoute><AddChargerForm /></ProtectedRoute>} />
          <Route path="/charger-details/:chargerId" element={<ProtectedRoute><ChargerDetails /></ProtectedRoute>} />
          <Route path="/sessions" element={<ProtectedRoute><ChargerSession /></ProtectedRoute>} />
          <Route path="/charger-operations/:chargerId" element={<ChargerOperations />} />

          {/* Hub Management */}
          <Route path="/manage-hubs" element={<ProtectedRoute><ManageHub /></ProtectedRoute>} />
          <Route path="/add-hub" element={<ProtectedRoute><Addhub /></ProtectedRoute>} />
          <Route path="/hub-details/:hubId" element={<ProtectedRoute><HubwiseDetails /></ProtectedRoute>} />

          {/* Revenue Management */}
        
          <Route path="/revenue/overview" element={<ProtectedRoute><RevenueOverview /></ProtectedRoute>} />
          <Route path="/revenue/charger-on-wheels" element={<ProtectedRoute><CowRevenueManagement /></ProtectedRoute>} />
          <Route path="/revenue/charger-on-wheels/zones" element={<ProtectedRoute><CowRevenueManagement /></ProtectedRoute>} />
          <Route path="/revenue/charger-on-wheels/pricing" element={<ProtectedRoute><CowRevenueManagement /></ProtectedRoute>} />
          <Route path="/revenue/charger-on-wheels/fleet" element={<ProtectedRoute><CowRevenueManagement /></ProtectedRoute>} />
          <Route path="/revenue/customer-tariffs" element={<ProtectedRoute><CustomerTariff /></ProtectedRoute>} />
          <Route path="/revenue/add-customer-tariff" element={<ProtectedRoute><AddCustomerTariff /></ProtectedRoute>} />
          <Route path="/revenue/tax" element={<ProtectedRoute><Tax /></ProtectedRoute>} />
       <Route path="/revenue/add-gst" element={<ProtectedRoute><GSTProfile /></ProtectedRoute>} />
          <Route path="/revenue/settings" element={<ProtectedRoute><Settings /></ProtectedRoute>} />
          <Route path="/revenue/hub-tariffs" element={<ProtectedRoute><HubTariff /></ProtectedRoute>} />
      <Route path="/revenue/add-hub-tariff" element={<ProtectedRoute><AddHubTariff /></ProtectedRoute>} />
          <Route path="/revenue/create-invoice" element={<ProtectedRoute><CreateInvoice /></ProtectedRoute>} />

          {/* Customer & Vehicles */}
        
          <Route path="/customers" element={<ProtectedRoute><Customers /></ProtectedRoute>} />
          <Route path="/customer-alerts" element={<ProtectedRoute><CustomerAlerts /></ProtectedRoute>} />
          {/* Customer Groups */}
          <Route path="/customer-groups" element={<ProtectedRoute><CustomerGroups /></ProtectedRoute>} />
          <Route path="/customer-group-detail/:userGroupId" element={<ProtectedRoute><CustomerGroupDetail /></ProtectedRoute>} />
          <Route path="/add-customer-group" element={<ProtectedRoute><AddCustomerGroup /></ProtectedRoute>} />

          {/* Other Features */}
          <Route path="/alerts" element={<ProtectedRoute><Alerts /></ProtectedRoute>} />
       
         
          <Route path="/help-support" element={<ProtectedRoute><HelpandSupportPage /></ProtectedRoute>} />
          <Route path="/payment-integration" element={<ProtectedRoute><PaymentIntegration /></ProtectedRoute>} />
          <Route path="/revenue/charger-tariffs" element={<ProtectedRoute><ChargerTariff /></ProtectedRoute>} />
          <Route path="/revenue/add-charger-tariff" element={<ProtectedRoute><AddChargerTariff /></ProtectedRoute>} />
          <Route path="/app-management" element={<ProtectedRoute><AppWalletSettings/></ProtectedRoute>} />
          <Route path="/support-ticket" element={<ProtectedRoute><SupportTicket/></ProtectedRoute>} />
          <Route path="/user-access" element={<ProtectedRoute><UserAccess/></ProtectedRoute>} />
          <Route path="/add-staff" element={<ProtectedRoute><AddStaff/></ProtectedRoute>} />
          <Route path="/reports" element={<ProtectedRoute><ReportAnalytics/></ProtectedRoute>} />
            <Route path="/vehicles" element={<ProtectedRoute><Vehicles/></ProtectedRoute>} />
        </Routes>
      </AuthProvider>
    </Router>
  );
}

export default App;