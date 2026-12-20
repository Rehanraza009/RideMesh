// ==============================================================================
// SCREEN 25: MODE-AWARE SUSTAINABILITY & DRIVER EARNINGS
// Meets Section 27 (Passenger Impact) & Section 28 (Driver Earnings) requirements:
// In Driver Mode:
// - Header: Earnings
// - ₹2,480 Total earnings
// - Tabs: Weekly | Monthly | Yearly
// - Simple earnings chart
// - Completed rides, Passengers served, Average contribution
// In Passenger Mode:
// - Header: Your Impact
// - 24 Shared Rides, 42.8 kg CO₂ Saved, 18.2 L Fuel Saved, ₹1,240 Money Saved
// - Simple CO₂ reduction chart
// ==============================================================================
import React, { useState } from 'react';
import { useRideMesh } from '../../context/RideMeshContext';
import { AndroidStatusBar } from '../common/AndroidStatusBar';
import { ScreenHeader } from '../common/ScreenHeader';
import { AndroidBottomNav } from '../common/AndroidBottomNav';
import {
  Leaf,
  Droplets,
  IndianRupee,
  Car
} from 'lucide-react';
import { isCaptainApproved, getCaptainAccountState } from '../../services/captainService';
import { CaptainEarningsDashboard } from '../captain/CaptainEarningsDashboard';

export const Screen25_SustainabilityDashboard = () => {
  const {
    sustainabilityData,
    activeMode,
    goToScreen,
    user,
    driverRides = [],
    driverRequests = [],
    driverEarningsRecords = [],
    driverPayments = [],
    driverEarningsDataset = null,
    driverSummarySyncing = false,
    refreshCaptainEarningsSummary,
    driverEarningsLoading = false,
    driverEarningsError = '',
    driverPaymentsError = '',
    openTransactionDetails
  } = useRideMesh();
  const [period, setPeriod] = useState('weekly');
  const [isApprovedCaptain, setIsApprovedCaptain] = useState(() => isCaptainApproved(user));

  const isDriver = activeMode === 'driver';

  React.useEffect(() => {
    let active = true;
    if (!isDriver || !user?.uid) return undefined;
    getCaptainAccountState(user.uid)
      .then((state) => {
        if (active && state?.accessState) {
          setIsApprovedCaptain(Boolean(state.accessState.isApproved));
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [isDriver, user?.uid]);

  return (
    <div style={{ width: '100%', height: '100%', display: 'flex', flexDirection: 'column', background: 'var(--rm-bg)', justifyContent: 'space-between', overflow: 'hidden' }}>
      <div style={{ flex: 1, minHeight: 0, overflowY: 'auto', overflowX: 'hidden', paddingBottom: 16 }}>
        <AndroidStatusBar />
        <ScreenHeader
          title={isDriver ? 'Captain Earnings' : 'Your Impact'}
          showBack={true}
          onBack={() => goToScreen(isDriver ? 22 : 8)}
        />

        {!isDriver && (
          <div style={{ display: 'flex', gap: 8, padding: '10px 20px 14px 20px' }}>
            {['Weekly', 'Monthly', 'Yearly'].map(p => (
              <button
                key={p}
                onClick={() => setPeriod(p.toLowerCase())}
                className={`rm-chip ${period === p.toLowerCase() ? 'active' : ''}`}
                style={{ flex: 1, justifyContent: 'center', padding: '7px 0', fontSize: '0.78rem', fontWeight: '700' }}
              >
                {p}
              </button>
            ))}
          </div>
        )}

        {isDriver ? (
          <div style={{ paddingTop: 10 }}>
            <CaptainEarningsDashboard
              user={user}
              isApprovedCaptain={isApprovedCaptain}
              driverRides={driverRides}
              driverRequests={driverRequests}
              driverEarningsRecords={driverEarningsRecords}
              driverPayments={driverPayments}
              driverEarningsDataset={driverEarningsDataset}
              driverSummarySyncing={driverSummarySyncing}
              onRefreshSummary={refreshCaptainEarningsSummary}
              driverEarningsLoading={driverEarningsLoading}
              driverEarningsError={driverEarningsError}
              driverPaymentsError={driverPaymentsError}
              onGoToVerification={() => goToScreen(37)}
              onOpenTransactionDetails={openTransactionDetails}
            />
          </div>
        ) : (
          /* ======================================================== */
          /* PASSENGER MODE: SUSTAINABILITY & IMPACT (Section 27)    */
          /* ======================================================== */
          <div style={{ padding: '0 20px', display: 'flex', flexDirection: 'column', gap: 14 }}>
            {/* 4 Impact Metrics Grid */}
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
              {/* Shared Rides */}
              <div className="rm-card" style={{ padding: '16px' }}>
                <div style={{ width: 34, height: 34, borderRadius: 10, background: '#ECFDF5', color: '#059669', display: 'flex', alignItems: 'center', justifyContent: 'center', marginBottom: 8 }}>
                  <Car size={18} />
                </div>
                <div style={{ fontSize: '1.5rem', fontWeight: '800', color: 'var(--rm-text-primary)' }}>
                  {sustainabilityData.sharedRides || 24}
                </div>
                <div style={{ fontSize: '0.74rem', color: 'var(--rm-text-muted)', marginTop: 2 }}>Shared Rides</div>
              </div>

              {/* CO2 Saved */}
              <div className="rm-card" style={{ padding: '16px' }}>
                <div style={{ width: 34, height: 34, borderRadius: 10, background: '#ECFDF5', color: '#059669', display: 'flex', alignItems: 'center', justifyContent: 'center', marginBottom: 8 }}>
                  <Leaf size={18} />
                </div>
                <div style={{ fontSize: '1.5rem', fontWeight: '800', color: '#059669' }}>
                  {sustainabilityData.co2SavedKg || 42.8} kg
                </div>
                <div style={{ fontSize: '0.74rem', color: 'var(--rm-text-muted)', marginTop: 2 }}>CO₂ Saved</div>
              </div>

              {/* Fuel Saved */}
              <div className="rm-card" style={{ padding: '16px' }}>
                <div style={{ width: 34, height: 34, borderRadius: 10, background: '#E0F2FE', color: '#0284C7', display: 'flex', alignItems: 'center', justifyContent: 'center', marginBottom: 8 }}>
                  <Droplets size={18} />
                </div>
                <div style={{ fontSize: '1.5rem', fontWeight: '800', color: '#0284C7' }}>
                  {sustainabilityData.fuelSavedL || 18.2} L
                </div>
                <div style={{ fontSize: '0.74rem', color: 'var(--rm-text-muted)', marginTop: 2 }}>Fuel Saved</div>
              </div>

              {/* Money Saved */}
              <div className="rm-card" style={{ padding: '16px' }}>
                <div style={{ width: 34, height: 34, borderRadius: 10, background: '#FEF3C7', color: '#B45309', display: 'flex', alignItems: 'center', justifyContent: 'center', marginBottom: 8 }}>
                  <IndianRupee size={18} />
                </div>
                <div style={{ fontSize: '1.5rem', fontWeight: '800', color: '#B45309' }}>
                  ₹{sustainabilityData.moneySavedInr || '1,240'}
                </div>
                <div style={{ fontSize: '0.74rem', color: 'var(--rm-text-muted)', marginTop: 2 }}>Money Saved</div>
              </div>
            </div>

            {/* Weekly Savings Bar Chart */}
            <div className="rm-card" style={{ padding: '18px' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 }}>
                <span style={{ fontSize: '0.86rem', fontWeight: '800', color: 'var(--rm-text-primary)' }}>
                  CO₂ Reduction (kg)
                </span>
                <span style={{ fontSize: '0.72rem', color: '#059669', fontWeight: '700' }}>
                  +14% this week
                </span>
              </div>

              <div style={{ display: 'flex', alignItems: 'flex-end', justifyContent: 'space-between', height: 110, padding: '0 4px 6px 4px', borderBottom: '1px solid var(--rm-border)' }}>
                {sustainabilityData.weeklyChart.map(bar => {
                  const heightPercent = (bar.val / 12) * 100;
                  return (
                    <div key={bar.day} style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 6, flex: 1 }}>
                      <div
                        style={{
                          width: 22,
                          height: `${Math.max(8, heightPercent)}%`,
                          background: bar.val > 0 ? 'linear-gradient(180deg, #10B981 0%, #059669 100%)' : 'var(--rm-border-subtle)',
                          borderRadius: 6,
                          boxShadow: bar.val > 0 ? '0 2px 6px rgba(16, 185, 129, 0.3)' : 'none'
                        }}
                      />
                      <span style={{ fontSize: '0.66rem', color: 'var(--rm-text-muted)', fontWeight: '600' }}>
                        {bar.day}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Impact Banner */}
            <div
              className="rm-card rm-card-highlight"
              style={{ padding: '16px', display: 'flex', alignItems: 'center', gap: 12 }}
            >
              <div style={{ width: 38, height: 38, borderRadius: 12, background: '#059669', color: 'white', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                <Leaf size={20} />
              </div>
              <div>
                <h4 style={{ fontSize: '0.86rem', fontWeight: '800', color: '#064E3B', margin: 0 }}>
                  Together for a Greener Tomorrow.
                </h4>
                <p style={{ fontSize: '0.74rem', color: '#047857', margin: '2px 0 0 0' }}>
                  Every shared carpool saves fuel and avoids traffic congestion.
                </p>
              </div>
            </div>
          </div>
        )}
      </div>

      <AndroidBottomNav />
    </div>
  );
};

