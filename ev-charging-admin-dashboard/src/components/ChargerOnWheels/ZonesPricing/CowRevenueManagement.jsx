import React from 'react';
import { useLocation } from 'react-router-dom';
import CowZones from './CowZones';
import CowVehicles from '../FleetSetup/CowVehicles';
import CowPricing from './CowPricing';

export default function CowRevenueManagement() {
  const { pathname } = useLocation();
  if (pathname.endsWith('/fleet')) return <CowVehicles revenue />;
  if (pathname.endsWith('/pricing')) return <CowPricing revenue />;
  return <CowZones revenue />;
}
