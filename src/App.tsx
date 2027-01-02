import { useCallback, useEffect, useRef, useState } from 'react';
import { onAuthStateChanged, onIdTokenChanged, User } from 'firebase/auth';
import {
  AlertCircle,
  BookOpen,
  Box,
  CreditCard,
  Home,
  Loader2,
  LogOut,
  Menu,
  Moon,
  ShieldCheck,
  Sparkles,
  Sun,
  User as UserIcon,
  X,
} from 'lucide-react';
import { AdminDashboardView } from './components/AdminDashboardView';
import { Atlas3DViewer } from './components/Atlas3DViewer';
import { BioFlow3DView } from './components/BioFlow3DView';
import { CodeBlueSimulatorView } from './components/CodeBlueSimulatorView';
import { CompetitivePyqHub } from './components/CompetitivePyqHub';
import { CurriculumExplorer } from './components/CurriculumExplorer';
import { Embryology4DView } from './components/Embryology4DView';
import { ErrorBoundary } from './components/ErrorBoundary';
import { FloatingMedicalAiButton } from './components/FloatingMedicalAiButton';
import { ForensicLabView } from './components/ForensicLabView';
import { GeneForge3DView } from './components/GeneForge3DView';
import { GlobalQuizModal } from './components/GlobalQuizModal';
import { GoogleLoginGate } from './components/GoogleLoginGate';
import { GptAstraView } from './components/GptAstraView';
import { HomeDashboardView } from './components/HomeDashboardView';
import { MedicalAiView } from './components/MedicalAiView';
import { MedicalImageLibrary } from './components/MedicalImageLibrary';
import { NeuroReflexView } from './components/NeuroReflexView';
import { OsceVivaHub } from './components/OsceVivaHub';
import { Pathology3DView } from './components/Pathology3DView';
import { OfflineIndicator, PWAInstallButton } from './components/PWAInstallButton';
import { SavedViewsManager } from './components/SavedViewsManager';
import { SlideIdentificationView } from './components/SlideIdentificationView';
import { StudentProfileMenu } from './components/StudentProfileMenu';
import { StudyTimerView } from './components/StudyTimerView';
import { Subjects19PyqBank } from './components/Subjects19PyqBank';
import { SubscriptionUpgradeView } from './components/SubscriptionUpgradeView';
import { YearlyReceiptModal } from './components/YearlyReceiptModal';
import { auth } from './firebase';
import {
  checkGoogleRedirectResult,
  dismissWelcomeReceipt,
  ensureUserProfile,
  flushUserActiveUsage,
  getSubscriptionBadgeLabel,
  hasActiveAccess,
  isAdminUser,
  MbbsYear,
  PaymentRequestRecord,
  sendOfflinePresenceKeepalive,
  signInWithGoogle,
  signOutUser,
  StudySessionRecord,
  subscribeUserPaymentRequests,
  subscribeUserProfile,
  subscribeUserStudySessions,
  updateUserMbbsYear,
  UserProfile,
} from './services/studyFirebaseService';
import {
  MobilePerformanceProfile,
  SavedModelView,
  Topic3DTarget,
  TopicProgressRecord,
} from './types/medical';
import {
  deleteSavedView,
  getCachedAssetCount,
  loadPerformanceProfile,
  loadQuizStats,
  loadSavedViews,
  loadTopicProgress,
  QuizStats,
  saveModelView,
  savePerformanceProfile,
  saveTopicProgress,
} from './utils/mobileCache';
import { JarvisIsolateTarget, JarvisNavTarget } from './utils/jarvisVoiceCommands';
import { useGlobalWakeWord } from './utils/useGlobalWakeWord';

type AppView =
  | 'home'
  | 'curriculum'
  | 'atlas3d'
  | 'pathology3d'
  | 'library'
  | 'slides'
  | 'osce'
  | 'gptAstra'
  | 'saved'
  | 'study'
  | 'subjects19'
  | 'competitivePyqs'
  | 'codeBlue'
  | 'bioFlow'
  | 'neuroReflex'
  | 'geneForge'
  | 'embryology4d'
  | 'forensicLab'
  | 'admin';

export default function App() {
  const [activeView, setActiveView] = useState<AppView>('home');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [quizModalOpen, setQuizModalOpen] = useState(false);
  const [medicalAiOpen, setMedicalAiOpen] = useState(false);
  const [pendingVoicePrompt, setPendingVoicePrompt] = useState<{ id: number; text: string } | null>(null);
  const [medicalAiSpeaking, setMedicalAiSpeaking] = useState(false);
  const [medicalAiManualListening, setMedicalAiManualListening] = useState(false);
  const [gptAstraVoiceActive, setGptAstraVoiceActive] = useState(false);
  const [upgradeViewOpen, setUpgradeViewOpen] = useState(false);
  const [receiptModalOpen, setReceiptModalOpen] = useState(false);
  const [dismissingReceipt, setDismissingReceipt] = useState(false);
  const [appTheme, setAppTheme] = useState<'light' | 'dark'>(() => {
    try {
      return window.localStorage.getItem('medplus_theme') === 'dark' ? 'dark' : 'light';
    } catch {
      return 'light';
    }
  });

  const handleToggleTheme = useCallback(() => {
    setAppTheme((prev) => (prev === 'dark' ? 'light' : 'dark'));
  }, []);

  useEffect(() => {
    const isDark = appTheme === 'dark';
    document.documentElement.classList.toggle('dark', isDark);
    try {
      window.localStorage.setItem('medplus_theme', appTheme);
    } catch {
      // Ignore storage errors
    }
    const metaTheme = document.querySelector('meta[name="theme-color"]');
    if (metaTheme) {
      metaTheme.setAttribute('content', isDark ? '#09090b' : '#0f172a');
    }
  }, [appTheme]);

  // Strict Firebase Google Auth & Firestore student state
  const [authLoading, setAuthLoading] = useState(true);
  const [authUser, setAuthUser] = useState<User | null>(null);
  const [authError, setAuthError] = useState<string | null>(null);
  const [profileLoading, setProfileLoading] = useState(false);
  const [userProfile, setUserProfile] = useState<UserProfile | null>(null);
  const [studySessions, setStudySessions] = useState<StudySessionRecord[]>([]);
  const [sessionsLoading, setSessionsLoading] = useState(false);
  const [sessionsError, setSessionsError] = useState<string | null>(null);
  const [paymentRequests, setPaymentRequests] = useState<PaymentRequestRecord[]>([]);

  // Cross-module navigation targets
  const [selectedTopicId, setSelectedTopicId] = useState<string | null>(null);
  const [active3DTarget, setActive3DTarget] = useState<Topic3DTarget | null>(null);
  const [activeImageId, setActiveImageId] = useState<string | null>(null);
  const [pendingSavedView, setPendingSavedView] = useState<SavedModelView | null>(null);
  const voicePromptSeqRef = useRef(0);

  // Persistent local state
  const [savedViews, setSavedViews] = useState<SavedModelView[]>(() => loadSavedViews());
  const [progressMap, setProgressMap] = useState<Record<string, TopicProgressRecord>>(() =>
    loadTopicProgress()
  );
  const [performanceProfile, setPerformanceProfile] = useState<MobilePerformanceProfile>(() =>
    loadPerformanceProfile()
  );
  const [cachedAssetCount, setCachedAssetCount] = useState<number>(0);
  const [quizStats, setQuizStats] = useState<QuizStats>(() => loadQuizStats());

  const refreshCacheCount = useCallback(() => {
    getCachedAssetCount()
      .then(setCachedAssetCount)
      .catch(() => setCachedAssetCount(0));
  }, []);

  useEffect(() => {
    refreshCacheCount();
  }, [refreshCacheCount]);

  // Refresh quiz stats whenever returning to saved views or closing quiz modal
  useEffect(() => {
    setQuizStats(loadQuizStats());
  }, [activeView, quizModalOpen]);

  // Check Google redirect result on page load & subscribe to onAuthStateChanged
  useEffect(() => {
    let mounted = true;
    let profileUnsub: (() => void) | null = null;
    let sessionsUnsub: (() => void) | null = null;
    let paymentsUnsub: (() => void) | null = null;
    let redirectSettled = false;
    let pendingInitialNull = false;

    void checkGoogleRedirectResult().then(({ user, error }) => {
      redirectSettled = true;
      if (!mounted) return;
      if (error) {
        setAuthError(error);
      }
      if (!user && pendingInitialNull) {
        setAuthLoading(false);
      }
    });

    const authUnsub = onAuthStateChanged(auth, async (firebaseUser) => {
      if (profileUnsub) {
        profileUnsub();
        profileUnsub = null;
      }
      if (sessionsUnsub) {
        sessionsUnsub();
        sessionsUnsub = null;
      }
      if (paymentsUnsub) {
        paymentsUnsub();
        paymentsUnsub = null;
      }

      if (!mounted) return;

      if (!firebaseUser) {
        setAuthUser(null);
        setUserProfile(null);
        setProfileLoading(false);
        setStudySessions([]);
        setPaymentRequests([]);
        setSessionsLoading(false);
        setSessionsError(null);
        setMobileMenuOpen(false);
        setQuizModalOpen(false);
        setMedicalAiOpen(false);
        setUpgradeViewOpen(false);
        if (redirectSettled) {
          setAuthLoading(false);
        } else {
          pendingInitialNull = true;
        }
        return;
      }

      setAuthUser(firebaseUser);
      setAuthError(null);
      setProfileLoading(true);
      setSessionsLoading(true);
      setSessionsError(null);
      setAuthLoading(false);

      try {
        const initialProfile = await ensureUserProfile(firebaseUser);
        if (!mounted) return;
        setUserProfile(initialProfile);
      } catch (err) {
        if (!mounted) return;
        setAuthError(
          err instanceof Error
            ? err.message
            : 'Unable to load student profile from Firestore.'
        );
      } finally {
        if (mounted) {
          setProfileLoading(false);
        }
      }

      profileUnsub = subscribeUserProfile(
        firebaseUser.uid,
        (liveProfile) => {
          if (mounted && liveProfile) {
            setUserProfile(liveProfile);
          }
        },
        (err) => {
          if (mounted) {
            setAuthError(err.message);
          }
        }
      );

      sessionsUnsub = subscribeUserStudySessions(
        firebaseUser.uid,
        (records) => {
          if (mounted) {
            setStudySessions(records);
            setSessionsLoading(false);
          }
        },
        (err) => {
          if (mounted) {
            setSessionsError(err.message);
            setSessionsLoading(false);
          }
        }
      );

      paymentsUnsub = subscribeUserPaymentRequests(
        firebaseUser.uid,
        (requests) => {
          if (mounted) {
            setPaymentRequests(requests);
          }
        }
      );
    });

    return () => {
      mounted = false;
      authUnsub();
      if (profileUnsub) profileUnsub();
      if (sessionsUnsub) sessionsUnsub();
      if (paymentsUnsub) paymentsUnsub();
    };
  }, []);

  // Strictly prevent access to Admin Dashboard if user is not admin
  useEffect(() => {
    if (activeView === 'admin' && !isAdminUser(userProfile)) {
      setActiveView('atlas3d');
    }
  }, [activeView, userProfile]);

  // Track instant online/offline presence & active app usage with 20s heartbeat and keepalive unload fallback
  const activeTrackingUid = userProfile?.uid ?? null;
  const visibleStartRef = useRef<number | null>(null);
  const accumulatedMsRef = useRef<number>(0);
  const idTokenRef = useRef<string | null>(null);

  useEffect(() => {
    const unsubToken = onIdTokenChanged(auth, (u) => {
      if (!u) {
        idTokenRef.current = null;
        return;
      }
      void u
        .getIdToken()
        .then((tok) => {
          idTokenRef.current = tok;
        })
        .catch(() => {
          // Ignore token refresh errors
        });
    });
    return () => unsubToken();
  }, []);

  useEffect(() => {
    if (!activeTrackingUid) {
      visibleStartRef.current = null;
      accumulatedMsRef.current = 0;
      return;
    }

    let offlineSentForCurrentHide = false;

    if (auth.currentUser) {
      void auth.currentUser
        .getIdToken()
        .then((tok) => {
          idTokenRef.current = tok;
        })
        .catch(() => undefined);
    }

    const collectElapsedSeconds = (): number => {
      if (visibleStartRef.current !== null) {
        const now = Date.now();
        accumulatedMsRef.current += Math.max(0, now - visibleStartRef.current);
        visibleStartRef.current = document.visibilityState === 'visible' ? now : null;
      }
      const wholeSeconds = Math.floor(accumulatedMsRef.current / 1000);
      if (wholeSeconds > 0) {
        accumulatedMsRef.current -= wholeSeconds * 1000;
      }
      return wholeSeconds;
    };

    const markOnline = (includeElapsed: boolean) => {
      offlineSentForCurrentHide = false;
      const wholeSeconds = includeElapsed ? collectElapsedSeconds() : 0;
      void flushUserActiveUsage(activeTrackingUid, wholeSeconds, true);
    };

    const markOffline = () => {
      const wholeSeconds = collectElapsedSeconds();
      if (offlineSentForCurrentHide && wholeSeconds <= 0) {
        return;
      }
      offlineSentForCurrentHide = true;
      void flushUserActiveUsage(activeTrackingUid, wholeSeconds, false);
      sendOfflinePresenceKeepalive(activeTrackingUid, idTokenRef.current);
    };

    if (document.visibilityState === 'visible') {
      visibleStartRef.current = Date.now();
      accumulatedMsRef.current = 0;
      markOnline(false);
    } else {
      visibleStartRef.current = null;
      accumulatedMsRef.current = 0;
      markOffline();
    }

    // 20-second lightweight heartbeat while visible (backup if internet drops abruptly)
    const intervalId = window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        markOnline(true);
      }
    }, 20_000);

    const handleVisibilityChange = () => {
      if (document.visibilityState === 'hidden') {
        markOffline();
      } else if (document.visibilityState === 'visible') {
        visibleStartRef.current = Date.now();
        markOnline(false);
      }
    };

    const handleUnloadOrHide = () => {
      markOffline();
    };

    document.addEventListener('visibilitychange', handleVisibilityChange);
    window.addEventListener('pagehide', handleUnloadOrHide);
    window.addEventListener('beforeunload', handleUnloadOrHide);

    return () => {
      window.clearInterval(intervalId);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      window.removeEventListener('pagehide', handleUnloadOrHide);
      window.removeEventListener('beforeunload', handleUnloadOrHide);
      markOffline();
      visibleStartRef.current = null;
      accumulatedMsRef.current = 0;
    };
  }, [activeTrackingUid]);

  const handleGoogleSignIn = async () => {
    setAuthError(null);
    try {
      await signInWithGoogle();
    } catch (err: unknown) {
      const message =
        err instanceof Error
          ? err.message
          : String(err || 'Google sign-in could not be completed.');
      setAuthError(message);
    }
  };

  const handleSignOut = async () => {
    setAuthError(null);
    if (activeTrackingUid) {
      let extraSeconds = 0;
      if (visibleStartRef.current !== null) {
        accumulatedMsRef.current += Math.max(0, Date.now() - visibleStartRef.current);
        visibleStartRef.current = null;
      }
      extraSeconds = Math.floor(accumulatedMsRef.current / 1000);
      accumulatedMsRef.current = 0;
      await flushUserActiveUsage(activeTrackingUid, extraSeconds, false);
    }
    await signOutUser();
    setAuthUser(null);
    setUserProfile(null);
    setStudySessions([]);
    setPaymentRequests([]);
    setMobileMenuOpen(false);
    setQuizModalOpen(false);
    setMedicalAiOpen(false);
    setUpgradeViewOpen(false);
    setReceiptModalOpen(false);
    setActiveView('home');
  };

  const handleDismissReceipt = async () => {
    setReceiptModalOpen(false);
    if (!userProfile || !userProfile.showWelcomeReceipt) return;
    setDismissingReceipt(true);
    setUserProfile((prev) =>
      prev ? { ...prev, showWelcomeReceipt: false } : prev
    );
    try {
      await dismissWelcomeReceipt(userProfile.uid);
    } catch {
      // Keep dismissed locally even if offline
    } finally {
      setDismissingReceipt(false);
    }
  };

  const handleUpdateMbbsYear = async (year: MbbsYear) => {
    if (!userProfile) return;
    await updateUserMbbsYear(userProfile.uid, year);
    setUserProfile((prev) => (prev ? { ...prev, mbbsYear: year } : prev));
  };

  const handleOpenTopic = (topicId: string) => {
    setSelectedTopicId(topicId);
    setActiveView('curriculum');
    setMobileMenuOpen(false);
  };

  const handleLaunch3DTarget = (target: Topic3DTarget) => {
    setActive3DTarget({ ...target });
    setActiveView('atlas3d');
    setMobileMenuOpen(false);
  };

  const handleOpen3DStructure = (structureId: string) => {
    setActive3DTarget({
      structureId,
      layerFocus: ['cardiovascular', 'respiratory', 'nervous', 'digestive', 'urogenital', 'skeletal'],
      caption: 'Cross-referenced structure inspection',
    });
    setActiveView('atlas3d');
    setMobileMenuOpen(false);
  };

  const handleOpenImage = (imageId: string) => {
    setActiveImageId(imageId);
    setActiveView('library');
    setMobileMenuOpen(false);
  };

  const handleUpdateProgress = (topicId: string, patch: Partial<TopicProgressRecord>) => {
    setProgressMap(saveTopicProgress(topicId, patch));
  };

  const handleChangePerformanceProfile = (p: MobilePerformanceProfile) => {
    setPerformanceProfile(p);
    savePerformanceProfile(p);
  };

  const handleSaveView = (view: SavedModelView) => {
    setSavedViews(saveModelView(view));
  };

  const handleDeleteView = (id: string) => {
    setSavedViews(deleteSavedView(id));
  };

  const handleLoadSavedView = (view: SavedModelView) => {
    setPendingSavedView(view);
    setActiveView('atlas3d');
    setMobileMenuOpen(false);
  };

  const handleGlobalWakeWord = useCallback((spokenQuestion?: string) => {
    const cleaned = spokenQuestion?.trim();
    if (cleaned) {
      voicePromptSeqRef.current += 1;
      setPendingVoicePrompt({ id: voicePromptSeqRef.current, text: cleaned });
    }
    setMobileMenuOpen(false);
    setQuizModalOpen(false);
    setUpgradeViewOpen(false);
    setMedicalAiOpen(true);
  }, []);

  const handleConsumeVoicePrompt = useCallback(() => {
    setPendingVoicePrompt(null);
  }, []);

  const handleVoiceNavigate = useCallback(
    (tab: JarvisNavTarget, isolateTarget?: JarvisIsolateTarget) => {
      setPendingVoicePrompt(null);
      setMedicalAiSpeaking(false);
      setMedicalAiManualListening(false);
      setMedicalAiOpen(false);
      setMobileMenuOpen(false);
      setQuizModalOpen(false);
      setUpgradeViewOpen(false);
      if (tab === 'atlas3d' && isolateTarget) {
        setActive3DTarget({
          structureId: isolateTarget.structureId,
          layerFocus: isolateTarget.layerFocus,
          caption: isolateTarget.caption,
        });
      }
      setActiveView(tab);
    },
    []
  );

  // Global hands-free "Hey MedPlus" voice activation across every page once signed in with access
  const wakeWordEnabled = Boolean(authUser && userProfile && hasActiveAccess(userProfile));
  useGlobalWakeWord({
    enabled: wakeWordEnabled,
    paused: medicalAiSpeaking || medicalAiManualListening || gptAstraVoiceActive,
    onWakeWord: handleGlobalWakeWord,
  });

  // Strict Google-Only Authentication Gate: block all app content until signed in
  if (authLoading || !authUser) {
    return (
      <GoogleLoginGate
        loading={authLoading}
        errorMessage={authError}
        onContinueWithGoogle={handleGoogleSignIn}
      />
    );
  }

  // Wait for users/{uid} Firestore profile provisioning before evaluating subscription/unlocking app
  if (!userProfile) {
    return (
      <div className="min-h-screen bg-slate-50 text-slate-900 flex items-center justify-center p-6">
        <div className="w-full max-w-md bg-white border border-slate-200 rounded-2xl p-6 sm:p-8 space-y-5 shadow-sm text-center">
          {profileLoading ? (
            <div className="flex flex-col items-center gap-3">
              <Loader2 className="w-7 h-7 text-teal-700 animate-spin" />
              <h1 className="text-lg font-bold text-slate-900 font-display">
                MedPlus Sachu
              </h1>
              <p className="text-sm text-slate-600">
                Preparing your student profile...
              </p>
            </div>
          ) : (
            <div className="space-y-4 text-left">
              <div className="flex items-start gap-2.5 p-3.5 rounded-xl bg-rose-50 border border-rose-300 text-rose-800 text-xs leading-relaxed">
                <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                <div className="space-y-1 min-w-0">
                  <div className="font-semibold text-rose-900">
                    Unable to Load Student Profile
                  </div>
                  <div className="font-mono text-[11px] break-all">
                    {authError || 'Firestore profile could not be initialized.'}
                  </div>
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2.5">
                <button
                  type="button"
                  onClick={() => window.location.reload()}
                  className="px-4 py-2 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 rounded-lg transition-colors"
                >
                  Retry
                </button>
                <button
                  type="button"
                  onClick={() => void handleSignOut()}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-rose-700 bg-rose-50 hover:bg-rose-100 border border-rose-200 rounded-lg transition-colors"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  <span>Sign Out</span>
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    );
  }

  const isAdmin = isAdminUser(userProfile);
  const activeAccess = hasActiveAccess(userProfile);

  // Paywall Gate: lock all app content if trial/subscription expired (admins never see paywall)
  if (!activeAccess) {
    return (
      <SubscriptionUpgradeView
        userProfile={userProfile}
        paymentRequests={paymentRequests}
        isExpiredGate={true}
        onSignOut={handleSignOut}
      />
    );
  }

  const shouldShowYearlyReceipt =
    receiptModalOpen ||
    (userProfile.showWelcomeReceipt === true && activeAccess);

  // Early Upgrade / Plans view triggered from header/profile while access is still active
  if (upgradeViewOpen) {
    return (
      <>
        <SubscriptionUpgradeView
          userProfile={userProfile}
          paymentRequests={paymentRequests}
          isExpiredGate={false}
          onBackToApp={() => setUpgradeViewOpen(false)}
          onViewReceipt={() => setReceiptModalOpen(true)}
          onSignOut={handleSignOut}
        />
        {shouldShowYearlyReceipt && (
          <YearlyReceiptModal
            userProfile={userProfile}
            dismissing={dismissingReceipt}
            onDismiss={() => void handleDismissReceipt()}
          />
        )}
      </>
    );
  }

  const navItems: { id: AppView; label: string }[] = [
    { id: 'home', label: 'Home' },
    { id: 'atlas3d', label: '3D Atlas' },
    { id: 'subjects19', label: 'NMC Question Answer' },
    { id: 'competitivePyqs', label: 'NEET PG • INI-CET • USMLE' },
    { id: 'slides', label: 'Slide Identification' },
    { id: 'gptAstra', label: 'GPT Astra' },
    { id: 'codeBlue', label: 'ICU' },
    { id: 'bioFlow', label: 'Bio-Flow' },
    { id: 'embryology4d', label: 'Embryology' },
    ...(isAdmin ? [{ id: 'admin' as const, label: 'Admin Dashboard' }] : []),
  ];

  const subscriptionBadgeLabel = getSubscriptionBadgeLabel(userProfile);

  return (
    <div className="min-h-screen flex flex-col bg-slate-50 dark:bg-[#09090b] text-slate-900 dark:text-[#fafafa] transition-colors duration-200">
      {/* Top Bar */}
      <header className="sticky top-0 z-40 h-16 bg-white dark:bg-[#141417] border-b border-slate-200 dark:border-[#27272a] px-3 sm:px-5 flex items-center justify-between gap-2 lg:gap-5 transition-colors duration-200">
        {/* Zone 1: Single-line Brand Wordmark */}
        <button
          onClick={() => {
            setActiveView('home');
            setMobileMenuOpen(false);
          }}
          className="text-base sm:text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0 font-display focus-visible:outline-2 focus-visible:outline-teal-700 rounded"
        >
          MedPlus Sachu
        </button>

        {/* Zone 2: Single-Line Text Navigation Links */}
        <nav className="hidden md:flex items-center gap-3 lg:gap-4 text-xs lg:text-[13px] font-medium overflow-x-auto min-w-0">
          {navItems.map((item) => {
            const isActive = activeView === item.id;
            if (item.id === 'gptAstra') {
              return (
                <button
                  key={item.id}
                  onClick={() => setActiveView(item.id)}
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full whitespace-nowrap shrink-0 text-xs font-semibold border transition-all ${
                    isActive
                      ? 'bg-[#121629] text-purple-100 border-purple-400 shadow-[0_0_16px_rgba(168,85,247,0.45)]'
                      : 'bg-gradient-to-r from-[#121629] to-indigo-950 text-purple-200 border-purple-400/50 hover:border-purple-300 shadow-[0_0_10px_rgba(168,85,247,0.22)]'
                  }`}
                >
                  <span className="w-1.5 h-1.5 rounded-full bg-purple-300 shadow-[0_0_8px_rgba(216,180,254,0.9)]" />
                  <span>{item.label}</span>
                </button>
              );
            }
            return (
              <button
                key={item.id}
                onClick={() => setActiveView(item.id)}
                className={`py-1 whitespace-nowrap shrink-0 transition-colors border-b-2 ${
                  isActive
                    ? 'text-slate-900 border-teal-700 font-semibold'
                    : 'text-slate-600 border-transparent hover:text-slate-900 hover:border-slate-300'
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </nav>

        {/* Zone 3: Subscription Status + Profile + Sign Out + Launch Quiz */}
        <div className="flex items-center gap-2 shrink-0">
          <StudentProfileMenu
            authLoading={authLoading}
            userProfile={userProfile}
            authError={authError}
            onSignIn={handleGoogleSignIn}
            onSignOut={handleSignOut}
            onUpdateMbbsYear={handleUpdateMbbsYear}
            onOpenStudyTimer={() => {
              setActiveView('study');
              setMobileMenuOpen(false);
            }}
            onOpenUpgradePlans={() => {
              setUpgradeViewOpen(true);
              setMobileMenuOpen(false);
            }}
            onViewReceipt={() => {
              setReceiptModalOpen(true);
              setMobileMenuOpen(false);
            }}
          />
          <button
            type="button"
            onClick={handleToggleTheme}
            aria-label={appTheme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}
            title={appTheme === 'dark' ? 'Switch to Light Mode' : 'Switch to Dark Mode'}
            className="inline-flex items-center gap-1.5 h-8 px-2.5 sm:px-3 rounded-full text-xs font-semibold border border-slate-200 dark:border-[#27272a] bg-slate-50 dark:bg-[#1f1f23] text-slate-800 dark:text-[#fafafa] hover:bg-slate-100 dark:hover:bg-[#27272a] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            {appTheme === 'dark' ? (
              <>
                <Sun className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                <span>Light</span>
              </>
            ) : (
              <>
                <Moon className="w-3.5 h-3.5 text-slate-700 shrink-0" />
                <span>Dark</span>
              </>
            )}
          </button>
          <button
            type="button"
            onClick={() => void handleSignOut()}
            title="Sign Out"
            aria-label="Sign Out"
            className="hidden sm:inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-slate-700 dark:text-[#d4d4d8] hover:text-rose-700 dark:hover:text-rose-300 hover:bg-rose-50 dark:hover:bg-rose-500/15 border border-slate-200 dark:border-[#27272a] rounded-lg transition-colors whitespace-nowrap shrink-0"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span className="hidden 2xl:inline">Sign Out</span>
          </button>
          <PWAInstallButton compact className="hidden sm:inline-flex" />
          <button
            onClick={() => setQuizModalOpen(true)}
            className="hidden sm:inline-flex px-3 py-1.5 text-xs font-semibold text-white dark:text-[#09090b] bg-slate-900 dark:bg-[#fafafa] hover:bg-slate-800 dark:hover:bg-zinc-200 rounded-lg transition-colors whitespace-nowrap shrink-0"
          >
            Launch Quiz
          </button>
          <button
            type="button"
            onClick={() => setMobileMenuOpen((v) => !v)}
            aria-label="Toggle navigation menu"
            className="md:hidden p-2 rounded-lg text-slate-700 dark:text-[#fafafa] hover:bg-slate-100 dark:hover:bg-[#1f1f23]"
          >
            {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        </div>
      </header>

      {/* Mobile Navigation Drawer */}
      {mobileMenuOpen && (
        <div className="md:hidden bg-white dark:bg-[#141417] border-b border-slate-200 dark:border-[#27272a] px-4 py-3 space-y-2 z-30">
          <div className="flex items-center justify-between px-3 py-2 rounded-lg bg-slate-50 dark:bg-[#1f1f23] border border-slate-200 dark:border-[#27272a] text-xs">
            <span className="font-medium text-slate-600 dark:text-[#a1a1aa]">Plan Status</span>
            <span className="font-semibold text-teal-800 dark:text-teal-300">{subscriptionBadgeLabel}</span>
          </div>
          {navItems.map((item) => {
            const isActive = activeView === item.id;
            if (item.id === 'gptAstra') {
              return (
                <button
                  key={item.id}
                  onClick={() => {
                    setActiveView(item.id);
                    setMobileMenuOpen(false);
                  }}
                  className={`flex items-center gap-2 w-full text-left px-3 py-2 rounded-lg text-sm font-semibold border transition-all ${
                    isActive
                      ? 'bg-[#121629] text-purple-100 border-purple-400 shadow-[0_0_16px_rgba(168,85,247,0.4)]'
                      : 'bg-gradient-to-r from-[#121629] to-indigo-950 text-purple-200 border-purple-400/50'
                  }`}
                >
                  <span className="w-2 h-2 rounded-full bg-purple-300 shadow-[0_0_8px_rgba(216,180,254,0.9)]" />
                  <span>{item.label}</span>
                </button>
              );
            }
            return (
              <button
                key={item.id}
                onClick={() => {
                  setActiveView(item.id);
                  setMobileMenuOpen(false);
                }}
                className={`block w-full text-left px-3 py-2 rounded-lg text-sm font-medium ${
                  isActive
                    ? 'bg-teal-50 text-teal-900 font-semibold'
                    : 'text-slate-700 hover:bg-slate-50'
                }`}
              >
                {item.label}
              </button>
            );
          })}
          <button
            type="button"
            onClick={() => {
              setUpgradeViewOpen(true);
              setMobileMenuOpen(false);
            }}
            className="flex items-center justify-center gap-2 w-full px-3 py-2 text-sm font-semibold text-teal-900 bg-teal-50 border border-teal-200 rounded-lg"
          >
            <CreditCard className="w-4 h-4" />
            <span>Upgrade / Plans</span>
          </button>
          <button
            onClick={() => {
              setQuizModalOpen(true);
              setMobileMenuOpen(false);
            }}
            className="w-full px-3 py-2 text-sm font-semibold text-white bg-slate-900 rounded-lg"
          >
            Launch Quiz
          </button>
          <PWAInstallButton className="w-full" />
          <button
            type="button"
            onClick={() => {
              setMobileMenuOpen(false);
              void handleSignOut();
            }}
            className="flex items-center justify-center gap-2 w-full px-3 py-2 text-sm font-semibold text-rose-700 bg-rose-50 border border-rose-200 rounded-lg"
          >
            <LogOut className="w-4 h-4" />
            <span>Sign Out</span>
          </button>
        </div>
      )}

      {/* Main Content Workspace */}
      <main className="flex-1 pb-16 md:pb-0">
        {activeView === 'home' && (
          <HomeDashboardView
            userProfile={userProfile}
            onUpdateMbbsYear={handleUpdateMbbsYear}
            onNavigate={(view) => {
              setActiveView(view);
              setMobileMenuOpen(false);
            }}
            onLaunch3DTarget={handleLaunch3DTarget}
            onOpenPersonalAi={(initialPrompt) => {
              if (initialPrompt?.trim()) {
                voicePromptSeqRef.current += 1;
                setPendingVoicePrompt({
                  id: voicePromptSeqRef.current,
                  text: initialPrompt.trim(),
                });
              }
              setMobileMenuOpen(false);
              setMedicalAiOpen(true);
            }}
          />
        )}

        {activeView === 'curriculum' && (
          <CurriculumExplorer
            selectedTopicId={selectedTopicId}
            progressMap={progressMap}
            onUpdateProgress={handleUpdateProgress}
            onLaunch3DTarget={handleLaunch3DTarget}
            onOpenImage={handleOpenImage}
          />
        )}

        {activeView === 'atlas3d' && (
          <ErrorBoundary
            fallbackTitle="3D Atlas viewport could not initialize"
            onReset={() => setActiveView('subjects19')}
          >
            <Atlas3DViewer
              initialTarget={active3DTarget}
              pendingSavedView={pendingSavedView}
              onConsumeSavedView={() => setPendingSavedView(null)}
              performanceProfile={performanceProfile}
              onChangePerformanceProfile={handleChangePerformanceProfile}
              onSaveView={handleSaveView}
              onOpenTopic={handleOpenTopic}
              onOpenImage={handleOpenImage}
            />
          </ErrorBoundary>
        )}

        {activeView === 'pathology3d' && (
          <ErrorBoundary
            fallbackTitle="3D Pathology viewport could not initialize"
            onReset={() => setActiveView('curriculum')}
          >
            <Pathology3DView />
          </ErrorBoundary>
        )}

        {activeView === 'library' && (
          <MedicalImageLibrary
            initialImageId={activeImageId}
            onOpen3DStructure={handleOpen3DStructure}
            onOpenTopic={handleOpenTopic}
            cachedAssetCount={cachedAssetCount}
            onRefreshCacheCount={refreshCacheCount}
          />
        )}

        {activeView === 'slides' && <SlideIdentificationView />}

        {activeView === 'osce' && (
          <OsceVivaHub
            onOpen3DStructure={handleOpen3DStructure}
            onOpenImage={handleOpenImage}
          />
        )}

        {activeView === 'codeBlue' && <CodeBlueSimulatorView />}

        {activeView === 'bioFlow' && (
          <ErrorBoundary
            fallbackTitle="Bio-Flow 3D viewport could not initialize"
            onReset={() => setActiveView('atlas3d')}
          >
            <BioFlow3DView />
          </ErrorBoundary>
        )}

        {activeView === 'neuroReflex' && (
          <ErrorBoundary
            fallbackTitle="Neuro-Reflex Lab viewport could not initialize"
            onReset={() => setActiveView('atlas3d')}
          >
            <NeuroReflexView />
          </ErrorBoundary>
        )}

        {activeView === 'geneForge' && (
          <ErrorBoundary
            fallbackTitle="Gene-Forge 3D viewport could not initialize"
            onReset={() => setActiveView('atlas3d')}
          >
            <GeneForge3DView />
          </ErrorBoundary>
        )}

        {activeView === 'embryology4d' && (
          <ErrorBoundary
            fallbackTitle="Embryology 4D viewport could not initialize"
            onReset={() => setActiveView('atlas3d')}
          >
            <Embryology4DView />
          </ErrorBoundary>
        )}

        {activeView === 'forensicLab' && (
          <ErrorBoundary
            fallbackTitle="Forensic Lab viewport could not initialize"
            onReset={() => setActiveView('atlas3d')}
          >
            <ForensicLabView />
          </ErrorBoundary>
        )}

        {activeView === 'gptAstra' && (
          <GptAstraView
            studentName={userProfile.name}
            studentEmail={userProfile.email}
            theme={appTheme}
            onToggleTheme={handleToggleTheme}
            onVoiceNavigate={handleVoiceNavigate}
            onVoiceActiveChange={setGptAstraVoiceActive}
          />
        )}

        {activeView === 'saved' && (
          <SavedViewsManager
            savedViews={savedViews}
            onLoadView={handleLoadSavedView}
            onDeleteView={handleDeleteView}
            performanceProfile={performanceProfile}
            onChangePerformanceProfile={handleChangePerformanceProfile}
            cachedAssetCount={cachedAssetCount}
            onRefreshCacheCount={refreshCacheCount}
            quizStats={quizStats}
            onOpenAtlas={() => setActiveView('atlas3d')}
          />
        )}

        {activeView === 'study' && (
          <StudyTimerView
            userProfile={userProfile}
            authLoading={authLoading}
            authError={authError}
            sessions={studySessions}
            sessionsLoading={sessionsLoading}
            sessionsError={sessionsError}
            onSignIn={handleGoogleSignIn}
            onUpdateMbbsYear={handleUpdateMbbsYear}
          />
        )}

        {activeView === 'subjects19' && <Subjects19PyqBank />}

        {activeView === 'competitivePyqs' && <CompetitivePyqHub />}

        {activeView === 'admin' && isAdmin && (
          <AdminDashboardView userProfile={userProfile} />
        )}
      </main>

      {/* Fixed Mobile Bottom Navigation Dock */}
      <nav
        aria-label="Mobile quick navigation"
        className={`md:hidden fixed bottom-0 left-0 right-0 z-40 h-16 bg-white/95 dark:bg-[#141417]/95 backdrop-blur-md border-t border-slate-200 dark:border-[#27272a] grid ${
          isAdmin ? 'grid-cols-6' : 'grid-cols-5'
        } items-stretch px-1 transition-colors duration-200`}
      >
        <button
          type="button"
          onClick={() => {
            setActiveView('home');
            setMobileMenuOpen(false);
          }}
          className={`flex flex-col items-center justify-center gap-0.5 min-h-[44px] px-1 text-[10px] font-medium whitespace-nowrap transition-colors ${
            activeView === 'home'
              ? 'text-teal-700 dark:text-teal-300 font-semibold'
              : 'text-slate-500 dark:text-[#a1a1aa]'
          }`}
        >
          <Home className="w-5 h-5" />
          <span>Home</span>
        </button>

        <button
          type="button"
          onClick={() => {
            setActiveView('atlas3d');
            setMobileMenuOpen(false);
          }}
          className={`flex flex-col items-center justify-center gap-0.5 min-h-[44px] px-1 text-[10px] font-medium whitespace-nowrap transition-colors ${
            activeView === 'atlas3d'
              ? 'text-teal-700 dark:text-teal-300 font-semibold'
              : 'text-slate-500 dark:text-[#a1a1aa]'
          }`}
        >
          <Box className="w-5 h-5" />
          <span>{isAdmin ? '3D Atlas' : '3D Anatomy'}</span>
        </button>

        <button
          type="button"
          onClick={() => {
            setActiveView('subjects19');
            setMobileMenuOpen(false);
          }}
          className={`flex flex-col items-center justify-center gap-0.5 min-h-[44px] px-1 text-[10px] font-medium whitespace-nowrap transition-colors ${
            activeView === 'subjects19' || activeView === 'competitivePyqs'
              ? 'text-teal-700 dark:text-teal-300 font-semibold'
              : 'text-slate-500 dark:text-[#a1a1aa]'
          }`}
        >
          <BookOpen className="w-5 h-5" />
          <span>PYQs</span>
        </button>

        <button
          type="button"
          onClick={() => {
            setMobileMenuOpen(false);
            setMedicalAiOpen(true);
          }}
          className="flex flex-col items-center justify-center gap-0.5 min-h-[44px] px-1 text-[10px] font-medium text-slate-500 dark:text-[#a1a1aa] whitespace-nowrap transition-colors active:text-teal-700"
        >
          <Sparkles className="w-5 h-5" />
          <span>{isAdmin ? 'AI' : 'Personal AI'}</span>
        </button>

        <button
          type="button"
          onClick={() => {
            setActiveView('study');
            setMobileMenuOpen(false);
          }}
          className={`flex flex-col items-center justify-center gap-0.5 min-h-[44px] px-1 text-[10px] font-medium whitespace-nowrap transition-colors ${
            activeView === 'study'
              ? 'text-teal-700 dark:text-teal-300 font-semibold'
              : 'text-slate-500 dark:text-[#a1a1aa]'
          }`}
        >
          <UserIcon className="w-5 h-5" />
          <span>Profile</span>
        </button>

        {isAdmin && (
          <button
            type="button"
            onClick={() => {
              setActiveView('admin');
              setMobileMenuOpen(false);
            }}
            className={`flex flex-col items-center justify-center gap-0.5 min-h-[44px] px-1 text-[10px] font-medium whitespace-nowrap transition-colors ${
              activeView === 'admin'
                ? 'text-teal-700 dark:text-teal-300 font-semibold'
                : 'text-slate-500 dark:text-[#a1a1aa]'
            }`}
          >
            <ShieldCheck className="w-5 h-5" />
            <span>Admin</span>
          </button>
        )}
      </nav>

      {quizModalOpen && (
        <GlobalQuizModal
          onClose={() => setQuizModalOpen(false)}
          onOpenTopic={handleOpenTopic}
        />
      )}

      {!medicalAiOpen && (
        <FloatingMedicalAiButton
          studentName={userProfile.name}
          studentEmail={userProfile.email}
          onOpen={() => setMedicalAiOpen(true)}
        />
      )}

      {medicalAiOpen && (
        <MedicalAiView
          studentName={userProfile.name}
          studentEmail={userProfile.email}
          initialVoicePrompt={pendingVoicePrompt}
          onConsumeVoicePrompt={handleConsumeVoicePrompt}
          onSpeakingChange={setMedicalAiSpeaking}
          onManualListeningChange={setMedicalAiManualListening}
          onVoiceNavigate={handleVoiceNavigate}
          onClose={() => {
            setPendingVoicePrompt(null);
            setMedicalAiSpeaking(false);
            setMedicalAiManualListening(false);
            setMedicalAiOpen(false);
          }}
        />
      )}

      {shouldShowYearlyReceipt && (
        <YearlyReceiptModal
          userProfile={userProfile}
          dismissing={dismissingReceipt}
          onDismiss={() => void handleDismissReceipt()}
        />
      )}

      <OfflineIndicator />
    </div>
  );
}
