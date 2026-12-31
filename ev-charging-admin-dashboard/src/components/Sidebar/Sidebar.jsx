// import React, { useState, useEffect, useMemo } from "react";
// import { Link, useLocation, useNavigate } from "react-router-dom";
// import { useAuth } from "../Authentication/AuthContext";
// import {
//   FaArrowRight,
//   FaArrowLeft,
//   FaHome,
//   FaChargingStation,
//   FaWallet,
//   FaUsers,
//   FaBalanceScale,
//   FaTools,
//   FaBell,
//   FaChartBar,
//   FaMobileAlt,
//   FaEllipsisH,
//   FaUserCircle,
//   FaSignOutAlt,
//   FaSun,
//   FaMoon,
//   FaHeadset,
//   FaQuestionCircle,
//   FaLifeRing,
//   FaCreditCard,
//   FaTicketAlt,
//   FaUserShield,
//   FaExclamationTriangle,
//   FaTruck,
//   FaChevronDown,
//   FaChevronRight,
// } from "react-icons/fa";
// import { MdElectricBolt } from "react-icons/md";

// // API Configuration — bearer + X-CPO-App-ID headers are attached centrally
// // by AuthContext.authenticatedRequest. No token handling here.
// const API_BASE_URL = process.env.REACT_APP_API_BASE_URL || 'https://dev-evcmsnew.transev.site';

// const API_CONFIG = {
//   ORGANIZATION_API: `${API_BASE_URL}/api/v1/cpo/organization`,
// };

// /* ------------------------------------------------------------------
//    Module-level org cache
//    ------------------------------------------------------------------ */
// let cachedOrgData = null;     // only set on a successful fetch
// let orgFetchPromise = null;   // in-flight dedupe across concurrent mounts

// const Sidebar = ({ isDarkMode = false, onThemeToggle }) => {
//   const [isExpanded, setIsExpanded] = useState(true);
//   const location = useLocation();
//   const navigate = useNavigate();
//   const [cowExpanded, setCowExpanded] = useState(
//     location.pathname.startsWith('/charger-on-wheels') || location.state?.fromCow === true,
//   );
//   const {
//     authenticatedRequest,
//     logout,
//     isRefreshing,
//     isAuthenticated,
//     user,
//   } = useAuth();

//   /* Derive identity directly from the context — no refetch, no flash. */
//   const userName = user?.name || 'Admin User';
//   const userEmail = user?.email || 'admin@transev.com';
//   const userRole = user?.role || '';

//   const [orgData, setOrgData] = useState(cachedOrgData);
//   const [orgLoading, setOrgLoading] = useState(!cachedOrgData);
//   const [isLoggingOut, setIsLoggingOut] = useState(false);
//   const [showLogoutConfirm, setShowLogoutConfirm] = useState(false);

//   /* ------------------------------------------------------------------
//      Menu items
//      ------------------------------------------------------------------ */
//   const allMenuItems = useMemo(() => ([
//     { name: "Dashboard", icon: FaHome, path: "/dashboard" },
//     { name: "Chargers & Sessions", icon: FaChargingStation, path: "/charger-session" },
//     {
//       name: "Charger on Wheels",
//       icon: FaTruck,
//       path: "/charger-on-wheels",
//       children: [
//         { name: "Zones & pricing", path: "/charger-on-wheels/zones", paths: ["/charger-on-wheels/zones", "/charger-on-wheels/pricing"] },
//         { name: "Fleet setup", path: "/charger-on-wheels/vehicles", paths: ["/charger-on-wheels/vehicles", "/charger-on-wheels/pairable-chargers", "/charger-on-wheels/paired-chargers"] },
//         { name: "Units & telemetry", path: "/charger-on-wheels/units", paths: ["/charger-on-wheels/units", "/charger-on-wheels/fixed-spots", "/charger-on-wheels/telemetry"] },
//         { name: "Drivers & policies", path: "/charger-on-wheels", paths: ["/charger-on-wheels", "/charger-on-wheels/driver-applications", "/charger-on-wheels/duty-policy"] },
//       ],
//     },
//     { name: "Revenue Management", icon: FaWallet, path: "/revenue/overview" },
//     { name: "Customers & Vehicles", icon: FaUsers, path: "/customers" },
//     // { name: "Load Balancing", icon: FaBalanceScale, path: "/load-balancing" },
//     // { name: "Operations & Maintenance", icon: FaTools, path: "/operations" },
//     { name: "Alerts", icon: FaBell, path: "/alerts" },
//     { name: "Reports & Analytics", icon: FaChartBar, path: "/reports" },
//     { name: "App Management", icon: FaMobileAlt, path: "/app-management" },
//     { name: "Payment Gateway", icon: FaCreditCard, path: "/payment-integration", adminOnly: true },
//     { name: "Support Tickets", icon: FaTicketAlt, path: "/support-ticket" },
//     { name: "User Access Control", icon: FaUserShield, path: "/user-access", adminOnly: true },
//     { name: "Help & Support", icon: FaHeadset, path: "/help-support" },
//   ]), []);

//   const menuItems = useMemo(() => (
//     allMenuItems.filter(item => {
//       if (item.adminOnly) return userRole === 'ADMIN';
//       return true;
//     })
//   ), [allMenuItems, userRole]);

//   useEffect(() => {
//     if (location.pathname.startsWith('/charger-on-wheels') || location.state?.fromCow === true) {
//       setCowExpanded(true);
//     }
//   }, [location.pathname, location.state]);

//   /* ------------------------------------------------------------------
//      Fetch org data — cached across mounts
//      ------------------------------------------------------------------ */
//   useEffect(() => {
//     if (!isAuthenticated) {
//       setOrgLoading(false);
//       return undefined;
//     }

//     if (cachedOrgData) {
//       setOrgData(cachedOrgData);
//       setOrgLoading(false);
//       return undefined;
//     }

//     if (orgFetchPromise) {
//       let cancelled = false;
//       orgFetchPromise
//         .then((data) => {
//           if (cancelled) return;
//           if (data) setOrgData(data);
//           setOrgLoading(false);
//         })
//         .catch(() => {
//           if (!cancelled) setOrgLoading(false);
//         });
//       return () => { cancelled = true; };
//     }

//     let cancelled = false;
//     setOrgLoading(true);

//     orgFetchPromise = authenticatedRequest(API_CONFIG.ORGANIZATION_API, { method: 'GET' })
//       .then((response) => (response.ok ? response.json() : null))
//       .then((data) => {
//         if (data && typeof data === 'object') {
//           cachedOrgData = data;
//           if (!cancelled) setOrgData(data);
//         } else if (!cancelled) {
//           setOrgData({ business_name: 'TransEV' });
//         }
//         return data;
//       })
//       .catch((error) => {
//         console.error('Error fetching organization in sidebar:', error);
//         if (!cancelled) setOrgData({ business_name: 'TransEV' });
//         return null;
//       })
//       .finally(() => {
//         orgFetchPromise = null;
//         if (!cancelled) setOrgLoading(false);
//       });

//     return () => { cancelled = true; };
//   }, [isAuthenticated, authenticatedRequest]);

//   /* ------------------------------------------------------------------
//      Logout — now two-step: open confirm modal, then actually logout
//      ------------------------------------------------------------------ */
//   const handleLogoutClick = () => {
//     if (isLoggingOut || isRefreshing) return;
//     setShowLogoutConfirm(true);
//   };

//   const handleConfirmLogout = async () => {
//     if (isLoggingOut || isRefreshing) return;

//     setIsLoggingOut(true);
//     try {
//       await logout();
//       setShowLogoutConfirm(false);
//     } catch (error) {
//       console.error('Logout error:', error);
//     } finally {
//       setIsLoggingOut(false);
//     }
//   };

//   const handleCancelLogout = () => {
//     if (isLoggingOut) return;
//     setShowLogoutConfirm(false);
//   };

//   // Close modal on Escape key
//   useEffect(() => {
//     if (!showLogoutConfirm) return undefined;
//     const onKey = (e) => {
//       if (e.key === 'Escape') handleCancelLogout();
//     };
//     window.addEventListener('keydown', onKey);
//     return () => window.removeEventListener('keydown', onKey);
//   }, [showLogoutConfirm]);

//   const getOrgName = () => {
//     if (orgData?.business_name) return orgData.business_name;
//     if (orgLoading && !cachedOrgData) return 'TransEV';
//     return 'TransEV';
//   };

//   const isDark = isDarkMode;

//   const sidebarClasses = `
//     h-screen sticky top-0 z-40 flex flex-col
//     transition-all duration-300 ease-in-out
//     bg-gradient-to-b from-green-800 via-green-700 to-green-900
//     text-white
//     ${isExpanded ? "w-64" : "w-20"}
//     shadow-2xl shadow-green-900/50
//     border-r border-green-600/30
//     flex-shrink-0
//   `;

//   return (
//     <>
//       <div className={sidebarClasses}>
//         <style>
//           {`
//             .sidebar-scroll::-webkit-scrollbar {
//               width: 4px;
//             }
//             .sidebar-scroll::-webkit-scrollbar-track {
//               background: #065f46;
//             }
//             .sidebar-scroll::-webkit-scrollbar-thumb {
//               background: #34d399;
//               border-radius: 20px;
//             }
//             .sidebar-scroll::-webkit-scrollbar-thumb:hover {
//               background: #6ee7b7;
//             }
//           `}
//         </style>

//         {/* LOGO / BRAND */}
//         <div className={`flex items-center justify-between p-4 border-b border-green-600/30 flex-shrink-0`}>
//           <div className="flex items-center gap-3 overflow-hidden">
//             <div className="relative flex-shrink-0">
//               <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-yellow-400 to-yellow-500 flex items-center justify-center shadow-lg shadow-yellow-500/30">
//                 <MdElectricBolt className="text-green-900 text-2xl" />
//               </div>
//               {isExpanded && (
//                 <span className="absolute -top-1 -right-1 w-2.5 h-2.5 rounded-full bg-yellow-400 border-2 border-green-800 animate-pulse" />
//               )}
//             </div>
//             {isExpanded && (
//               <div className="flex flex-col">
//                 <h1 className="text-2xl font-bold tracking-tight text-white">
//                   <span className="text-orange-500">Trans</span>
//                   <span className="text-green-500">EV</span>
//                 </h1>
//                 <span className="text-[10px] uppercase tracking-wider text-green-300/80">
//                   EV Management Platform
//                 </span>
//               </div>
//             )}
//           </div>

//           <button
//             onClick={() => setIsExpanded(!isExpanded)}
//             className={`p-2 rounded-lg transition-all duration-300 hover:scale-110 hover:bg-white/10 text-white flex-shrink-0`}
//           >
//             {isExpanded ? <FaArrowLeft size={14} /> : <FaArrowRight size={14} />}
//           </button>
//         </div>

//         {/* NAVIGATION */}
//         <nav className="mt-4 flex-1 px-3 overflow-y-auto max-h-[calc(100vh-220px)] sidebar-scroll">
//           <div className="space-y-1">
//             {menuItems.map((item) => {
//               const Icon = item.icon;
//               const isCowSection = Boolean(item.children);
//               const isActive = isCowSection
//                 ? location.pathname.startsWith(item.path) || (
//                   location.pathname === '/add-charger' && location.state?.fromCow === true
//                 )
//                 : location.pathname.startsWith(item.path);

//               if (isCowSection) {
//                 return (
//                   <div key={item.name}>
//                     <button
//                       type="button"
//                       onClick={() => {
//                         if (!isExpanded) {
//                           setIsExpanded(true);
//                           setCowExpanded(true);
//                         } else {
//                           setCowExpanded((open) => !open);
//                         }
//                       }}
//                       aria-expanded={isExpanded && cowExpanded}
//                       className={`
//                         group relative flex w-full items-center gap-4 rounded-xl px-4 py-3 text-left
//                         transition-all duration-200 ease-in-out
//                         ${isActive
//                           ? "bg-white/20 text-white border border-white/20 shadow-lg shadow-green-900/30"
//                           : "text-white/90 hover:bg-white/10 hover:text-white"
//                         }
//                         ${!isExpanded && "justify-center px-2"}
//                         hover:translate-x-1
//                       `}
//                     >
//                       {isActive && (
//                         <span className="absolute left-0 top-1/2 h-8 w-1 -translate-y-1/2 rounded-r-full bg-yellow-400 shadow-lg shadow-yellow-400/50" />
//                       )}
//                       <span className="relative flex-shrink-0 transition-transform duration-200 group-hover:scale-110">
//                         <Icon size={20} />
//                       </span>
//                       {isExpanded && <span className="flex-1 whitespace-nowrap text-sm font-medium">{item.name}</span>}
//                       {isExpanded ? (
//                         cowExpanded ? <FaChevronDown size={12} /> : <FaChevronRight size={12} />
//                       ) : (
//                         <span className="pointer-events-none absolute left-20 top-1/2 -translate-y-1/2 whitespace-nowrap rounded-lg border border-green-600/50 bg-green-800 px-3 py-1.5 text-xs font-medium text-white opacity-0 shadow-xl transition-all duration-200 delay-100 group-hover:opacity-100">
//                           {item.name}
//                         </span>
//                       )}
//                     </button>
//                     {isExpanded && cowExpanded && (
//                       <div className="ml-5 mt-1 space-y-1 border-l border-white/20 pl-3">
//                         {item.children.map((child) => {
//                           const childActive = (child.paths?.includes(location.pathname) || location.pathname === child.path) && (
//                             child.path !== '/add-charger' || location.state?.fromCow === true
//                           );
//                           return (
//                             <Link
//                               key={child.path}
//                               to={child.path}
//                               state={child.path === '/add-charger' ? { fromCow: true } : undefined}
//                               onClick={() => setCowExpanded(true)}
//                               className={`flex items-center gap-2 rounded-lg px-2.5 py-2 text-xs transition ${
//                                 childActive
//                                   ? "bg-white/15 font-semibold text-white"
//                                   : "text-white/75 hover:bg-white/10 hover:text-white"
//                               }`}
//                             >
//                               <span className="min-w-0 truncate">{child.name}</span>
//                             </Link>
//                           );
//                         })}
//                       </div>
//                     )}
//                   </div>
//                 );
//               }

//               return (
//                 <Link
//                   key={item.name}
//                   to={item.path}
//                   className={`
//                     group relative flex items-center gap-4 px-4 py-3 rounded-xl
//                     transition-all duration-200 ease-in-out
//                     ${isActive
//                       ? "bg-white/20 text-white border border-white/20 shadow-lg shadow-green-900/30"
//                       : "text-white/90 hover:bg-white/10 hover:text-white"
//                     }
//                     ${!isExpanded && "justify-center px-2"}
//                     hover:translate-x-1
//                   `}
//                 >
//                   {isActive && (
//                     <span className="absolute left-0 top-1/2 -translate-y-1/2 w-1 h-8 bg-yellow-400 rounded-r-full shadow-lg shadow-yellow-400/50" />
//                   )}

//                   <div
//                     className={`
//                       relative flex-shrink-0 transition-transform duration-200
//                       group-hover:scale-110
//                       ${isActive ? "text-white" : "text-white/80 group-hover:text-white"}
//                     `}
//                   >
//                     <Icon size={20} />
//                   </div>

//                   {isExpanded && (
//                     <span className={`text-sm font-medium whitespace-nowrap ${
//                       isActive ? "text-white" : "text-white/90 group-hover:text-white"
//                     }`}>
//                       {item.name}
//                     </span>
//                   )}

//                   {!isExpanded && (
//                     <span className={`
//                       absolute left-20 top-1/2 -translate-y-1/2
//                       px-3 py-1.5 rounded-lg text-xs font-medium
//                       bg-green-800 text-white border border-green-600/50
//                       shadow-xl whitespace-nowrap pointer-events-none
//                       transition-all duration-200 delay-100
//                       opacity-0 group-hover:opacity-100
//                     `}>
//                       {item.name}
//                     </span>
//                   )}
//                 </Link>
//               );
//             })}
//           </div>
//         </nav>

//         {/* FOOTER */}
//         <div className="flex-shrink-0 px-3 pb-4 space-y-3">
//           <div className="border-t border-green-600/30" />

//           <div
//             className={`
//               flex items-center gap-3 p-2.5 rounded-xl
//               transition-all duration-300
//               hover:bg-white/10
//               ${!isExpanded && "justify-center"}
//             `}
//           >
//             <div className="relative flex-shrink-0">
//               <div className="w-9 h-9 rounded-full bg-gradient-to-br from-yellow-400 to-yellow-500 flex items-center justify-center shadow-lg shadow-yellow-500/30">
//                 <FaUserCircle className="text-green-900 text-xl" />
//               </div>
//               <span className="absolute bottom-0 right-0 w-3 h-3 bg-green-400 rounded-full border-2 border-green-800" />
//             </div>

//             {isExpanded && (
//               <div className="flex-1 min-w-0">
//                 <p className="text-sm font-semibold truncate text-white">
//                   {getOrgName()}
//                 </p>
//                 <div className="flex items-center gap-1.5 mt-0.5">
//                   <span className="w-1.5 h-1.5 rounded-full bg-green-400 animate-pulse" />
//                   <span className="text-[10px] text-green-300/80 truncate">
//                     {userEmail}
//                   </span>
//                 </div>
//               </div>
//             )}

//             {isExpanded && (
//               <button
//                 onClick={handleLogoutClick}
//                 disabled={isLoggingOut || isRefreshing}
//                 className="p-1.5 rounded-lg hover:bg-white/10 text-white/80 hover:text-white transition-colors flex-shrink-0 disabled:opacity-50 disabled:cursor-not-allowed"
//                 title="Logout"
//               >
//                 {isLoggingOut || isRefreshing ? (
//                   <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
//                 ) : (
//                   <FaSignOutAlt size={14} />
//                 )}
//               </button>
//             )}
//           </div>

//           <div
//             className={`
//               flex items-center gap-2
//               ${isExpanded ? "justify-between" : "justify-center"}
//               px-2
//             `}
//           >
//             {isExpanded && (
//               <span className="text-[10px] text-green-300/60">v2.0.1</span>
//             )}

//             <button
//               onClick={onThemeToggle}
//               className={`p-2 rounded-lg transition-all duration-300 hover:scale-110 hover:bg-white/10 text-white/80 hover:text-white ${
//                 !isExpanded && "mx-auto"
//               }`}
//             >
//               {isDark ? <FaSun size={14} /> : <FaMoon size={14} />}
//             </button>

//             {isExpanded && (
//               <div className="flex items-center gap-1.5">
//                 <span className="w-1.5 h-1.5 rounded-full bg-green-400 animate-pulse" />
//                 <span className="text-[10px] text-green-300/60">Online</span>
//               </div>
//             )}
//           </div>
//         </div>
//       </div>

//       {/* ------------------------------------------------------------------
//          LOGOUT CONFIRMATION MODAL
//          ------------------------------------------------------------------ */}
//       {showLogoutConfirm && (
//         <div
//           className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-[fadeIn_0.15s_ease-out]"
//           onClick={handleCancelLogout}
//           role="dialog"
//           aria-modal="true"
//           aria-labelledby="logout-modal-title"
//         >
//           <div
//             className="w-full max-w-sm rounded-2xl bg-white dark:bg-gray-800 shadow-2xl overflow-hidden animate-[popIn_0.2s_ease-out]"
//             onClick={(e) => e.stopPropagation()}
//           >
//             {/* Header */}
//             <div className="flex flex-col items-center px-6 pt-6 pb-4">
//               <div className="w-14 h-14 rounded-full bg-red-100 dark:bg-red-500/20 flex items-center justify-center mb-3">
//                 <FaExclamationTriangle className="text-red-500 text-2xl" />
//               </div>
//               <h3
//                 id="logout-modal-title"
//                 className="text-lg font-semibold text-gray-900 dark:text-white text-center"
//               >
//                 Confirm Logout
//               </h3>
//               <p className="mt-2 text-sm text-gray-500 dark:text-gray-400 text-center">
//                 Are you sure you want to logout? You'll need to sign in again to access your account.
//               </p>
//             </div>

//             {/* Actions */}
//             <div className="flex gap-3 px-6 pb-6 pt-2">
//               <button
//                 onClick={handleCancelLogout}
//                 disabled={isLoggingOut}
//                 className="flex-1 py-2.5 rounded-xl border border-gray-300 dark:border-gray-600 text-sm font-medium text-gray-700 dark:text-gray-200 hover:bg-gray-50 dark:hover:bg-gray-700 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
//               >
//                 Cancel
//               </button>
//               <button
//                 onClick={handleConfirmLogout}
//                 disabled={isLoggingOut}
//                 className="flex-1 py-2.5 rounded-xl bg-red-600 hover:bg-red-700 text-sm font-medium text-white transition-colors flex items-center justify-center gap-2 disabled:opacity-70 disabled:cursor-not-allowed"
//               >
//                 {isLoggingOut ? (
//                   <>
//                     <div className="w-4 h-4 border-2 border-white/40 border-t-white rounded-full animate-spin" />
//                     Logging out...
//                   </>
//                 ) : (
//                   <>
//                     <FaSignOutAlt size={13} />
//                     Yes, Logout
//                   </>
//                 )}
//               </button>
//             </div>
//           </div>
//         </div>
//       )}
//     </>
//   );
// };

// export default Sidebar;


import React, { useState, useEffect, useLayoutEffect, useMemo, useCallback, useRef } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { useAuth } from "../Authentication/AuthContext";
import {
  FaArrowRight, FaArrowLeft, FaHome, FaChargingStation, FaWallet, FaUsers,
  FaBell, FaChartBar, FaMobileAlt, FaUserCircle, FaSignOutAlt, FaSun, FaMoon,
  FaHeadset, FaTicketAlt, FaUserShield, FaExclamationTriangle, FaTruck,
  FaChevronDown, FaChevronRight, FaBoxOpen, FaLayerGroup, FaIdCard,
} from "react-icons/fa";
import { MdElectricBolt } from "react-icons/md";

// ------------------------------------------------------------------
// API config
// ------------------------------------------------------------------
const API_BASE_URL = process.env.REACT_APP_API_BASE_URL || 'https://dev-evcmsnew.transev.site';

const API_CONFIG = {
  // Normal CMS org info
  ORGANIZATION_API: `${API_BASE_URL}/api/v1/cpo/organization`,
  // Effective CoW access projection for the current CPO session
  COW_ACCESS_API: `${API_BASE_URL}/api/v1/cpo/cow/access`,
};

// ------------------------------------------------------------------
// Module-level caches
// ------------------------------------------------------------------
let cachedOrgData = null;
let orgFetchPromise = null;

let cachedCowAccess = null;     // { enabled, eligible, ... } once resolved
let cowAccessPromise = null;    // in-flight dedupe
let savedSidebarScrollTop = 0;  // preserve sidebar scroll across page mounts

// ------------------------------------------------------------------
// Menu definitions
// ------------------------------------------------------------------
const CMS_MENU = [
  { name: "Dashboard", icon: FaHome, path: "/dashboard" },
  { name: "Chargers & Sessions", icon: FaChargingStation, path: "/charger-session" },
  { name: "Revenue Management", icon: FaWallet, path: "/revenue/overview" },
  { name: "Customers & Vehicles", icon: FaUsers, path: "/customers" },
  { name: "Superadmin Alerts", icon: FaExclamationTriangle, path: "/alerts" },
  { name: "Notification Centre", icon: FaBell, path: "/notifications" },
  { name: "Reports & Analytics", icon: FaChartBar, path: "/reports" },
  { name: "System Management", icon: FaMobileAlt, path: "/app-management" },
  { name: "Support Tickets", icon: FaTicketAlt, path: "/support-ticket" },
  { name: "Help & Support", icon: FaHeadset, path: "/help-support" },
  { name: "Payment Gateway", icon: FaWallet, path: "/payment-integration", adminOnly: true },
  { name: "User Access Control", icon: FaUserShield, path: "/user-access", adminOnly: true },
];

const COW_TOP_MENU = [
  { name: "Dashboard", icon: FaHome, path: "/charger-on-wheels/dashboard" },
  { name: "Chargers & Sessions", icon: FaChargingStation, path: "/charger-on-wheels/chargers-sessions", paths: ["/charger-on-wheels/chargers-sessions", "/charger-on-wheels/sessions"] },
];

const COW_BOTTOM_MENU = [
  { name: "Revenue Management", icon: FaWallet, path: "/revenue/overview" },
  { name: "Customers & Vehicles", icon: FaUsers, path: "/customers" },
  { name: "Reports & Analytics", icon: FaChartBar, path: "/reports" },
  { name: "System Management", icon: FaMobileAlt, path: "/app-management" },
  { name: "Superadmin Alerts", icon: FaExclamationTriangle, path: "/alerts" },
  { name: "Notification Centre", icon: FaBell, path: "/notifications" },
  { name: "Help & Support", icon: FaHeadset, path: "/help-support" },
  { name: "Payment Gateway", icon: FaWallet, path: "/payment-integration", adminOnly: true },
  { name: "User Access Control", icon: FaUserShield, path: "/user-access", adminOnly: true },
];

const COW_MENU = [
  {
    name: "Drivers & Policies",
    icon: FaIdCard,
    path: "/charger-on-wheels",
    paths: [
      "/charger-on-wheels/driver-board",
      "/charger-on-wheels",
      "/charger-on-wheels/duty-policy",
    ],
    children: [
      { name: "Driver Board", path: "/charger-on-wheels/driver-board" },
      { name: "Drivers", path: "/charger-on-wheels" },
      { name: "Duty Policies", path: "/charger-on-wheels/duty-policy" },
    ],
  },
  {
    name: "CoW Fleet",
    icon: FaLayerGroup,
    path: "/charger-on-wheels/zones",
    paths: [
      "/charger-on-wheels/van-board",
      "/charger-on-wheels/zones",
      "/charger-on-wheels/vehicles",
      "/charger-on-wheels/pairable-chargers",
      "/charger-on-wheels/paired-chargers",
      "/charger-on-wheels/units",
      "/charger-on-wheels/fixed-spots",
      "/charger-on-wheels/telemetry",
    ],
    children: [
      { name: "Van Board", path: "/charger-on-wheels/van-board" },
      { name: "Service Zones", path: "/charger-on-wheels/zones" },
      { name: "Service Vehicles", path: "/charger-on-wheels/vehicles" },
      { name: "CoW Chargers", path: "/charger-on-wheels/pairable-chargers" },
      { name: "CoW Units", path: "/charger-on-wheels/units" },
      { name: "Fixed Spots", path: "/charger-on-wheels/fixed-spots" },
      { name: "Telemetry", path: "/charger-on-wheels/telemetry" },
    ],
  },
  {
    name: "Bookings",
    icon: FaTruck,
    path: "/charger-on-wheels/roaming-bookings",
    paths: ["/charger-on-wheels/roaming-bookings"],
  },
  {
    name: "CoW Pricing",
    icon: FaWallet,
    path: "/charger-on-wheels/pricing",
    paths: ["/charger-on-wheels/pricing"],
  },
];

// ------------------------------------------------------------------
// Helpers
// ------------------------------------------------------------------
const isCoWPath = (pathname, state) =>
  pathname.startsWith('/charger-on-wheels') || state?.fromCow === true;

const SHARED_COW_ROUTES = [
  '/customers',
  '/vehicles',
  '/customer-alerts',
  '/customer-groups',
  '/add-customer-group',
  '/revenue',
  '/reports',
  '/app-management',
  '/alerts',
  '/notifications',
  '/help-support',
  '/payment-integration',
  '/user-access',
  '/profile',
  '/organization',
  '/support-ticket',
];

const isSharedCowRoute = (pathname) =>
  SHARED_COW_ROUTES.some((prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`));

// CoW access is only "on" when BOTH enabled AND eligible are true.
const resolveCowAccess = (body) => ({
  enabled: body?.enabled === true,
  eligible: body?.eligible === true,
  cpoId: body?.cpo_id ?? null,
  permissions: Array.isArray(body?.effective_permissions) ? body.effective_permissions : [],
});

const isCowUsable = (access) =>
  Boolean(access && access.enabled && access.eligible);

// ------------------------------------------------------------------
// Component
// ------------------------------------------------------------------
const Sidebar = ({ isDarkMode = false, onThemeToggle }) => {
  const [isExpanded, setIsExpanded] = useState(true);
  const navRef = useRef(null);
  const location = useLocation();
  const navigate = useNavigate();
  const { authenticatedRequest, logout, isRefreshing, isAuthenticated, user } = useAuth();

  const userEmail = user?.email || 'admin@transev.com';
  const userRole = user?.role || '';

  const [orgData, setOrgData] = useState(cachedOrgData);
  const [isLoggingOut, setIsLoggingOut] = useState(false);
  const [showLogoutConfirm, setShowLogoutConfirm] = useState(false);

  // 'loading' | 'enabled' | 'disabled'
  const [cowEntitlement, setCowEntitlement] = useState('loading');

  const [openProduct, setOpenProduct] = useState(() => {
    if (isCoWPath(location.pathname, location.state)) return 'cow';
    if (location.state?.fromCms === true) return 'cms';
    if (isSharedCowRoute(location.pathname) && sessionStorage.getItem('sidebarProductMode') === 'cow') {
      return 'cow';
    }
    return 'cms';
  });
  const [cowGroupOpen, setCowGroupOpen] = useState(() =>
    COW_MENU.reduce((acc, g) => ({
      ...acc,
      [g.name]: Boolean(g.paths?.some((p) => location.pathname === p)),
    }), {})
  );

  // ------------------------- org fetch (CMS brand info) -------------------------
  useEffect(() => {
    if (!isAuthenticated) { return undefined; }
    if (cachedOrgData) { setOrgData(cachedOrgData); return undefined; }

    if (orgFetchPromise) {
      let cancelled = false;
      orgFetchPromise
        .then((d) => { if (!cancelled && d) setOrgData(d); })
        .catch(() => {});
      return () => { cancelled = true; };
    }

    let cancelled = false;
    orgFetchPromise = authenticatedRequest(API_CONFIG.ORGANIZATION_API, { method: 'GET' })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (d && typeof d === 'object') { cachedOrgData = d; if (!cancelled) setOrgData(d); }
        else if (!cancelled) setOrgData({ business_name: 'TransEV' });
        return d;
      })
      .catch(() => { if (!cancelled) setOrgData({ business_name: 'TransEV' }); return null; })
      .finally(() => { orgFetchPromise = null; });

    return () => { cancelled = true; };
  }, [isAuthenticated, authenticatedRequest]);

  // ------------------------- CoW access fetch -------------------------
  useEffect(() => {
    if (!isAuthenticated) {
      setCowEntitlement('disabled');
      return undefined;
    }

    // Use cached access if we already have it
    if (cachedCowAccess) {
      setCowEntitlement(isCowUsable(cachedCowAccess) ? 'enabled' : 'disabled');
      return undefined;
    }

    // Dedupe concurrent mounts
    if (cowAccessPromise) {
      let cancelled = false;
      cowAccessPromise
        .then((access) => {
          if (!cancelled) setCowEntitlement(isCowUsable(access) ? 'enabled' : 'disabled');
        })
        .catch(() => { if (!cancelled) setCowEntitlement('disabled'); });
      return () => { cancelled = true; };
    }

    let cancelled = false;
    cowAccessPromise = authenticatedRequest(API_CONFIG.COW_ACCESS_API, { method: 'GET' })
      .then(async (res) => {
        if (!res || !res.ok) return null; // 401/403/500 -> no CoW
        let body = null;
        try { body = await res.json(); } catch { body = null; }
        return body ? resolveCowAccess(body) : null;
      })
      .catch(() => null)
      .then((access) => {
        cachedCowAccess = access; // cache even null so we don't refetch on every mount
        cowAccessPromise = null;
        return access;
      });

    cowAccessPromise
      .then((access) => {
        if (!cancelled) setCowEntitlement(isCowUsable(access) ? 'enabled' : 'disabled');
      })
      .catch(() => { if (!cancelled) setCowEntitlement('disabled'); });

    return () => { cancelled = true; };
  }, [isAuthenticated, authenticatedRequest]);

  // ------------------------- route guard -------------------------
  useEffect(() => {
    if (cowEntitlement === 'disabled' && isCoWPath(location.pathname, location.state)) {
      navigate('/dashboard', { replace: true });
    }
  }, [cowEntitlement, location.pathname, location.state, navigate]);

  // ------------------------- open correct panel on nav -------------------------
  useEffect(() => {
    if (cowEntitlement !== 'enabled') return;
    if (isCoWPath(location.pathname, location.state)) {
      sessionStorage.setItem('sidebarProductMode', 'cow');
      setOpenProduct('cow');
      setCowGroupOpen(
        COW_MENU.reduce((acc, g) => ({
          ...acc,
          [g.name]: Boolean(g.paths?.some((p) => location.pathname === p)),
        }), {})
      );
    } else if (location.state?.fromCms === true || !isSharedCowRoute(location.pathname)) {
      sessionStorage.setItem('sidebarProductMode', 'cms');
      setOpenProduct('cms');
    } else if (sessionStorage.getItem('sidebarProductMode') === 'cow') {
      setOpenProduct('cow');
    }
  }, [location.pathname, location.state, cowEntitlement]);

  useLayoutEffect(() => {
    if (navRef.current && savedSidebarScrollTop > 0) {
      navRef.current.scrollTop = savedSidebarScrollTop;
    }
  }, [openProduct, cowEntitlement, location.pathname]);

  // ------------------------- logout -------------------------
  const handleLogoutClick = () => {
    if (isLoggingOut || isRefreshing) return;
    setShowLogoutConfirm(true);
  };

  const handleConfirmLogout = async () => {
    if (isLoggingOut || isRefreshing) return;
    setIsLoggingOut(true);
    try {
      await logout();
      setShowLogoutConfirm(false);
    } catch (error) {
      console.error('Logout error:', error);
    } finally {
      setIsLoggingOut(false);
    }
  };

  const handleCancelLogout = useCallback(() => {
    if (isLoggingOut) return;
    setShowLogoutConfirm(false);
  }, [isLoggingOut]);

  useEffect(() => {
    if (!showLogoutConfirm) return undefined;
    const onKey = (e) => { if (e.key === 'Escape') handleCancelLogout(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [showLogoutConfirm, handleCancelLogout]);

  const getOrgName = () => orgData?.business_name || 'TransEV';
  const isDark = isDarkMode;

  const visibleCms = useMemo(
    () => CMS_MENU.filter((i) => !i.adminOnly || userRole === 'ADMIN'),
    [userRole]
  );

  const canShowCms = true;
  const canShowCow = cowEntitlement === 'enabled';

  const toggleCowGroup = useCallback((groupName) => {
    setCowGroupOpen((prev) => ({ ...prev, [groupName]: !prev[groupName] }));
  }, []);

  // ------------------------- styles (ORIGINAL GREEN/YELLOW) -------------------------
  const sidebarClasses = `
    h-screen sticky top-0 z-40 flex flex-col
    transition-all duration-300 ease-in-out
    bg-gradient-to-b from-green-800 via-green-700 to-green-900
    text-white
    ${isExpanded ? "w-64" : "w-20"}
    shadow-2xl shadow-green-900/50
    border-r border-green-600/30
    flex-shrink-0
  `;

  return (
    <>
      <div className={sidebarClasses}>
        <style>{`
          .sidebar-scroll::-webkit-scrollbar { width: 4px; }
          .sidebar-scroll::-webkit-scrollbar-track { background: #065f46; }
          .sidebar-scroll::-webkit-scrollbar-thumb { background: #34d399; border-radius: 20px; }
          .sidebar-scroll::-webkit-scrollbar-thumb:hover { background: #6ee7b7; }
        `}</style>

        {/* ---------- BRAND ---------- */}
        <div className="flex items-center justify-between p-4 border-b border-green-600/30 flex-shrink-0">
          <div className="flex items-center gap-3 overflow-hidden">
            <div className="relative flex-shrink-0">
              <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-yellow-400 to-yellow-500 flex items-center justify-center shadow-lg shadow-yellow-500/30">
                <MdElectricBolt className="text-green-900 text-2xl" />
              </div>
              {isExpanded && (
                <span className="absolute -top-1 -right-1 w-2.5 h-2.5 rounded-full bg-yellow-400 border-2 border-green-800 animate-pulse" />
              )}
            </div>
            {isExpanded && (
              <div className="flex flex-col">
                <h1 className="text-2xl font-bold tracking-tight text-white">
                  <span className="text-orange-500">Trans</span>
                  <span className="text-green-500">EV</span>
                </h1>
                <span className="text-[10px] uppercase tracking-wider text-green-300/80">
                  EV Management Platform
                </span>
              </div>
            )}
          </div>
          <button
            onClick={() => setIsExpanded((v) => !v)}
            className="p-2 rounded-lg transition-all duration-300 hover:scale-110 hover:bg-white/10 text-white flex-shrink-0"
            aria-label={isExpanded ? "Collapse sidebar" : "Expand sidebar"}
          >
            {isExpanded ? <FaArrowLeft size={14} /> : <FaArrowRight size={14} />}
          </button>
        </div>

        {/* ---------- PRODUCT SWITCHER (only when CoW enabled & eligible) ---------- */}
        {isExpanded && canShowCow && (
          <div className="px-3 pt-3 flex-shrink-0">
            <div className="grid grid-cols-2 gap-1 rounded-xl bg-green-900/40 p-1 border border-green-600/30">
              <button
                onClick={() => {
                  setOpenProduct('cms');
                  if (location.pathname === '/charger-on-wheels/chargers-sessions') {
                    navigate('/charger-session', { state: { fromCms: true } });
                  } else if (location.pathname === '/charger-on-wheels/sessions') {
                    navigate('/sessions', { state: { fromCms: true } });
                  } else if (location.pathname.startsWith('/charger-on-wheels')) {
                    navigate('/dashboard', { state: { fromCms: true } });
                  } else if (location.state?.fromCow) {
                    navigate(location.pathname, { state: { fromCms: true }, replace: true });
                  }
                }}
                className={`flex items-center justify-center gap-1.5 rounded-lg px-2 py-1.5 text-xs font-medium transition ${
                  openProduct === 'cms'
                    ? 'bg-yellow-400 text-green-900 shadow'
                    : 'text-green-200 hover:text-white'
                }`}
              >
                <FaBoxOpen size={11} /> CMS
              </button>
              <button
                onClick={() => {
                  setOpenProduct('cow');
                  if (location.pathname === '/dashboard') {
                    navigate('/charger-on-wheels/dashboard');
                  } else if (location.pathname === '/charger-session') {
                    navigate('/charger-on-wheels/chargers-sessions');
                  } else if (location.pathname === '/sessions') {
                    navigate('/charger-on-wheels/sessions');
                  } else if (!isCoWPath(location.pathname, location.state)) {
                    navigate(location.pathname, { state: { fromCow: true }, replace: true });
                  }
                }}
                className={`flex items-center justify-center gap-1.5 rounded-lg px-2 py-1.5 text-xs font-medium transition ${
                  openProduct === 'cow'
                    ? 'bg-yellow-400 text-green-900 shadow'
                    : 'text-green-200 hover:text-white'
                }`}
              >
                <FaTruck size={11} /> CoW
              </button>
            </div>
          </div>
        )}

        {/* ---------- NAV ---------- */}
        <nav
          ref={navRef}
          onScroll={(e) => {
            savedSidebarScrollTop = e.currentTarget.scrollTop;
          }}
          className="mt-4 flex-1 px-3 overflow-y-auto max-h-[calc(100vh-260px)] sidebar-scroll"
        >
          {/* ============ CMS SECTION ============ */}
          {canShowCms && (!isExpanded || openProduct === 'cms') && (
            <div className="space-y-1">
              {isExpanded && (
                <div className="flex items-center gap-2 px-2 mb-1">
                  <span className="text-[10px] font-semibold uppercase tracking-wider text-green-300/80">
                    Normal CMS
                  </span>
                  <div className="flex-1 h-px bg-green-600/40" />
                </div>
              )}
              {visibleCms.map((item) => {
                const Icon = item.icon;
                const isActive = location.pathname.startsWith(item.path);
                return (
                  <Link
                    key={item.name}
                    to={item.path}
                    state={{ fromCms: true }}
                    onClick={() => setOpenProduct('cms')}
                    className={`group relative flex items-center gap-4 px-4 py-3 rounded-xl transition-all duration-200 ease-in-out ${
                      isActive
                        ? "bg-white/20 text-white border border-white/20 shadow-lg shadow-green-900/30"
                        : "text-white/90 hover:bg-white/10 hover:text-white"
                    } ${!isExpanded && "justify-center px-2"} hover:translate-x-1`}
                  >
                    {isActive && (
                      <span className="absolute left-0 top-1/2 -translate-y-1/2 w-1 h-8 bg-yellow-400 rounded-r-full shadow-lg shadow-yellow-400/50" />
                    )}
                    <Icon size={20} className="flex-shrink-0" />
                    {isExpanded && (
                      <span className="text-sm font-medium whitespace-nowrap truncate">{item.name}</span>
                    )}
                    {!isExpanded && (
                      <span className="pointer-events-none absolute left-20 top-1/2 -translate-y-1/2 whitespace-nowrap rounded-lg border border-green-600/50 bg-green-800 px-3 py-1.5 text-xs font-medium text-white opacity-0 shadow-xl transition-all duration-200 delay-100 group-hover:opacity-100">
                        {item.name}
                      </span>
                    )}
                  </Link>
                );
              })}
            </div>
          )}

          {/* ============ COW SECTION ============ */}
          {canShowCow && (!isExpanded || openProduct === 'cow') && (
            <div className={`space-y-1 ${canShowCms && isExpanded && openProduct === 'cow' ? 'mt-4' : ''}`}>
              {isExpanded && (
                <div className="flex items-center gap-2 px-2 mb-1">
                  <span className="text-[10px] font-semibold uppercase tracking-wider text-yellow-300/90">
                    Charger on Wheels
                  </span>
                  <div className="flex-1 h-px bg-yellow-400/30" />
                </div>
              )}

              {COW_TOP_MENU.map((item) => {
                const Icon = item.icon;
                const isActive = item.paths
                  ? item.paths.some((p) => location.pathname.startsWith(p))
                  : location.pathname.startsWith(item.path);
                return (
                  <Link
                    key={`cow-top-${item.name}`}
                    to={item.path}
                    onClick={() => setOpenProduct('cow')}
                    className={`group relative flex items-center gap-4 px-4 py-3 rounded-xl transition-all duration-200 ease-in-out ${
                      isActive
                        ? "bg-white/20 text-white border border-white/20 shadow-lg shadow-green-900/30"
                        : "text-white/90 hover:bg-white/10 hover:text-white"
                    } ${!isExpanded && "justify-center px-2"} hover:translate-x-1`}
                  >
                    {isActive && (
                      <span className="absolute left-0 top-1/2 -translate-y-1/2 w-1 h-8 bg-yellow-400 rounded-r-full shadow-lg shadow-yellow-400/50" />
                    )}
                    <Icon size={20} className="flex-shrink-0" />
                    {isExpanded && (
                      <span className="text-sm font-medium whitespace-nowrap truncate">{item.name}</span>
                    )}
                    {!isExpanded && (
                      <span className="pointer-events-none absolute left-20 top-1/2 -translate-y-1/2 whitespace-nowrap rounded-lg border border-green-600/50 bg-green-800 px-3 py-1.5 text-xs font-medium text-white opacity-0 shadow-xl transition-all duration-200 delay-100 group-hover:opacity-100">
                        {item.name}
                      </span>
                    )}
                  </Link>
                );
              })}

              {COW_MENU.map((group) => {
                const GIcon = group.icon;
                const hasChildren = Array.isArray(group.children) && group.children.length > 0;
                const groupActive = group.paths?.some((p) => location.pathname === p) || location.pathname === group.path;
                const open = cowGroupOpen[group.name] ?? false;

                if (!hasChildren) {
                  return (
                    <Link
                      key={group.name}
                      to={group.path}
                      className={`group relative flex w-full items-center gap-4 rounded-xl px-4 py-3 text-left transition-all duration-200 ${
                        groupActive
                          ? "bg-white/20 text-white border border-white/20 shadow-lg shadow-green-900/30"
                          : "text-white/90 hover:bg-white/10 hover:text-white"
                      } ${!isExpanded && "justify-center px-2"} hover:translate-x-1`}
                    >
                      {groupActive && (
                        <span className="absolute left-0 top-1/2 -translate-y-1/2 w-1 h-8 bg-yellow-400 rounded-r-full shadow-lg shadow-yellow-400/50" />
                      )}
                      <GIcon size={20} className="flex-shrink-0" />
                      {isExpanded && (
                        <span className="flex-1 text-sm font-medium whitespace-nowrap truncate">{group.name}</span>
                      )}
                      {!isExpanded && (
                        <span className="pointer-events-none absolute left-20 top-1/2 -translate-y-1/2 whitespace-nowrap rounded-lg border border-green-600/50 bg-green-800 px-3 py-1.5 text-xs font-medium text-white opacity-0 shadow-xl transition-all duration-200 delay-100 group-hover:opacity-100">
                          {group.name}
                        </span>
                      )}
                    </Link>
                  );
                }

                return (
                  <div key={group.name}>
                    <button
                      type="button"
                      onClick={() => {
                        if (!isExpanded) {
                          navigate(group.path);
                          return;
                        }
                        toggleCowGroup(group.name);
                      }}
                      className={`group relative flex w-full items-center gap-4 rounded-xl px-4 py-3 text-left transition-all duration-200 ${
                        groupActive
                          ? "bg-white/20 text-white border border-white/20 shadow-lg shadow-green-900/30"
                          : "text-white/90 hover:bg-white/10 hover:text-white"
                      } ${!isExpanded && "justify-center px-2"} hover:translate-x-1`}
                    >
                      {groupActive && (
                        <span className="absolute left-0 top-1/2 -translate-y-1/2 w-1 h-8 bg-yellow-400 rounded-r-full shadow-lg shadow-yellow-400/50" />
                      )}
                      <GIcon size={20} className="flex-shrink-0" />
                      {isExpanded && (
                        <>
                          <span className="flex-1 text-sm font-medium whitespace-nowrap truncate">{group.name}</span>
                          {open ? <FaChevronDown size={12} /> : <FaChevronRight size={12} />}
                        </>
                      )}
                      {!isExpanded && (
                        <span className="pointer-events-none absolute left-20 top-1/2 -translate-y-1/2 whitespace-nowrap rounded-lg border border-green-600/50 bg-green-800 px-3 py-1.5 text-xs font-medium text-white opacity-0 shadow-xl transition-all duration-200 delay-100 group-hover:opacity-100">
                          {group.name}
                        </span>
                      )}
                    </button>
                    {isExpanded && open && (
                      <div className="ml-6 mt-1 space-y-1 border-l border-white/20 pl-3">
                        {group.children.map((child) => {
                          const childActive = location.pathname === child.path;
                          return (
                            <Link
                              key={child.path}
                              to={child.path}
                              state={child.state}
                              className={`block truncate rounded-lg px-3 py-2 text-[13px] transition ${
                                childActive
                                  ? "bg-white/20 text-white font-semibold"
                                  : "text-white/80 hover:bg-white/10 hover:text-white"
                              }`}
                            >
                              {child.name}
                            </Link>
                          );
                        })}
                      </div>
                    )}
                  </div>
                );
              })}

              {COW_BOTTOM_MENU.filter((item) => !item.adminOnly || userRole === 'ADMIN').map((item) => {
                const Icon = item.icon;
                const isActive = location.pathname.startsWith(item.path);
                return (
                  <Link
                    key={`cow-bottom-${item.name}`}
                    to={item.path}
                    state={{ fromCow: true }}
                    onClick={() => setOpenProduct('cow')}
                    className={`group relative flex items-center gap-4 px-4 py-3 rounded-xl transition-all duration-200 ease-in-out ${
                      isActive
                        ? "bg-white/20 text-white border border-white/20 shadow-lg shadow-green-900/30"
                        : "text-white/90 hover:bg-white/10 hover:text-white"
                    } ${!isExpanded && "justify-center px-2"} hover:translate-x-1`}
                  >
                    {isActive && (
                      <span className="absolute left-0 top-1/2 -translate-y-1/2 w-1 h-8 bg-yellow-400 rounded-r-full shadow-lg shadow-yellow-400/50" />
                    )}
                    <Icon size={20} className="flex-shrink-0" />
                    {isExpanded && (
                      <span className="text-sm font-medium whitespace-nowrap truncate">{item.name}</span>
                    )}
                    {!isExpanded && (
                      <span className="pointer-events-none absolute left-20 top-1/2 -translate-y-1/2 whitespace-nowrap rounded-lg border border-green-600/50 bg-green-800 px-3 py-1.5 text-xs font-medium text-white opacity-0 shadow-xl transition-all duration-200 delay-100 group-hover:opacity-100">
                        {item.name}
                      </span>
                    )}
                  </Link>
                );
              })}
            </div>
          )}
        </nav>

        {/* ---------- FOOTER ---------- */}
        <div className="flex-shrink-0 px-3 pb-4 space-y-3">
          <div className="border-t border-green-600/30" />

          <div
            className={`flex items-center gap-3 p-2.5 rounded-xl transition-all duration-300 hover:bg-white/10 ${
              !isExpanded && "justify-center"
            }`}
          >
            <div className="relative flex-shrink-0">
              <div className="w-9 h-9 rounded-full bg-gradient-to-br from-yellow-400 to-yellow-500 flex items-center justify-center shadow-lg shadow-yellow-500/30">
                <FaUserCircle className="text-green-900 text-xl" />
              </div>
              <span className="absolute bottom-0 right-0 w-3 h-3 bg-green-400 rounded-full border-2 border-green-800" />
            </div>

            {isExpanded && (
              <>
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-semibold truncate text-white">{getOrgName()}</p>
                  <div className="flex items-center gap-1.5 mt-0.5">
                    <span className="w-1.5 h-1.5 rounded-full bg-green-400 animate-pulse" />
                    <span className="text-[10px] text-green-300/80 truncate">{userEmail}</span>
                  </div>
                </div>
                <button
                  onClick={handleLogoutClick}
                  disabled={isLoggingOut || isRefreshing}
                  className="p-1.5 rounded-lg hover:bg-white/10 text-white/80 hover:text-white transition-colors flex-shrink-0 disabled:opacity-50 disabled:cursor-not-allowed"
                  title="Logout"
                >
                  {isLoggingOut || isRefreshing ? (
                    <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                  ) : (
                    <FaSignOutAlt size={14} />
                  )}
                </button>
              </>
            )}
          </div>

          <div className={`flex items-center gap-2 ${isExpanded ? "justify-between" : "justify-center"} px-2`}>
            {isExpanded && <span className="text-[10px] text-green-300/60">v2.0.1</span>}
            <button
              onClick={onThemeToggle}
              className={`p-2 rounded-lg transition-all duration-300 hover:scale-110 hover:bg-white/10 text-white/80 hover:text-white ${
                !isExpanded && "mx-auto"
              }`}
            >
              {isDark ? <FaSun size={14} /> : <FaMoon size={14} />}
            </button>
            {isExpanded && (
              <div className="flex items-center gap-1.5">
                <span className="w-1.5 h-1.5 rounded-full bg-green-400 animate-pulse" />
                <span className="text-[10px] text-green-300/60">Online</span>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* ---------- LOGOUT MODAL ---------- */}
      {showLogoutConfirm && (
        <div
          className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm"
          onClick={handleCancelLogout}
          role="dialog"
          aria-modal="true"
          aria-labelledby="logout-modal-title"
        >
          <div
            className="w-full max-w-sm rounded-2xl bg-white dark:bg-gray-800 shadow-2xl overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex flex-col items-center px-6 pt-6 pb-4">
              <div className="w-14 h-14 rounded-full bg-red-100 dark:bg-red-500/20 flex items-center justify-center mb-3">
                <FaExclamationTriangle className="text-red-500 text-2xl" />
              </div>
              <h3 id="logout-modal-title" className="text-lg font-semibold text-gray-900 dark:text-white text-center">
                Confirm Logout
              </h3>
              <p className="mt-2 text-sm text-gray-500 dark:text-gray-400 text-center">
                Are you sure you want to logout? You'll need to sign in again to access your account.
              </p>
            </div>
            <div className="flex gap-3 px-6 pb-6 pt-2">
              <button
                onClick={handleCancelLogout}
                disabled={isLoggingOut}
                className="flex-1 py-2.5 rounded-xl border border-gray-300 dark:border-gray-600 text-sm font-medium text-gray-700 dark:text-gray-200 hover:bg-gray-50 dark:hover:bg-gray-700 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
              >
                Cancel
              </button>
              <button
                onClick={handleConfirmLogout}
                disabled={isLoggingOut}
                className="flex-1 py-2.5 rounded-xl bg-red-600 hover:bg-red-700 text-sm font-medium text-white transition-colors flex items-center justify-center gap-2 disabled:opacity-70 disabled:cursor-not-allowed"
              >
                {isLoggingOut ? (
                  <>
                    <div className="w-4 h-4 border-2 border-white/40 border-t-white rounded-full animate-spin" />
                    Logging out...
                  </>
                ) : (
                  <>
                    <FaSignOutAlt size={13} /> Yes, Logout
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
};

export default Sidebar;