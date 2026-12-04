import React from 'react';
import { useLocation } from 'react-router-dom';
import CowZones from './CowZones';
import CowVehicles from './CowVehicles';

export default function CowRevenueManagement() {
  const { pathname } = useLocation();
  return pathname.endsWith('/fleet') ? <CowVehicles revenue /> : <CowZones revenue />;
}
