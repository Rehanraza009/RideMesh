// ==============================================================================
// SCREEN 14: RIDE REQUESTS (DRIVER FLOW - SCREEN 9 IN REFERENCE POSTER)
// Exactly matches reference poster:
// Header: Left back arrow + "Ride Requests"
// Tabs: [Pending (3)] (Solid Blue) | [Accepted (2)]
// Cards:
// 1. Aman Kumar ⭐ 4.7 (15 rides) | Galgotias -> Noida Sec 62 | Mon, 13 Oct • 08:30 AM | [Accept] [Reject]
// 2. Sneha Singh ⭐ 4.8 (22 rides) | Galgotias -> Noida Sec 62 | Mon, 13 Oct • 08:30 AM | [Accept] [Reject]
// 3. Neha Gupta ⭐ 4.5 (10 rides) | Galgotias -> Noida Sec 62 | Mon, 13 Oct • 08:30 AM | [Accept] [Reject]
// ==============================================================================
import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useRideMesh } from '../../context/RideMeshContext';
import { AndroidStatusBar } from '../common/AndroidStatusBar';
import { ScreenHeader } from '../common/ScreenHeader';
import {
  Star,
  Clock,
  Navigation,
  Check,
  X,
  ShieldCheck,
  UserCheck,
  ArrowRight,
  Phone,
  MessageSquare
} from 'lucide-react';

import { rideRequestService } from '../../services/rideRequestService';
import { isCaptainApproved, getCaptainAccountState } from '../../services/captainService';

export const Screen14_RequestReceived = () => {
  const { t } = useTranslation();
  const { goToScreen, user, setHasActiveRide, setConfirmedRide } = useRideMesh();

  const [isApproved, setIsApproved] = useState(() => isCaptainApproved(user));
  const [actionError, setActionError] = useState('');
  const [activeTab, setActiveTab] = useState('pending'); // 'pending' | 'accepted'

  React.useEffect(() => {
    let active = true;
    if (!user?.uid) return undefined;
    getCaptainAccountState(user.uid)
      .then((state) => {
        if (active && state?.accessState) {
          setIsApproved(Boolean(state.accessState.isApproved));
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [user?.uid]);

  const [pendingRequests, setPendingRequests] = useState([
    {
      id: 'req_1',
      name: 'Aman Kumar',
      avatar: 'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?w=150',
      rating: 4.7,
      ridesCount: 15,
      route: 'Galgotias -> Noida Sec 62',
      date: 'Mon, 13 Oct',
      time: '08:30 AM',
      pickup: 'Galgotias University',
      drop: 'Noida Sector 62',
      seats: 1,
      fare: 60,
      phone: '+91 98765 43210'
    },
    {
      id: 'req_2',
      name: 'Sneha Singh',
      avatar: 'https://images.unsplash.com/photo-1494790108377-be9c29b29330?w=150',
      rating: 4.8,
      ridesCount: 22,
      route: 'Galgotias -> Noida Sec 62',
      date: 'Mon, 13 Oct',
      time: '08:30 AM',
      pickup: 'Galgotias University',
      drop: 'Noida Sector 62',
      seats: 1,
      fare: 60,
      phone: '+91 98765 88214'
    },
    {
      id: 'req_3',
      name: 'Neha Gupta',
      avatar: 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=150',
      rating: 4.5,
      ridesCount: 10,
      route: 'Galgotias -> Noida Sec 62',
      date: 'Mon, 13 Oct',
      time: '08:30 AM',
      pickup: 'Galgotias University',
      drop: 'Noida Sector 62',
      seats: 1,
      fare: 60,
      phone: '+91 98765 99312'
    }
  ]);

  const [acceptedRequests, setAcceptedRequests] = useState([
    {
      id: 'acc_1',
      name: 'Aman Kumar',
      avatar: 'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?w=150',
      rating: 4.7,
      ridesCount: 15,
      route: 'Galgotias -> Noida Sec 62',
      date: 'Mon, 13 Oct',
      time: '08:30 AM',
      seats: 1,
      fare: 60,
      phone: '+91 98765 43210'
    },
    {
      id: 'acc_2',
      name: 'Sneha Singh',
      avatar: 'https://images.unsplash.com/photo-1494790108377-be9c29b29330?w=150',
      rating: 4.8,
      ridesCount: 22,
      route: 'Galgotias -> Noida Sec 62',
      date: 'Mon, 13 Oct',
      time: '08:30 AM',
      seats: 1,
      fare: 60,
      phone: '+91 98765 88214'
    }
  ]);

  const [pendingAcceptReq, setPendingAcceptReq] = useState(null);

  const handleConfirmAccept = async (req) => {
    if (!isApproved) {
      setPendingAcceptReq(null);
      setActionError('Accepting bookings is disabled until authorized Captain verification is completed.');
      return;
    }
    setActionError('');
    try {
      if (req.id && !String(req.id).startsWith('req_')) {
        await rideRequestService.acceptRequest(req.id, user?.uid, req.passengerId);
      }
      setPendingRequests(prev => prev.filter(r => r.id !== req.id));
      setAcceptedRequests(prev => [req, ...prev]);
      setHasActiveRide(true);
      setConfirmedRide({
        id: 'ride_active_driver',
        driverName: user?.name || 'Captain',
        from: 'Galgotias University',
        to: 'Noida Sector 62',
        time: '08:30 AM',
        seats: `${acceptedRequests.length + 1} / 3 seats filled`,
        passengers: [req, ...acceptedRequests]
      });
      setPendingAcceptReq(null);
    } catch (err) {
      setPendingAcceptReq(null);
      setActionError(err?.message || 'Unable to accept booking request.');
    }
  };

  const handleReject = async (reqId) => {
    if (!isApproved) {
      setActionError('Managing booking requests is disabled until authorized Captain verification is completed.');
      return;
    }
    setActionError('');
    setPendingRequests(prev => prev.filter(r => r.id !== reqId));
  };

  const handleStartActiveRide = () => {
    if (!isApproved) {
      setActionError('Starting rides is disabled until authorized Captain verification is completed.');
      return;
    }
    setHasActiveRide(true);
    goToScreen(15); // Screen 15: Active Ride (Screen 10 in Reference Poster)
  };

  return (
    <div
      style={{
        width: '100%',
        height: '100%',
        display: 'flex',
        flexDirection: 'column',
        background: '#F8FAFC',
        justifyContent: 'space-between',
        position: 'relative',
        overflow: 'hidden'
      }}
    >
      <div style={{ flex: 1, overflowY: 'auto', paddingBottom: 20 }}>
        <AndroidStatusBar />
        <ScreenHeader
          title={t('captain.requests')}
          showBack={true}
          onBack={() => goToScreen(22)} // Back to Driver Dashboard
        />

        {/* Segmented Tabs: [Pending (3)] | [Accepted (2)] (Exact match to reference poster Screen 9) */}
        <div style={{ padding: '8px 20px 12px 20px' }}>
          <div
            style={{
              background: '#E2E8F0',
              borderRadius: 24,
              padding: 4,
              display: 'flex',
              gap: 4
            }}
          >
            {/* Pending Tab */}
            <button
              onClick={() => setActiveTab('pending')}
              style={{
                flex: 1,
                padding: '9px 12px',
                borderRadius: 20,
                background: activeTab === 'pending' ? '#2563EB' : 'transparent',
                color: activeTab === 'pending' ? '#FFFFFF' : '#475569',
                border: 'none',
                fontSize: '0.86rem',
                fontWeight: '800',
                cursor: 'pointer',
                transition: 'all 0.15s ease'
              }}
            >
              Pending ({pendingRequests.length})
            </button>

            {/* Accepted Tab */}
            <button
              onClick={() => setActiveTab('accepted')}
              style={{
                flex: 1,
                padding: '9px 12px',
                borderRadius: 20,
                background: activeTab === 'accepted' ? '#2563EB' : 'transparent',
                color: activeTab === 'accepted' ? '#FFFFFF' : '#475569',
                border: 'none',
                fontSize: '0.86rem',
                fontWeight: '800',
                cursor: 'pointer',
                transition: 'all 0.15s ease'
              }}
            >
              Accepted ({acceptedRequests.length})
            </button>
          </div>
        </div>

        {/* Tab Content */}
        <div style={{ padding: '0 20px', display: 'flex', flexDirection: 'column', gap: 12 }}>
          {!isApproved && (
            <div
              role="alert"
              style={{
                background: '#FEF4DE',
                border: '1.5px solid #F6D58E',
                color: '#92400E',
                borderRadius: 14,
                padding: '12px 14px',
                fontSize: '0.80rem',
                fontWeight: '700',
                display: 'flex',
                flexDirection: 'column',
                gap: 8
              }}
            >
              <span>Verification Pending: Accepting bookings is disabled until authorized Captain verification is completed.</span>
              <button
                type="button"
                onClick={() => goToScreen(37)}
                style={{
                  alignSelf: 'flex-start',
                  background: '#235347',
                  color: '#DAF1DE',
                  border: 'none',
                  borderRadius: 8,
                  padding: '5px 10px',
                  fontSize: '0.74rem',
                  fontWeight: '800',
                  cursor: 'pointer'
                }}
              >
                View Verification Status
              </button>
            </div>
          )}

          {actionError && (
            <div
              role="alert"
              style={{
                background: '#FDECEC',
                border: '1px solid #F5B7B5',
                color: '#991B1B',
                borderRadius: 14,
                padding: '10px 12px',
                fontSize: '0.78rem',
                fontWeight: '700'
              }}
            >
              {actionError}
            </div>
          )}

          {/* 1. PENDING REQUESTS TAB */}
          {activeTab === 'pending' && (
            <>
              {pendingRequests.map((req) => (
                <div
                  key={req.id}
                  style={{
                    background: '#FFFFFF',
                    borderRadius: 20,
                    padding: '16px',
                    border: '1.5px solid #E2E8F0',
                    boxShadow: '0 4px 12px rgba(15, 23, 42, 0.04)',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: 12
                  }}
                >
                  {/* Top Row: Passenger Avatar + Name + Rating */}
                  <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                    <img
                      src={req.avatar}
                      alt={req.name}
                      style={{
                        width: 48,
                        height: 48,
                        borderRadius: 16,
                        objectFit: 'cover',
                        border: '2px solid #2563EB'
                      }}
                    />

                    <div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                        <h3 style={{ fontSize: '1.02rem', fontWeight: '800', color: '#0F172A', margin: 0 }}>
                          {req.name}
                        </h3>
                        <ShieldCheck size={16} color="#10B981" />
                      </div>

                      <div style={{ display: 'flex', alignItems: 'center', gap: 4, marginTop: 2 }}>
                        <Star size={13} fill="#F59E0B" color="#F59E0B" />
                        <span style={{ fontSize: '0.82rem', fontWeight: '800', color: '#B45309' }}>
                          {req.rating}
                        </span>
                        <span style={{ fontSize: '0.74rem', color: '#64748B' }}>
                          ({req.ridesCount} rides)
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* Middle Row: Route & Date/Time */}
                  <div
                    style={{
                      background: '#F8FAFC',
                      borderRadius: 12,
                      padding: '10px 12px',
                      border: '1px solid #F1F5F9',
                      display: 'flex',
                      flexDirection: 'column',
                      gap: 4
                    }}
                  >
                    <div style={{ fontSize: '0.86rem', fontWeight: '800', color: '#1E293B' }}>
                      {req.route}
                    </div>
                    <div style={{ fontSize: '0.76rem', color: '#64748B', display: 'flex', alignItems: 'center', gap: 6 }}>
                      <Clock size={13} color="#2563EB" />
                      <span>{req.date} • {req.time}</span>
                    </div>
                  </div>

                  {/* Action Buttons: [Accept] and [Reject] (Exact match to reference poster Screen 9) */}
                  <div style={{ display: 'flex', gap: 10 }}>
                    {/* Accept Button (Solid Green #16A34A) */}
                    <button
                      disabled={!isApproved}
                      onClick={() => (isApproved ? setPendingAcceptReq(req) : setActionError('Accepting bookings is disabled until authorized Captain verification is completed.'))}
                      style={{
                        flex: 1,
                        height: 44,
                        borderRadius: 22,
                        background: isApproved ? '#16A34A' : '#CBD5E1',
                        color: '#FFFFFF',
                        border: 'none',
                        fontSize: '0.92rem',
                        fontWeight: '800',
                        cursor: isApproved ? 'pointer' : 'not-allowed',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        gap: 6,
                        opacity: isApproved ? 1 : 0.65,
                        boxShadow: isApproved ? '0 4px 12px rgba(22, 163, 74, 0.25)' : 'none'
                      }}
                    >
                      <Check size={16} strokeWidth={2.8} />
                      <span>Accept</span>
                    </button>

                    {/* Reject Button (Outline Red / Gray) */}
                    <button
                      disabled={!isApproved}
                      onClick={() => handleReject(req.id)}
                      style={{
                        flex: 1,
                        height: 44,
                        borderRadius: 22,
                        background: '#FFFFFF',
                        color: isApproved ? '#EF4444' : '#94A3B8',
                        border: isApproved ? '1.5px solid #FCA5A5' : '1.5px solid #E2E8F0',
                        fontSize: '0.92rem',
                        fontWeight: '800',
                        cursor: isApproved ? 'pointer' : 'not-allowed',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        gap: 6
                      }}
                    >
                      <X size={16} strokeWidth={2.5} />
                      <span>Reject</span>
                    </button>
                  </div>
                </div>
              ))}

              {pendingRequests.length === 0 && (
                <div style={{ textAlign: 'center', padding: '36px 20px', color: '#64748B' }}>
                  <p style={{ fontSize: '0.96rem', fontWeight: '800', color: '#0F172A', margin: '0 0 6px 0' }}>
                    No pending ride requests
                  </p>
                  <p style={{ fontSize: '0.82rem', margin: 0 }}>
                    All requests have been answered. Check the Accepted tab to start your trip.
                  </p>
                </div>
              )}
            </>
          )}

          {/* 2. ACCEPTED PASSENGERS TAB */}
          {activeTab === 'accepted' && (
            <>
              {acceptedRequests.map((req) => (
                <div
                  key={req.id}
                  style={{
                    background: '#FFFFFF',
                    borderRadius: 20,
                    padding: '16px',
                    border: '1.5px solid #86EFAC',
                    boxShadow: '0 4px 12px rgba(15, 23, 42, 0.04)',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between'
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                    <img
                      src={req.avatar}
                      alt={req.name}
                      style={{
                        width: 48,
                        height: 48,
                        borderRadius: 16,
                        objectFit: 'cover',
                        border: '2px solid #16A34A'
                      }}
                    />

                    <div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                        <span style={{ fontSize: '1rem', fontWeight: '800', color: '#0F172A' }}>
                          {req.name}
                        </span>
                        <div style={{ background: '#DCFCE7', color: '#15803D', fontSize: '0.66rem', fontWeight: '800', padding: '2px 6px', borderRadius: 6 }}>
                          Confirmed
                        </div>
                      </div>

                      <div style={{ fontSize: '0.76rem', color: '#64748B', marginTop: 2 }}>
                        {req.route} • {req.time}
                      </div>
                    </div>
                  </div>

                  {/* Direct Contact Tools: Call / Chat */}
                  <div style={{ display: 'flex', gap: 8 }}>
                    <button
                      onClick={() => alert(`Calling passenger ${req.name} at ${req.phone}`)}
                      style={{
                        width: 36,
                        height: 36,
                        borderRadius: 12,
                        background: '#EFF6FF',
                        border: '1px solid #BFDBFE',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        color: '#2563EB',
                        cursor: 'pointer'
                      }}
                      aria-label="Call passenger"
                    >
                      <Phone size={16} />
                    </button>

                    <button
                      onClick={() => goToScreen(18)} // Screen 18: In-App Chat
                      style={{
                        width: 36,
                        height: 36,
                        borderRadius: 12,
                        background: '#EFF6FF',
                        border: '1px solid #BFDBFE',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        color: '#2563EB',
                        cursor: 'pointer'
                      }}
                      aria-label="Chat with passenger"
                    >
                      <MessageSquare size={16} />
                    </button>
                  </div>
                </div>
              ))}

              {/* Ready to Start Trip CTA */}
              <div style={{ marginTop: 8 }}>
                <button
                  className="rm-btn rm-btn-primary"
                  disabled={!isApproved}
                  onClick={handleStartActiveRide}
                  style={{
                    height: 52,
                    borderRadius: 26,
                    fontSize: '1rem',
                    fontWeight: '800',
                    opacity: isApproved ? 1 : 0.55,
                    cursor: isApproved ? 'pointer' : 'not-allowed',
                    boxShadow: isApproved ? '0 8px 24px rgba(37, 99, 235, 0.35)' : 'none'
                  }}
                >
                  <span>{isApproved ? `Start Navigation (${acceptedRequests.length} Onboard)` : 'Verification Required'}</span>
                  <ArrowRight size={18} />
                </button>
              </div>
            </>
          )}
        </div>
      </div>

      {/* Confirmation Dialog: Accept Passenger Request */}
      {pendingAcceptReq && (
        <div
          style={{
            position: 'absolute',
            inset: 0,
            background: 'rgba(15, 23, 42, 0.65)',
            backdropFilter: 'blur(5px)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: 24,
            zIndex: 100
          }}
          onClick={() => setPendingAcceptReq(null)}
        >
          <div
            style={{
              width: '100%',
              background: '#FFFFFF',
              borderRadius: 24,
              padding: '24px 20px',
              textAlign: 'center',
              boxShadow: '0 20px 40px rgba(0, 0, 0, 0.25)'
            }}
            onClick={e => e.stopPropagation()}
          >
            <div
              style={{
                width: 52,
                height: 52,
                borderRadius: '50%',
                background: '#DCFCE7',
                color: '#16A34A',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                margin: '0 auto 12px auto',
                border: '2px solid #86EFAC'
              }}
            >
              <UserCheck size={26} />
            </div>

            <h3 style={{ fontSize: '1.25rem', fontWeight: '800', color: '#0F172A', marginBottom: 6 }}>
              Accept {pendingAcceptReq.name}?
            </h3>
            <p style={{ fontSize: '0.84rem', color: '#64748B', lineHeight: 1.45, marginBottom: 18 }}>
              Confirm passenger seat along your route: <strong>{pendingAcceptReq.route}</strong> at <strong>{pendingAcceptReq.time}</strong>. Fare share: ₹{pendingAcceptReq.fare}.
            </p>

            <div style={{ display: 'flex', gap: 10 }}>
              <button
                className="rm-btn rm-btn-secondary"
                onClick={() => setPendingAcceptReq(null)}
                style={{ flex: 1, height: 46, fontSize: '0.9rem', fontWeight: '700' }}
              >
                Cancel
              </button>
              <button
                className="rm-btn rm-btn-primary"
                onClick={() => handleConfirmAccept(pendingAcceptReq)}
                style={{ flex: 1.4, height: 46, fontSize: '0.92rem', fontWeight: '800', background: '#16A34A' }}
              >
                Confirm Accept
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
