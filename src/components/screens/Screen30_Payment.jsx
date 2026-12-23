// ==============================================================================
// SCREEN 30: STAGE C2 PASSENGER SETTLEMENT (LIVE FIRESTORE CASH & DIRECT UPI)
// Connected exclusively to real rideRequests/{bookingId} and payments/{bookingId}.
// No fake gateway success; Razorpay remains disabled until server verification.
// ==============================================================================
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { App as CapApp } from '@capacitor/app';
import { useRideMesh } from '../../context/RideMeshContext';
import { AndroidStatusBar } from '../common/AndroidStatusBar';
import { ScreenHeader } from '../common/ScreenHeader';
import {
  ShieldCheck,
  Lock,
  CheckCircle2,
  AlertCircle,
  Smartphone,
  Banknote,
  Clock,
  ArrowRight,
  RefreshCw,
  Loader2,
  ExternalLink,
  CreditCard,
  FileText
} from 'lucide-react';
import {
  paymentService,
  PAYMENT_STATES,
  STAGE_C1_PAYMENT_METHODS,
  VERIFICATION_TYPES,
  buildUpiPaymentUri,
  canPassengerSwitchPaymentMethod,
  computeAuthoritativeAmountInPaise,
  formatInrFromPaise,
  isRazorpayTestEnabled,
  isValidUpiId
} from '../../services/paymentService';
import { razorpayTestService } from '../../services/razorpayTestService';
import { rideRequestService, REQUEST_STATUS } from '../../services/rideRequestService';
import { COLLECTIONS, firestoreGetDoc } from '../../firebase/firestore';
import { launchUpiPaymentIntent, getInstalledUpiApps, UPI_APPS } from '../../services/upiLauncher';
import { formatVehicleLabel } from '../../services/captainService';

function formatShortBookingRef(bookingId) {
  const clean = String(bookingId || '').trim();
  if (!clean) return '------';
  return clean.slice(-8).toUpperCase();
}

function formatPassengerRouteLabel(doc) {
  if (!doc) return 'Pickup → Destination';
  const pickup = String(doc.pickupPoint || doc.from || 'Pickup').trim();
  const drop = String(doc.destination || doc.to || 'Destination').trim();
  return `${pickup} → ${drop}`;
}

function statusMetadata(status, method) {
  switch (status) {
    case PAYMENT_STATES.PAID:
      return {
        bg: '#DCFCE7',
        border: '#86EFAC',
        color: '#15803D',
        title: 'Payment Confirmed',
        subtitle:
          method === STAGE_C1_PAYMENT_METHODS.DIRECT_UPI
            ? 'Manually confirmed by Captain after UPI receipt check'
            : 'Cash receipt confirmed by Captain'
      };
    case PAYMENT_STATES.AWAITING_CONFIRMATION:
      return {
        bg: '#FEF3C7',
        border: '#FCD34D',
        color: '#92400E',
        title: 'Awaiting Captain Confirmation',
        subtitle:
          method === STAGE_C1_PAYMENT_METHODS.DIRECT_UPI
            ? 'Returned from UPI app — your Captain must verify receipt in their bank or UPI app before this payment is marked PAID.'
            : 'Cash handover marked — waiting for your Captain to confirm receipt.'
      };
    case PAYMENT_STATES.PROCESSING:
      return {
        bg: '#E0F2FE',
        border: '#7DD3FC',
        color: '#0369A1',
        title: 'UPI Payment In Progress',
        subtitle: 'Complete the transfer in your UPI app and return here to update confirmation status.'
      };
    case PAYMENT_STATES.FAILED:
      return {
        bg: '#FEE2E2',
        border: '#FCA5A5',
        color: '#B91C1C',
        title: 'Payment Attempt Not Completed',
        subtitle: 'You can retry payment or switch between Cash and Direct UPI.'
      };
    case PAYMENT_STATES.CANCELLED:
      return {
        bg: '#F1F5F9',
        border: '#CBD5E1',
        color: '#475569',
        title: 'Payment Attempt Cancelled',
        subtitle: 'This payment attempt was cancelled.'
      };
    default:
      return {
        bg: '#EDF8EF',
        border: '#8EB69B',
        color: '#235347',
        title: 'Ready to Settle',
        subtitle: 'Select Cash or Direct UPI to complete ride settlement with your Captain.'
      };
  }
}

export const Screen30_Payment = () => {
  const {
    user,
    goToScreen,
    activeRide,
    confirmedRide,
    passengerRequests = [],
    passengerPayments = [],
    passengerTransactionsDataset = null,
    activePaymentBookingId,
    setActivePaymentBookingId,
    openTransactionDetails,
    openTransactionHistory
  } = useRideMesh();

  const completedBookingsList = useMemo(() => {
    const seenIds = new Set();
    const unique = [];
    const sorted = [...(passengerRequests || [])]
      .filter((r) => r?.id && r.status === REQUEST_STATUS.COMPLETED)
      .sort((a, b) => String(b.updatedAt || b.createdAt || '').localeCompare(String(a.updatedAt || a.createdAt || '')));
    for (const item of sorted) {
      if (!seenIds.has(item.id)) {
        seenIds.add(item.id);
        unique.push(item);
      }
    }
    return unique;
  }, [passengerRequests]);

  const paymentHistoryMap = useMemo(() => {
    const map = {};
    const list = passengerTransactionsDataset?.paymentDocs || passengerPayments || [];
    for (const p of list) {
      if (p?.bookingId) map[p.bookingId] = p;
    }
    return map;
  }, [passengerTransactionsDataset?.paymentDocs, passengerPayments]);
  const historyLoaded = Boolean(user?.uid ? true : true);

  const unpaidCompletedBookings = useMemo(
    () =>
      completedBookingsList.filter(
        (b) => paymentHistoryMap[b.id]?.paymentStatus !== PAYMENT_STATES.PAID
      ),
    [completedBookingsList, paymentHistoryMap]
  );

  const needsDisambiguation =
    !activePaymentBookingId &&
    !activeRide?.id &&
    !confirmedRide?.bookingId &&
    unpaidCompletedBookings.length > 1;

  // Resolve target bookingId cleanly without silently settling the wrong ride when >1 unpaid rides exist
  const resolvedBookingId = useMemo(() => {
    if (activePaymentBookingId) return activePaymentBookingId;
    if (activeRide?.id) return activeRide.id;
    if (confirmedRide?.bookingId) return confirmedRide.bookingId;
    if (unpaidCompletedBookings.length === 1) return unpaidCompletedBookings[0].id;
    if (unpaidCompletedBookings.length > 1) return null;
    if (completedBookingsList.length > 0) return completedBookingsList[0].id;
    return passengerRequests?.[0]?.id || null;
  }, [
    activePaymentBookingId,
    activeRide?.id,
    confirmedRide?.bookingId,
    unpaidCompletedBookings,
    completedBookingsList,
    passengerRequests
  ]);

  const [bookingDoc, setBookingDoc] = useState(null);
  const [rideDoc, setRideDoc] = useState(null);
  const [paymentDoc, setPaymentDoc] = useState(null);
  const [testPaymentDoc, setTestPaymentDoc] = useState(null);
  const [loadingInitial, setLoadingInitial] = useState(Boolean(resolvedBookingId));
  const [isBusy, setIsBusy] = useState(false);
  const [rzpBusy, setRzpBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [infoMsg, setInfoMsg] = useState('');
  const [rzpError, setRzpError] = useState('');
  const [rzpInfo, setRzpInfo] = useState('');
  const [selectedUpiAppPkg, setSelectedUpiAppPkg] = useState('');
  const [installedUpiInfo, setInstalledUpiInfo] = useState({ supported: false, availableCount: 0, packages: [] });
  const awaitingUpiReturnRef = useRef(false);
  const actionLockRef = useRef(false);
  const rzpLockRef = useRef(false);
  const razorpayTestUiEnabled = isRazorpayTestEnabled();

  useEffect(() => {
    let active = true;
    getInstalledUpiApps()
      .then((info) => {
        if (active && info) setInstalledUpiInfo(info);
      })
      .catch(() => { });
    return () => {
      active = false;
    };
  }, []);

  // Real-time listeners for booking + payment (cleaned up on unmount / booking change)
  useEffect(() => {
    if (!resolvedBookingId) {
      setBookingDoc(null);
      setPaymentDoc(null);
      setTestPaymentDoc(null);
      setLoadingInitial(false);
      return undefined;
    }

    setLoadingInitial(true);
    setErrorMsg('');
    setRzpError('');
    setRzpInfo('');

    const unsubBooking = rideRequestService.subscribeRequest(resolvedBookingId, (docData) => {
      setBookingDoc(docData || null);
      setLoadingInitial(false);
    });

    const unsubPayment = paymentService.subscribeBookingPayment(
      resolvedBookingId,
      (payData) => {
        setPaymentDoc(payData || null);
      },
      (err) => {
        setErrorMsg(err?.message || 'Unable to listen for real-time payment updates.');
      }
    );

    const unsubTestPayment = razorpayTestUiEnabled
      ? razorpayTestService.subscribeBookingTestPayment(
          resolvedBookingId,
          (testData) => {
            setTestPaymentDoc(testData || null);
          },
          () => {}
        )
      : () => {};

    return () => {
      if (typeof unsubBooking === 'function') unsubBooking();
      if (typeof unsubPayment === 'function') unsubPayment();
      if (typeof unsubTestPayment === 'function') unsubTestPayment();
    };
  }, [resolvedBookingId, razorpayTestUiEnabled]);

  // Fetch parent ride doc once if needed for fallback vehicle / fare verification
  useEffect(() => {
    let active = true;
    const rideId = bookingDoc?.rideId;
    if (!rideId) {
      setRideDoc(null);
      return undefined;
    }
    firestoreGetDoc(COLLECTIONS.RIDES, rideId)
      .then((data) => {
        if (active) setRideDoc(data || null);
      })
      .catch(() => { });
    return () => {
      active = false;
    };
  }, [bookingDoc?.rideId]);

  // Recover lost Razorpay Test checkout callback automatically on mount / app restart if still PROCESSING
  const autoSyncedOrderRef = useRef('');
  useEffect(() => {
    const orderId = testPaymentDoc?.razorpayOrderId;
    if (!razorpayTestUiEnabled || !resolvedBookingId || !orderId) return;
    if (testPaymentDoc?.paymentStatus !== PAYMENT_STATES.PROCESSING) return;
    if (autoSyncedOrderRef.current === orderId) return;
    autoSyncedOrderRef.current = orderId;
    razorpayTestService.syncPaymentStatus({ bookingId: resolvedBookingId }).catch(() => {});
  }, [razorpayTestUiEnabled, resolvedBookingId, testPaymentDoc?.razorpayOrderId, testPaymentDoc?.paymentStatus]);

  // Handle safe return from external Android UPI application:
  // Stay in PROCESSING & prompt Passenger so cancelled attempts are NEVER trapped in AWAITING_CONFIRMATION
  useEffect(() => {
    const handleReturnFromUpi = async () => {
      if (!awaitingUpiReturnRef.current || !resolvedBookingId) return;
      if (paymentDoc?.paymentStatus && paymentDoc.paymentStatus !== PAYMENT_STATES.PROCESSING) {
        awaitingUpiReturnRef.current = false;
        return;
      }
      awaitingUpiReturnRef.current = false;
      try {
        await paymentService.markUpiAppReturned(resolvedBookingId);
        setInfoMsg(
          'Returned from UPI app. Returning does not verify payment — tap "Payment Cancelled / Failed" if you cancelled, or "I Completed UPI Transfer" if you sent money.'
        );
      } catch (err) {
        setErrorMsg(err?.message || 'Could not update status after returning from UPI app.');
      }
    };

    const onVisibility = () => {
      if (document.visibilityState === 'visible') {
        handleReturnFromUpi();
      }
    };
    const onFocus = () => handleReturnFromUpi();

    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('focus', onFocus);

    let capHandle = null;
    try {
      const subPromise = CapApp.addListener('appStateChange', ({ isActive }) => {
        if (isActive) handleReturnFromUpi();
      });
      if (subPromise?.then) {
        subPromise.then((h) => {
          capHandle = h;
        });
      }
    } catch {
      // Web browser environment without Capacitor bridge
    }

    return () => {
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('focus', onFocus);
      if (capHandle?.remove) capHandle.remove();
    };
  }, [resolvedBookingId, paymentDoc?.paymentStatus]);

  const effectiveMethod =
    paymentDoc?.paymentMethod ||
    (bookingDoc?.paymentMethod === STAGE_C1_PAYMENT_METHODS.CASH
      ? STAGE_C1_PAYMENT_METHODS.CASH
      : STAGE_C1_PAYMENT_METHODS.DIRECT_UPI);

  const effectiveStatus = paymentDoc?.paymentStatus || PAYMENT_STATES.PENDING;
  const isCompletedBooking = bookingDoc?.status === REQUEST_STATUS.COMPLETED;

  const authoritativeAmountInPaise = useMemo(() => {
    if (Number.isInteger(paymentDoc?.amountInPaise) && paymentDoc.amountInPaise > 0) {
      return paymentDoc.amountInPaise;
    }
    if (!bookingDoc) return 0;
    try {
      return computeAuthoritativeAmountInPaise(bookingDoc, rideDoc);
    } catch {
      return 0;
    }
  }, [paymentDoc?.amountInPaise, bookingDoc, rideDoc]);

  const captainUpiId = paymentDoc?.captainUpiId || bookingDoc?.captainUpiId || null;
  const captainUpiName =
    paymentDoc?.captainUpiName || bookingDoc?.captainUpiName || bookingDoc?.driverName || 'RideMesh Captain';
  const hasValidCaptainUpi = isValidUpiId(captainUpiId);
  const canSwitchMethod = isCompletedBooking && canPassengerSwitchPaymentMethod(paymentDoc);
  const statusMeta = statusMetadata(effectiveStatus, effectiveMethod);

  const handleSelectMethod = async (nextMethod) => {
    if (isBusy || actionLockRef.current) return;
    setErrorMsg('');
    setInfoMsg('');
    if (!resolvedBookingId || !isCompletedBooking) return;
    if (nextMethod === effectiveMethod) return;
    if (!canSwitchMethod) {
      setErrorMsg(`Payment method is locked while status is ${effectiveStatus}.`);
      return;
    }

    actionLockRef.current = true;
    setIsBusy(true);
    try {
      if (!paymentDoc) {
        await paymentService.initializePaymentForBooking({
          bookingId: resolvedBookingId,
          paymentMethod: nextMethod
        });
      } else {
        await paymentService.switchPaymentMethodForBooking(resolvedBookingId, nextMethod);
      }
      setInfoMsg(`Payment method switched to ${nextMethod === STAGE_C1_PAYMENT_METHODS.CASH ? 'Cash' : 'Direct UPI'}.`);
    } catch (err) {
      setErrorMsg(err?.message || 'Unable to switch payment method right now.');
    } finally {
      actionLockRef.current = false;
      setIsBusy(false);
    }
  };

  const handleConfirmCashHandover = async () => {
    if (!resolvedBookingId || !isCompletedBooking || isBusy || actionLockRef.current) return;
    actionLockRef.current = true;
    setIsBusy(true);
    setErrorMsg('');
    setInfoMsg('');
    try {
      await paymentService.getOrInitializePaymentForBooking({
        bookingId: resolvedBookingId,
        paymentMethod: STAGE_C1_PAYMENT_METHODS.CASH
      });
      await paymentService.markUpiOrCashAwaitingConfirmation(resolvedBookingId, {
        upiAppReturned: false,
        note: 'Passenger handed over cash'
      });
      setInfoMsg('Cash handover recorded. Waiting for your Captain to confirm receipt.');
    } catch (err) {
      setErrorMsg(err?.message || 'Failed to update cash settlement status.');
    } finally {
      actionLockRef.current = false;
      setIsBusy(false);
    }
  };

  const handleLaunchDirectUpi = async () => {
    if (!resolvedBookingId || !isCompletedBooking || isBusy || actionLockRef.current) return;
    if (!hasValidCaptainUpi) {
      setErrorMsg('Captain UPI ID is missing or invalid. Ask your Captain to add it or switch to Cash.');
      return;
    }
    if (authoritativeAmountInPaise <= 0) {
      setErrorMsg('Unable to verify authoritative booking fare.');
      return;
    }

    actionLockRef.current = true;
    setIsBusy(true);
    setErrorMsg('');
    setInfoMsg('');

    try {
      const { payment } = await paymentService.getOrInitializePaymentForBooking({
        bookingId: resolvedBookingId,
        paymentMethod: STAGE_C1_PAYMENT_METHODS.DIRECT_UPI
      });
      if (payment.paymentMethod !== STAGE_C1_PAYMENT_METHODS.DIRECT_UPI) {
        await paymentService.switchPaymentMethodForBooking(
          resolvedBookingId,
          STAGE_C1_PAYMENT_METHODS.DIRECT_UPI
        );
      }

      if (payment.paymentStatus === PAYMENT_STATES.FAILED) {
        await paymentService.retryPaymentAttempt(resolvedBookingId);
      }

      await paymentService.markPaymentProcessing(resolvedBookingId);
      const uri = buildUpiPaymentUri({
        upiId: captainUpiId,
        payeeName: captainUpiName,
        amountInPaise: authoritativeAmountInPaise,
        bookingId: resolvedBookingId
      });

      awaitingUpiReturnRef.current = true;
      const launchRes = await launchUpiPaymentIntent({
        uri,
        preferredPackage: selectedUpiAppPkg
      });

      if (!launchRes.launched) {
        awaitingUpiReturnRef.current = false;
        const failText =
          launchRes.message ||
          'No compatible UPI app found on this device. Install Google Pay, PhonePe, Paytm, or BHIM, or switch to Cash.';
        await paymentService
          .markPaymentFailed(resolvedBookingId, {
            failureReason: failText
          })
          .catch(() => { });
        setErrorMsg(failText);
      } else if (launchRes.fallbackUsed) {
        setInfoMsg(
          'Selected UPI app is not installed on this device — opened another compatible UPI app instead.'
        );
      } else if (launchRes.browserFallback) {
        setInfoMsg(
          'UPI intent requested. After paying in your UPI app on mobile, tap "I Completed UPI Transfer" below for Captain confirmation.'
        );
      }
    } catch (err) {
      awaitingUpiReturnRef.current = false;
      setErrorMsg(err?.message || 'Unable to start Direct UPI payment.');
    } finally {
      actionLockRef.current = false;
      setIsBusy(false);
    }
  };

  const handleMarkUpiTransferDone = async () => {
    if (!resolvedBookingId || isBusy || actionLockRef.current) return;
    actionLockRef.current = true;
    setIsBusy(true);
    setErrorMsg('');
    try {
      await paymentService.markUpiOrCashAwaitingConfirmation(resolvedBookingId, {
        upiAppReturned: true,
        note: 'Passenger confirmed UPI transfer initiated'
      });
      setInfoMsg('Waiting for Captain to verify receipt in their bank or UPI app.');
    } catch (err) {
      setErrorMsg(err?.message || 'Could not update confirmation status.');
    } finally {
      actionLockRef.current = false;
      setIsBusy(false);
    }
  };

  const handleMarkFailedOrCancel = async () => {
    if (!resolvedBookingId || isBusy || actionLockRef.current) return;
    actionLockRef.current = true;
    setIsBusy(true);
    setErrorMsg('');
    awaitingUpiReturnRef.current = false;
    try {
      await paymentService.markPaymentFailed(resolvedBookingId, {
        failureReason: 'Payment cancelled or did not complete in UPI app.'
      });
      setInfoMsg('Marked attempt as failed. You can retry or switch to Cash.');
    } catch (err) {
      setErrorMsg(err?.message || 'Unable to update failed status.');
    } finally {
      actionLockRef.current = false;
      setIsBusy(false);
    }
  };

  const handleRetryPayment = async () => {
    if (!resolvedBookingId || isBusy || actionLockRef.current) return;
    actionLockRef.current = true;
    setIsBusy(true);
    setErrorMsg('');
    setInfoMsg('');
    try {
      await paymentService.retryPaymentAttempt(resolvedBookingId);
    } catch (err) {
      setErrorMsg(err?.message || 'Unable to reset payment for retry.');
    } finally {
      actionLockRef.current = false;
      setIsBusy(false);
    }
  };

  const handleSwitchToCashAction = async () => {
    if (!resolvedBookingId || !isCompletedBooking || isBusy || actionLockRef.current) return;
    actionLockRef.current = true;
    setErrorMsg('');
    setInfoMsg('');
    setIsBusy(true);
    try {
      if (!paymentDoc) {
        await paymentService.initializePaymentForBooking({
          bookingId: resolvedBookingId,
          paymentMethod: STAGE_C1_PAYMENT_METHODS.CASH
        });
      } else {
        if (paymentDoc.paymentStatus === PAYMENT_STATES.FAILED) {
          await paymentService.retryPaymentAttempt(resolvedBookingId);
        }
        if (paymentDoc.paymentMethod !== STAGE_C1_PAYMENT_METHODS.CASH) {
          await paymentService.switchPaymentMethodForBooking(resolvedBookingId, STAGE_C1_PAYMENT_METHODS.CASH);
        }
      }
      setInfoMsg('Switched to Cash. Hand over the exact amount to your Captain and confirm below.');
    } catch (err) {
      setErrorMsg(err?.message || 'Unable to switch to Cash right now.');
    } finally {
      actionLockRef.current = false;
      setIsBusy(false);
    }
  };

  const handleStartRazorpayTest = async () => {
    if (!resolvedBookingId || !isCompletedBooking || rzpBusy || rzpLockRef.current) return;
    rzpLockRef.current = true;
    setRzpBusy(true);
    setRzpError('');
    setRzpInfo('');
    try {
      if (testPaymentDoc?.razorpayOrderId && testPaymentDoc?.paymentStatus !== PAYMENT_STATES.PAID) {
        const preSync = await razorpayTestService.syncPaymentStatus({ bookingId: resolvedBookingId });
        if (preSync?.verified) {
          setRzpInfo('Server synced an already-captured Razorpay Test payment.');
          return;
        }
        if (preSync?.testPayment?.subStatus === 'AUTHORIZED_UNCAPTURED') {
          setRzpError(
            'Payment is already authorized in sandbox and awaiting capture. Tap Sync Test Status shortly instead of retrying.'
          );
          return;
        }
      }
      const outcome = await razorpayTestService.executeCheckoutAndVerify({
        bookingId: resolvedBookingId,
        user,
        routeLabel: formatPassengerRouteLabel(bookingDoc)
      });
      if (outcome.verified) {
        setRzpInfo(outcome.message || 'Razorpay Test payment verified by server (Simulated).');
      } else if (outcome.cancelled) {
        setRzpInfo(outcome.message || 'Razorpay Test checkout cancelled.');
      } else if (outcome.failed) {
        setRzpError(outcome.message || 'Razorpay Test payment failed.');
      }
    } catch (err) {
      setRzpError(err?.message || 'Unable to complete Razorpay Test payment.');
    } finally {
      rzpLockRef.current = false;
      setRzpBusy(false);
    }
  };

  const handleSyncRazorpayTestStatus = async () => {
    if (!resolvedBookingId || rzpBusy || rzpLockRef.current) return;
    rzpLockRef.current = true;
    setRzpBusy(true);
    setRzpError('');
    setRzpInfo('');
    try {
      const res = await razorpayTestService.syncPaymentStatus({ bookingId: resolvedBookingId });
      if (res?.verified) {
        setRzpInfo('Server synced captured Razorpay Test payment successfully.');
      } else if (res?.testPayment?.subStatus === 'AUTHORIZED_UNCAPTURED') {
        setRzpError('Payment is authorized in sandbox but not captured yet.');
      } else if (res?.testPayment?.paymentStatus === PAYMENT_STATES.FAILED) {
        setRzpError(res?.testPayment?.failureReason || 'Latest Razorpay Test attempt failed.');
      } else {
        setRzpInfo(`Test Transaction status: ${res?.testPayment?.paymentStatus || 'PENDING'}`);
      }
    } catch (err) {
      setRzpError(err?.message || 'Unable to sync Razorpay Test payment status.');
    } finally {
      rzpLockRef.current = false;
      setRzpBusy(false);
    }
  };

  const consolidatedErrorText = useMemo(() => {
    if (errorMsg) return errorMsg;
    if (effectiveStatus === PAYMENT_STATES.FAILED && paymentDoc?.failureReason) {
      return paymentDoc.failureReason;
    }
    return '';
  }, [errorMsg, effectiveStatus, paymentDoc?.failureReason]);

  return (
    <div
      style={{
        width: '100%',
        height: '100%',
        display: 'flex',
        flexDirection: 'column',
        background: 'var(--rm-bg, #DAF1DE)',
        justifyContent: 'space-between',
        position: 'relative',
        overflow: 'hidden'
      }}
    >
      <div style={{ flex: 1, minHeight: 0, overflowY: 'auto', WebkitOverflowScrolling: 'touch' }}>
        <AndroidStatusBar />
        <ScreenHeader
          title="Ride Settlement"
          showBack={true}
          onBack={() => goToScreen(activeRide ? 15 : 21)}
        />

        {loadingInitial || (!historyLoaded && !resolvedBookingId) ? (
          <div style={{ padding: 32, textAlign: 'center', color: 'var(--rm-text-secondary, #527366)' }}>
            <Loader2 size={28} className="spin" />
            <div style={{ fontSize: '0.86rem', fontWeight: 700, marginTop: 10 }}>
              Loading booking payment details...
            </div>
          </div>
        ) : needsDisambiguation ? (
          <div style={{ padding: '20px 18px', display: 'flex', flexDirection: 'column', gap: 12 }}>
            <div
              className="rm-card"
              style={{
                padding: '16px',
                borderRadius: 18,
                background: 'var(--rm-surface, #FFFFFF)',
                border: '1.5px solid var(--rm-border, #C8E2CF)'
              }}
            >
              <h3 style={{ margin: '0 0 6px 0', fontSize: '1rem', fontWeight: 800, color: 'var(--rm-text-primary, #051F20)' }}>
                Select Completed Ride to Settle ({unpaidCompletedBookings.length})
              </h3>
              <p style={{ fontSize: '0.78rem', color: 'var(--rm-text-secondary, #527366)', margin: 0 }}>
                You have multiple unpaid completed rides. Choose the exact booking below before settling payment.
              </p>
            </div>
            {unpaidCompletedBookings.map((b) => {
              const pInfo = paymentHistoryMap[b.id];
              return (
                <button
                  key={b.id}
                  type="button"
                  onClick={() => setActivePaymentBookingId(b.id)}
                  style={{
                    width: '100%',
                    textAlign: 'left',
                    padding: '14px 16px',
                    borderRadius: 16,
                    background: 'var(--rm-surface, #FFFFFF)',
                    border: '1.5px solid var(--rm-border, #C8E2CF)',
                    cursor: 'pointer',
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    gap: 10
                  }}
                >
                  <div style={{ minWidth: 0, flex: 1 }}>
                    <div style={{ fontSize: '0.88rem', fontWeight: 800, color: 'var(--rm-text-primary, #051F20)', overflowWrap: 'anywhere' }}>
                      {formatPassengerRouteLabel(b)}
                    </div>
                    <div style={{ fontSize: '0.72rem', color: 'var(--rm-text-muted, #527366)', marginTop: 2, overflowWrap: 'anywhere' }}>
                      Captain: {b.driverName || 'Captain'} • Ref #{formatShortBookingRef(b.id)} • {pInfo?.paymentStatus || 'PENDING'}
                    </div>
                  </div>
                  <div style={{ fontSize: '1rem', fontWeight: 900, color: 'var(--rm-green-text, #235347)', flexShrink: 0 }}>
                    ₹{b.estimatedCost || 0}
                  </div>
                </button>
              );
            })}
          </div>
        ) : !bookingDoc ? (
          <div style={{ padding: '28px 20px', textAlign: 'center' }}>
            <div
              className="rm-card"
              style={{
                padding: '24px 18px',
                borderRadius: 20,
                background: 'var(--rm-surface, #FFFFFF)',
                border: '1px solid var(--rm-border, #C8E2CF)'
              }}
            >
              <AlertCircle size={34} color="#235347" style={{ marginBottom: 10 }} />
              <h3 style={{ margin: '0 0 6px 0', fontSize: '1.05rem', fontWeight: 800, color: 'var(--rm-text-primary, #051F20)' }}>
                No Booking Selected
              </h3>
              <p style={{ fontSize: '0.82rem', color: 'var(--rm-text-secondary, #527366)', marginBottom: 16 }}>
                Complete a ride with your Captain to settle Cash or Direct UPI payments securely.
              </p>
              <button
                type="button"
                className="rm-btn rm-btn-primary"
                onClick={() => goToScreen(21)}
              >
                Open My Trips
              </button>
            </div>
          </div>
        ) : (
          <div style={{ padding: '14px 18px 24px 18px', display: 'flex', flexDirection: 'column', gap: 14 }}>
            {/* Switch between multiple completed bookings if applicable (deduplicated by unique booking ID) */}
            {completedBookingsList.length > 1 && (
              <div style={{ display: 'flex', gap: 8, overflowX: 'auto', paddingBottom: 4 }}>
                {completedBookingsList.map((b) => {
                  const selected = b.id === resolvedBookingId;
                  const chipPickup = String(b.pickupPoint || b.from || 'Trip').trim();
                  return (
                    <button
                      key={b.id}
                      type="button"
                      onClick={() => setActivePaymentBookingId(b.id)}
                      style={{
                        padding: '6px 12px',
                        borderRadius: 12,
                        border: selected ? '1.5px solid #235347' : '1px solid var(--rm-border, #C8E2CF)',
                        background: selected ? '#235347' : 'var(--rm-surface, #FFFFFF)',
                        color: selected ? '#DAF1DE' : 'var(--rm-text-primary, #051F20)',
                        fontSize: '0.72rem',
                        fontWeight: 800,
                        whiteSpace: 'nowrap',
                        maxWidth: 220,
                        overflow: 'hidden',
                        textOverflow: 'ellipsis',
                        flexShrink: 0,
                        cursor: 'pointer'
                      }}
                    >
                      #{formatShortBookingRef(b.id)} • {chipPickup}
                    </button>
                  );
                })}
              </div>
            )}

            {/* Authoritative Fare & Trip Summary Card */}
            <div
              className="rm-card"
              style={{
                background: 'var(--rm-surface, #FFFFFF)',
                borderRadius: 20,
                padding: '16px 18px',
                border: '1.5px solid var(--rm-border, #C8E2CF)',
                display: 'flex',
                flexDirection: 'column',
                gap: 10
              }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 12 }}>
                <div style={{ minWidth: 0, flex: 1 }}>
                  <div style={{ fontSize: '0.72rem', fontWeight: 800, color: 'var(--rm-text-muted, #527366)', textTransform: 'uppercase' }}>
                    Authoritative Ride Fare
                  </div>
                  <div
                    title={resolvedBookingId}
                    style={{
                      fontSize: '0.74rem',
                      fontFamily: 'monospace',
                      color: 'var(--rm-text-secondary, #527366)',
                      marginTop: 3,
                      overflow: 'hidden',
                      textOverflow: 'ellipsis',
                      whiteSpace: 'nowrap'
                    }}
                  >
                    Booking Ref: #{formatShortBookingRef(resolvedBookingId)}
                  </div>
                </div>
                <div style={{ fontSize: '1.9rem', fontWeight: 900, color: 'var(--rm-green-text, #235347)', lineHeight: 1, flexShrink: 0 }}>
                  {formatInrFromPaise(authoritativeAmountInPaise)}
                </div>
              </div>

              <div style={{ height: 1, background: 'var(--rm-border-subtle, #E2E8F0)' }} />

              <div style={{ display: 'flex', flexDirection: 'column', gap: 5, fontSize: '0.80rem', minWidth: 0 }}>
                <div style={{ color: 'var(--rm-text-primary, #051F20)', fontWeight: 700, overflowWrap: 'anywhere', lineHeight: 1.35 }}>
                  {formatPassengerRouteLabel(bookingDoc)}
                </div>
                <div style={{ color: 'var(--rm-text-secondary, #527366)', fontWeight: 600, overflowWrap: 'anywhere' }}>
                  Captain: <strong>{bookingDoc.driverName || 'Assigned Captain'}</strong>
                </div>
                <div style={{ color: 'var(--rm-text-secondary, #527366)', fontWeight: 600, overflowWrap: 'anywhere' }}>
                  Vehicle: {formatVehicleLabel(bookingDoc.vehicle || rideDoc?.vehicleModel, 'RideMesh Vehicle')}
                  {(bookingDoc.plate || rideDoc?.vehicleNumber) ? ` • ${bookingDoc.plate || rideDoc?.vehicleNumber}` : ''}
                </div>
              </div>
            </div>

            {/* Consolidated Status Banner (avoids duplicating error message shown in alert banner below) */}
            {!(effectiveStatus === PAYMENT_STATES.FAILED && consolidatedErrorText) && (
              <div
                style={{
                  background: statusMeta.bg,
                  border: `1.5px solid ${statusMeta.border}`,
                  color: statusMeta.color,
                  borderRadius: 16,
                  padding: '12px 14px',
                  display: 'flex',
                  alignItems: 'flex-start',
                  gap: 10
                }}
              >
                {effectiveStatus === PAYMENT_STATES.PAID ? (
                  <CheckCircle2 size={20} style={{ flexShrink: 0, marginTop: 2 }} />
                ) : (
                  <Clock size={20} style={{ flexShrink: 0, marginTop: 2 }} />
                )}
                <div style={{ minWidth: 0, flex: 1 }}>
                  <div style={{ fontSize: '0.86rem', fontWeight: 900 }}>{statusMeta.title}</div>
                  <div style={{ fontSize: '0.74rem', fontWeight: 600, marginTop: 2, lineHeight: 1.4, overflowWrap: 'anywhere' }}>
                    {statusMeta.subtitle}
                  </div>
                  {effectiveStatus === PAYMENT_STATES.PAID && paymentDoc?.verificationType && (
                    <div style={{ fontSize: '0.68rem', fontWeight: 800, marginTop: 6, display: 'inline-flex', alignItems: 'center', gap: 4, flexWrap: 'wrap' }}>
                      <ShieldCheck size={13} />
                      <span>
                        Verification:{' '}
                        {paymentDoc.verificationType === VERIFICATION_TYPES.CAPTAIN_MANUAL_CONFIRMATION
                          ? 'Captain Manual Confirmation (not gateway-verified)'
                          : paymentDoc.verificationType}
                      </span>
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* Booking Not Completed Lock Warning */}
            {!isCompletedBooking && (
              <div
                style={{
                  background: '#FEF4DE',
                  border: '1px solid #F6D58E',
                  color: '#92400E',
                  borderRadius: 14,
                  padding: '10px 14px',
                  fontSize: '0.78rem',
                  fontWeight: 700,
                  display: 'flex',
                  alignItems: 'center',
                  gap: 8
                }}
              >
                <Lock size={16} style={{ flexShrink: 0 }} />
                <span style={{ overflowWrap: 'anywhere' }}>
                  Payment settlement unlocks after your Captain marks this ride COMPLETED (current status:{' '}
                  {bookingDoc.status || 'PENDING'}).
                </span>
              </div>
            )}

            {consolidatedErrorText && (
              <div
                role="alert"
                style={{
                  background: '#FEF2F2',
                  border: '1px solid #FECACA',
                  color: '#B91C1C',
                  borderRadius: 14,
                  padding: '10px 14px',
                  fontSize: '0.78rem',
                  fontWeight: 700,
                  display: 'flex',
                  alignItems: 'flex-start',
                  gap: 8
                }}
              >
                <AlertCircle size={17} style={{ flexShrink: 0, marginTop: 1 }} />
                <span style={{ overflowWrap: 'anywhere' }}>{consolidatedErrorText}</span>
              </div>
            )}

            {infoMsg && (
              <div
                role="status"
                style={{
                  background: '#ECFDF5',
                  border: '1px solid #A7F3D0',
                  color: '#047857',
                  borderRadius: 14,
                  padding: '10px 14px',
                  fontSize: '0.78rem',
                  fontWeight: 700
                }}
              >
                {infoMsg}
              </div>
            )}

            {/* Payment Method Cards: Direct UPI & Cash */}
            <div>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
                <span style={{ fontSize: '0.88rem', fontWeight: 800, color: 'var(--rm-text-primary, #051F20)' }}>
                  Payment Method
                </span>
                <span style={{ fontSize: '0.70rem', fontWeight: 700, color: 'var(--rm-text-muted, #527366)' }}>
                  {canSwitchMethod ? 'Tap to switch before settlement' : 'Method locked'}
                </span>
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                {/* Direct UPI Option */}
                <button
                  type="button"
                  disabled={!canSwitchMethod || isBusy}
                  onClick={() => handleSelectMethod(STAGE_C1_PAYMENT_METHODS.DIRECT_UPI)}
                  style={{
                    width: '100%',
                    textAlign: 'left',
                    background: 'var(--rm-surface, #FFFFFF)',
                    border: `2px solid ${effectiveMethod === STAGE_C1_PAYMENT_METHODS.DIRECT_UPI
                        ? '#235347'
                        : 'var(--rm-border, #C8E2CF)'
                      }`,
                    borderRadius: 16,
                    padding: '14px',
                    cursor: canSwitchMethod ? 'pointer' : 'default',
                    opacity: effectiveMethod !== STAGE_C1_PAYMENT_METHODS.DIRECT_UPI && !canSwitchMethod ? 0.65 : 1
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0, flex: 1 }}>
                      <Smartphone size={20} color="#235347" style={{ flexShrink: 0 }} />
                      <div style={{ minWidth: 0, flex: 1 }}>
                        <div style={{ fontSize: '0.92rem', fontWeight: 800, color: 'var(--rm-text-primary, #051F20)' }}>
                          Direct UPI (GPay, PhonePe, Paytm, BHIM)
                        </div>
                        <div style={{ fontSize: '0.72rem', color: 'var(--rm-text-muted, #527366)', overflowWrap: 'anywhere' }}>
                          {hasValidCaptainUpi
                            ? `Pay directly to ${captainUpiId} • Captain confirms manually`
                            : 'Captain UPI ID not configured yet'}
                        </div>
                      </div>
                    </div>
                    {effectiveMethod === STAGE_C1_PAYMENT_METHODS.DIRECT_UPI && (
                      <CheckCircle2 size={18} color="#235347" style={{ flexShrink: 0 }} />
                    )}
                  </div>

                  {/* App selector chips when Direct UPI is selected and pre-paid */}
                  {effectiveMethod === STAGE_C1_PAYMENT_METHODS.DIRECT_UPI &&
                    isCompletedBooking &&
                    effectiveStatus !== PAYMENT_STATES.PAID &&
                    hasValidCaptainUpi && (
                      <div
                        onClick={(e) => e.stopPropagation()}
                        style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginTop: 10 }}
                      >
                        {UPI_APPS.map((app) => {
                          const activeApp = selectedUpiAppPkg === app.packageName;
                          const isInstalled =
                            !installedUpiInfo.supported ||
                            !app.packageName ||
                            installedUpiInfo.packages.includes(app.packageName);
                          return (
                            <span
                              key={app.id}
                              onClick={() => setSelectedUpiAppPkg(app.packageName)}
                              style={{
                                fontSize: '0.70rem',
                                fontWeight: 800,
                                padding: '4px 9px',
                                borderRadius: 10,
                                cursor: 'pointer',
                                background: activeApp ? '#235347' : 'var(--rm-surface-tint, #EDF8EF)',
                                color: activeApp ? '#DAF1DE' : '#235347',
                                border: '1px solid #8EB69B',
                                opacity: isInstalled ? 1 : 0.6
                              }}
                            >
                              {app.label}
                            </span>
                          );
                        })}
                      </div>
                    )}
                </button>

                {/* Cash Option */}
                <button
                  type="button"
                  disabled={!canSwitchMethod || isBusy}
                  onClick={() => handleSelectMethod(STAGE_C1_PAYMENT_METHODS.CASH)}
                  style={{
                    width: '100%',
                    textAlign: 'left',
                    background: 'var(--rm-surface, #FFFFFF)',
                    border: `2px solid ${effectiveMethod === STAGE_C1_PAYMENT_METHODS.CASH
                        ? '#235347'
                        : 'var(--rm-border, #C8E2CF)'
                      }`,
                    borderRadius: 16,
                    padding: '14px',
                    cursor: canSwitchMethod ? 'pointer' : 'default',
                    opacity: effectiveMethod !== STAGE_C1_PAYMENT_METHODS.CASH && !canSwitchMethod ? 0.65 : 1
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                      <Banknote size={20} color="#235347" />
                      <div>
                        <div style={{ fontSize: '0.92rem', fontWeight: 800, color: 'var(--rm-text-primary, #051F20)' }}>
                          Cash to Captain
                        </div>
                        <div style={{ fontSize: '0.72rem', color: 'var(--rm-text-muted, #527366)' }}>
                          Hand over {formatInrFromPaise(authoritativeAmountInPaise)} directly • Captain confirms receipt
                        </div>
                      </div>
                    </div>
                    {effectiveMethod === STAGE_C1_PAYMENT_METHODS.CASH && (
                      <CheckCircle2 size={18} color="#235347" />
                    )}
                  </div>
                </button>

                {/* Razorpay Test Mode Option (Completely hidden when disabled; Test-Mode labelled when enabled) */}
                {razorpayTestUiEnabled && (
                  <div
                    data-testid="razorpay-test-section"
                    style={{
                      background: 'var(--rm-surface, #FFFFFF)',
                      border: '1.5px solid #235347',
                      borderRadius: 16,
                      padding: '14px',
                      display: 'flex',
                      flexDirection: 'column',
                      gap: 10
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 9 }}>
                        <CreditCard size={19} color="#235347" style={{ flexShrink: 0 }} />
                        <div>
                          <div style={{ fontSize: '0.9rem', fontWeight: 800, color: 'var(--rm-text-primary, #051F20)' }}>
                            Online Payment — Razorpay (Test Mode)
                          </div>
                          <div style={{ fontSize: '0.7rem', color: 'var(--rm-text-muted, #527366)' }}>
                            Cards, Test UPI, Netbanking • No real money is charged
                          </div>
                        </div>
                      </div>
                      <span
                        style={{
                          fontSize: '0.62rem',
                          fontWeight: 900,
                          padding: '3px 8px',
                          borderRadius: 999,
                          background: '#FEE2E2',
                          color: '#B91C1C',
                          border: '1px solid #FCA5A5'
                        }}
                      >
                        TEST MODE
                      </span>
                    </div>

                    <div
                      style={{
                        background: '#FEF3C7',
                        border: '1px solid #FCD34D',
                        borderRadius: 10,
                        padding: '8px 10px',
                        fontSize: '0.69rem',
                        fontWeight: 700,
                        color: '#92400E',
                        lineHeight: 1.35
                      }}
                    >
                      Isolated Test Settlement: Verified Razorpay Test payments never charge real money, never create Captain earnings, and never reduce your production Cash or Direct UPI ride fare.
                    </div>

                    {testPaymentDoc && (
                      <div
                        style={{
                          background: 'var(--rm-surface-tint, #EDF8EF)',
                          border: '1px solid var(--rm-border, #C8E2CF)',
                          borderRadius: 12,
                          padding: '9px 11px',
                          display: 'flex',
                          flexDirection: 'column',
                          gap: 4,
                          fontSize: '0.72rem'
                        }}
                      >
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                          <span style={{ fontWeight: 800, color: 'var(--rm-text-muted, #527366)' }}>
                            Test Transaction Status
                          </span>
                          <span
                            style={{
                              fontWeight: 900,
                              color:
                                testPaymentDoc.paymentStatus === PAYMENT_STATES.PAID
                                  ? 'var(--rm-success, #15803D)'
                                  : testPaymentDoc.paymentStatus === PAYMENT_STATES.FAILED
                                    ? 'var(--rm-danger, #B91C1C)'
                                    : 'var(--rm-green-text, #235347)'
                            }}
                          >
                            {testPaymentDoc.paymentStatus}
                            {testPaymentDoc.subStatus === 'AUTHORIZED_UNCAPTURED' ? ' (UNCAPTURED)' : ''}
                          </span>
                        </div>
                        {testPaymentDoc.razorpayOrderId && (
                          <div style={{ fontFamily: 'monospace', fontSize: '0.68rem', color: 'var(--rm-text-secondary, #527366)', overflowWrap: 'anywhere' }}>
                            Order: {testPaymentDoc.razorpayOrderId}
                          </div>
                        )}
                        {testPaymentDoc.razorpayPaymentId && (
                          <div style={{ fontFamily: 'monospace', fontSize: '0.68rem', color: 'var(--rm-text-secondary, #527366)', overflowWrap: 'anywhere' }}>
                            Payment: {testPaymentDoc.razorpayPaymentId}
                          </div>
                        )}
                      </div>
                    )}

                    {rzpError && (
                      <div
                        role="alert"
                        style={{
                          background: '#FEF2F2',
                          border: '1px solid #FECACA',
                          color: '#B91C1C',
                          borderRadius: 10,
                          padding: '8px 10px',
                          fontSize: '0.72rem',
                          fontWeight: 700,
                          overflowWrap: 'anywhere'
                        }}
                      >
                        {rzpError}
                      </div>
                    )}

                    {rzpInfo && (
                      <div
                        role="status"
                        style={{
                          background: '#ECFDF5',
                          border: '1px solid #A7F3D0',
                          color: '#047857',
                          borderRadius: 10,
                          padding: '8px 10px',
                          fontSize: '0.72rem',
                          fontWeight: 700,
                          overflowWrap: 'anywhere'
                        }}
                      >
                        {rzpInfo}
                      </div>
                    )}

                    <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                      {testPaymentDoc?.paymentStatus === PAYMENT_STATES.PAID &&
                      testPaymentDoc?.verificationType === VERIFICATION_TYPES.GATEWAY_TEST_SERVER_VERIFIED ? (
                        <button
                          type="button"
                          className="rm-btn rm-btn-primary"
                          onClick={() => openTransactionDetails(resolvedBookingId, 'receipt', 'test')}
                          style={{ height: 42, borderRadius: 14, fontWeight: 800, fontSize: '0.8rem' }}
                        >
                          <FileText size={16} />
                          <span>View Watermarked Test Receipt (PDF)</span>
                        </button>
                      ) : (
                        <button
                          type="button"
                          disabled={rzpBusy || !isCompletedBooking || authoritativeAmountInPaise <= 0}
                          onClick={handleStartRazorpayTest}
                          className="rm-btn rm-btn-primary"
                          style={{ height: 42, borderRadius: 14, fontWeight: 800, fontSize: '0.8rem', opacity: !isCompletedBooking || rzpBusy ? 0.6 : 1 }}
                        >
                          {rzpBusy ? <Loader2 size={16} className="spin" /> : <CreditCard size={16} />}
                          <span>
                            {rzpBusy
                              ? 'Verifying Test Payment…'
                              : testPaymentDoc?.paymentStatus === PAYMENT_STATES.FAILED || testPaymentDoc?.paymentStatus === PAYMENT_STATES.CANCELLED
                                ? `Retry Razorpay Test (${formatInrFromPaise(authoritativeAmountInPaise)})`
                                : `Pay ${formatInrFromPaise(authoritativeAmountInPaise)} (Razorpay Test Mode)`}
                          </span>
                        </button>
                      )}

                      {testPaymentDoc?.razorpayOrderId && testPaymentDoc?.paymentStatus !== PAYMENT_STATES.PAID && (
                        <button
                          type="button"
                          disabled={rzpBusy}
                          onClick={handleSyncRazorpayTestStatus}
                          className="rm-btn rm-btn-secondary"
                          style={{ height: 38, borderRadius: 12, fontWeight: 700, fontSize: '0.76rem' }}
                        >
                          <RefreshCw size={14} />
                          <span>Sync Test Payment Status</span>
                        </button>
                      )}
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Bottom Action Footer */}
      {bookingDoc && (
        <div
          style={{
            padding: '12px 18px calc(22px + env(safe-area-inset-bottom, 12px)) 18px',
            background: 'var(--rm-surface, #FFFFFF)',
            borderTop: '1px solid var(--rm-border, #C8E2CF)',
            display: 'flex',
            flexDirection: 'column',
            gap: 8,
            flexShrink: 0
          }}
        >
          {effectiveStatus === PAYMENT_STATES.PAID ? (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              <button
                type="button"
                className="rm-btn rm-btn-primary"
                onClick={() => openTransactionDetails(resolvedBookingId, 'receipt')}
                style={{ height: 48, borderRadius: 24, fontWeight: 800 }}
              >
                <span>View Official Digital Receipt &amp; PDF</span>
                <ArrowRight size={18} />
              </button>
              <button
                type="button"
                className="rm-btn rm-btn-secondary"
                onClick={openTransactionHistory}
                style={{ height: 40, borderRadius: 20, fontWeight: 700, fontSize: '0.8rem' }}
              >
                <span>View All Transactions</span>
              </button>
            </div>
          ) : effectiveStatus === PAYMENT_STATES.PROCESSING ? (
            <>
              <button
                type="button"
                disabled={isBusy}
                onClick={handleMarkUpiTransferDone}
                className="rm-btn rm-btn-primary"
                style={{ height: 48, borderRadius: 24, fontWeight: 800 }}
              >
                {isBusy ? <Loader2 size={18} className="spin" /> : <CheckCircle2 size={18} />}
                <span>I Completed UPI Transfer</span>
              </button>
              <button
                type="button"
                disabled={isBusy}
                onClick={handleMarkFailedOrCancel}
                className="rm-btn rm-btn-secondary"
                style={{ height: 42, borderRadius: 20, fontWeight: 700 }}
              >
                Payment Cancelled / Failed
              </button>
            </>
          ) : effectiveStatus === PAYMENT_STATES.AWAITING_CONFIRMATION ? (
            <div style={{ textAlign: 'center', fontSize: '0.74rem', fontWeight: 700, color: '#92400E', padding: '4px 0', lineHeight: 1.4 }}>
              Waiting for {bookingDoc.driverName || 'Captain'} to confirm receipt in their bank/UPI app or cash. Retry and method switching stay locked until Captain reconciles.
            </div>
          ) : effectiveStatus === PAYMENT_STATES.FAILED ? (
            <>
              <button
                type="button"
                disabled={isBusy || !isCompletedBooking}
                onClick={effectiveMethod === STAGE_C1_PAYMENT_METHODS.DIRECT_UPI ? handleLaunchDirectUpi : handleRetryPayment}
                className="rm-btn rm-btn-primary"
                style={{ height: 48, borderRadius: 24, fontWeight: 800 }}
              >
                {isBusy ? <Loader2 size={18} className="spin" /> : <RefreshCw size={18} />}
                <span>Retry Payment</span>
              </button>
              {effectiveMethod === STAGE_C1_PAYMENT_METHODS.DIRECT_UPI && (
                <button
                  type="button"
                  disabled={isBusy || !isCompletedBooking}
                  onClick={handleSwitchToCashAction}
                  className="rm-btn rm-btn-secondary"
                  style={{ height: 42, borderRadius: 20, fontWeight: 800 }}
                >
                  <Banknote size={17} />
                  <span>Switch to Cash ({formatInrFromPaise(authoritativeAmountInPaise)})</span>
                </button>
              )}
            </>
          ) : effectiveMethod === STAGE_C1_PAYMENT_METHODS.CASH ? (
            <button
              type="button"
              disabled={isBusy || !isCompletedBooking || authoritativeAmountInPaise <= 0}
              onClick={handleConfirmCashHandover}
              className="rm-btn rm-btn-primary"
              style={{ height: 48, borderRadius: 24, fontWeight: 800, opacity: !isCompletedBooking || isBusy ? 0.6 : 1 }}
            >
              {isBusy ? <Loader2 size={18} className="spin" /> : <Banknote size={18} />}
              <span>I Have Handed Over {formatInrFromPaise(authoritativeAmountInPaise)} Cash</span>
            </button>
          ) : (
            <>
              <button
                type="button"
                disabled={isBusy || !isCompletedBooking || !hasValidCaptainUpi || authoritativeAmountInPaise <= 0}
                onClick={handleLaunchDirectUpi}
                className="rm-btn rm-btn-primary"
                style={{
                  height: 48,
                  borderRadius: 24,
                  fontWeight: 800,
                  opacity: !isCompletedBooking || !hasValidCaptainUpi || isBusy ? 0.6 : 1
                }}
              >
                {isBusy ? <Loader2 size={18} className="spin" /> : <ExternalLink size={18} />}
                <span>Pay {formatInrFromPaise(authoritativeAmountInPaise)} via Direct UPI</span>
              </button>
              {isCompletedBooking && !hasValidCaptainUpi && (
                <button
                  type="button"
                  disabled={isBusy}
                  onClick={handleSwitchToCashAction}
                  className="rm-btn rm-btn-secondary"
                  style={{ height: 42, borderRadius: 20, fontWeight: 800 }}
                >
                  <Banknote size={17} />
                  <span>Switch to Cash ({formatInrFromPaise(authoritativeAmountInPaise)})</span>
                </button>
              )}
            </>
          )}
        </div>
      )}
    </div>
  );
};
