// ==============================================================================
// RIDEMESH APPLICATION-WIDE TRANSLATIONS (10 INDIAN & GLOBAL LANGUAGES)
// Includes English, Hindi, Bengali, Urdu (RTL), Tamil, Telugu, Marathi,
// Gujarati, Punjabi, and Bhojpuri.
// ==============================================================================

export const SUPPORTED_LANGUAGES = [
  { code: 'en', nativeName: 'English', englishName: 'English', speechLocale: 'en-IN', dir: 'ltr', needsHumanReview: false },
  { code: 'hi', nativeName: 'हिन्दी', englishName: 'Hindi', speechLocale: 'hi-IN', dir: 'ltr', needsHumanReview: false },
  { code: 'bn', nativeName: 'বাংলা', englishName: 'Bengali', speechLocale: 'bn-IN', dir: 'ltr', needsHumanReview: true },
  { code: 'ur', nativeName: 'اردو', englishName: 'Urdu', speechLocale: 'ur-IN', dir: 'rtl', needsHumanReview: true },
  { code: 'ta', nativeName: 'தமிழ்', englishName: 'Tamil', speechLocale: 'ta-IN', dir: 'ltr', needsHumanReview: true },
  { code: 'te', nativeName: 'తెలుగు', englishName: 'Telugu', speechLocale: 'te-IN', dir: 'ltr', needsHumanReview: true },
  { code: 'mr', nativeName: 'मराठी', englishName: 'Marathi', speechLocale: 'mr-IN', dir: 'ltr', needsHumanReview: true },
  { code: 'gu', nativeName: 'ગુજરાતી', englishName: 'Gujarati', speechLocale: 'gu-IN', dir: 'ltr', needsHumanReview: true },
  { code: 'pa', nativeName: 'ਪੰਜਾਬੀ', englishName: 'Punjabi', speechLocale: 'pa-IN', dir: 'ltr', needsHumanReview: true },
  { code: 'bho', nativeName: 'भोजपुरी', englishName: 'Bhojpuri', speechLocale: 'hi-IN', dir: 'ltr', needsHumanReview: true }
];

const en = {
  brand: {
    name: 'RideMesh',
    tagline: 'Smart Rides. Better Connections.',
    footerIntro: 'Corridor-aware shared mobility and multi-modal ride discovery built for Indian cities.',
    footerClosing1: 'Connecting people. Simplifying journeys.',
    footerClosing2: 'Made for smarter mobility in India.'
  },
  nav: {
    home: 'Home',
    services: 'Services',
    activity: 'Activity',
    account: 'Account',
    rides: 'Rides',
    listings: 'Listings',
    earnings: 'Earnings'
  },
  auth: {
    welcomeBack: 'Welcome Back',
    signInSub: 'Sign in to continue your RideMesh journey',
    loginSubtitle: 'Sign in to continue your RideMesh journey',
    signupSubtitle: 'Join RideMesh for route-matched shared rides and smarter daily travel.',
    login: 'Login',
    loginBtn: 'Login',
    createAccount: 'Create Account',
    getStarted: 'Get Started',
    forgotPassword: 'Forgot Password?',
    emailOrPhone: 'Email or Phone',
    email: 'Email Address',
    password: 'Password',
    fullName: 'Full Name',
    phone: 'Phone Number',
    confirmPassword: 'Confirm Password',
    rememberMe: 'Remember me',
    continueGoogle: 'Continue with Google',
    newHere: 'New to RideMesh?',
    alreadyAccount: 'Already have an account?',
    chooseLanguage: 'Choose your language',
    chooseRoleHeading: 'How will you use RideMesh?',
    passenger: 'Passenger',
    passengerRole: 'Passenger',
    captain: 'Captain',
    captainRole: 'Captain',
    continueRole: 'Continue',
    logout: 'Logout'
  },
  home: {
    greeting: 'Hello, {{name}}',
    greetingMorning: 'Good morning',
    greetingAfternoon: 'Good afternoon',
    greetingEvening: 'Good evening',
    subGreeting: 'Where would you like to go today?',
    currentLocation: 'Current location',
    whereTo: 'Where to?',
    schedule: 'Reserve',
    rideNow: 'Ride Now',
    speak: 'Voice',
    voiceInput: 'Speak Destination',
    listenInstructions: 'Listen to Instructions',
    language: 'Language',
    notifications: 'Notifications',
    easyMode: 'Easy Mode',
    voiceGuide: 'Voice Guide',
    servicesTitle: 'Services for you',
    rideYourWayTitle: 'Ride your way',
    commuteSmarterTitle: 'Commute smarter',
    whyTitle: 'Why RideMesh?',
    howItWorksTitle: 'How RideMesh works',
    recentSavedTitle: 'Recent & saved places',
    noRecentYet: 'No recent rides or saved places yet. Search a destination to start.',
    savedHome: 'Home',
    savedWork: 'Work',
    recentTrips: 'Recent rides',
    recentSearches: 'Recent destinations',
    banners: {
      b1Title: 'Travel Smarter, Together',
      b1Desc: 'Find compatible rides matched along your pickup, route and schedule.',
      b1Cta: 'Find a Ride',
      b2Title: 'Share Rides, Share Costs',
      b2Desc: 'Explore SmartShare corridor carpools with available seats nearby.',
      b2Cta: 'Explore SmartShare',
      b3Title: 'Your Ride, Your Time',
      b3Desc: 'Book immediately or schedule your departure for a planned time.',
      b3Cta: 'Reserve a Ride',
      b4Title: 'Made for Everyone',
      b4Desc: 'Use RideMesh in your preferred language with voice and speech assistance.',
      b4Cta: 'Choose Language'
    },
    services: {
      bike: 'Bike',
      auto: 'Auto',
      cab: 'Cab Go',
      cabXl: 'Cab XL',
      smartshare: 'SmartShare',
      reserve: 'Reserve',
      rideForOthers: 'Ride for Others',
      myTrips: 'My Trips'
    },
    rideYourWay: {
      bikeTitle: 'Quick Bike Rides',
      bikeDesc: 'Solo two-wheeler travel across busy city stretches.',
      autoTitle: 'Convenient Auto Rides',
      autoDesc: 'Everyday three-wheeler rides for neighbourhood and metro links.',
      cabTitle: 'Comfortable Cab Rides',
      cabDesc: 'Air-conditioned 4-seater cars along daily commuter corridors.',
      xlTitle: 'Group Travel with Cab XL',
      xlDesc: 'Spacious multi-seat SUV/MUV rides for family or extra luggage.'
    },
    commute: {
      officeTitle: 'Daily Office Travel',
      officeDesc: 'Match regular commute timings with route-compatible Captains.',
      collegeTitle: 'College & University Travel',
      collegeDesc: 'Coordinate rides between hostels, campuses and metro stations.',
      sharedTitle: 'Shared Rides',
      sharedDesc: 'View SmartShare trips with open passenger seats on your corridor.',
      scheduledTitle: 'Scheduled Travel',
      scheduledDesc: 'Plan morning or evening trips in advance with local time slots.',
      familyTitle: 'Family & Group Travel',
      familyDesc: 'Book Cab XL capacity or book on behalf of someone else.'
    },
    why: {
      f1Title: 'Intelligent Ride Matching',
      f1Desc: 'Compares pickup, destination, route overlap and departure time.',
      f2Title: 'Smart Carpooling',
      f2Desc: 'Discover shared rides with open passenger seats along your corridor.',
      f3Title: 'Transparent Fare Estimates',
      f3Desc: 'Estimates computed from real route distance using configured pricing.',
      f4Title: 'Optimised Pickup',
      f4Desc: 'Suggests convenient corridor pickup hubs when route calculations support it.',
      f5Title: 'Flexible Scheduling',
      f5Desc: 'Book immediately or pick a scheduled departure time.',
      f6Title: 'Multiple Vehicle Options',
      f6Desc: 'Choose Bike, Auto, Cab Go or Cab XL based on seats and comfort.',
      f7Title: 'Made for Everyone',
      f7Desc: 'Switch between 10 Indian languages, Easy Mode and voice guidance.',
      f8Title: 'Reduced Travel Costs',
      f8Desc: 'Sharing corridor journeys with co-riders helps split fuel and toll expenses.'
    },
    steps: {
      s1: 'Step 1: Choose your pickup and destination.',
      s2: 'Step 2: Select your preferred vehicle.',
      s3: 'Step 3: Find compatible Captains and shared rides.',
      s4: 'Step 4: Confirm your ride and travel.'
    },
    accessibilityBanner: {
      title: 'Your Language. Your Ride.',
      desc: 'Choose your preferred language or use your voice to find a ride.',
      changeLang: 'Change Language',
      speakDest: 'Speak Destination',
      listenHelp: 'Listen to Instructions',
      easyModeOn: 'Easy Mode: ON',
      easyModeOff: 'Easy Mode: OFF',
      ttsOn: 'Voice Guide: ON',
      ttsOff: 'Voice Guide: OFF'
    },
    footer: {
      about: 'About RideMesh',
      howItWorks: 'How It Works',
      help: 'Help & Support',
      safety: 'Safety',
      privacy: 'Privacy Policy',
      terms: 'Terms',
      language: 'Language',
      version: 'Version'
    }
  },
  booking: {
    planRide: 'Plan your ride',
    planYourRide: 'Select Pickup & Destination',
    pickup: 'Pickup Location',
    pickupLabel: 'Pickup Location',
    enterPickup: 'Enter pickup location',
    pickupPlaceholder: 'Enter pickup location',
    destination: 'Destination',
    destinationLabel: 'Destination',
    destinationPlaceholder: 'Where to?',
    useCurrentGps: 'Use Current GPS Location',
    useGps: 'Use Current GPS Location',
    useGpsDesc: 'Set pickup from live device coordinates',
    setOnMap: 'Set on map',
    swap: 'Swap pickup and destination',
    sameLocationErr: 'Pickup and destination cannot be the same.',
    chooseRide: 'Choose a ride',
    editRoute: 'Edit Route',
    estFare: 'Est. Fare',
    min: 'min',
    loading: 'Loading...',
    calculatingFare: 'Calculating your route & estimated fare...',
    calculatingRoute: 'Calculating your route & estimated fare...',
    estimatedLabel: 'Estimated',
    continue: 'Continue',
    findBestRide: 'Find Best Ride',
    rideNow: 'Ride Now',
    scheduleLater: 'Schedule Later',
    rideForTitle: 'Who is riding?',
    myself: 'Myself',
    someoneElse: 'Someone Else',
    travellerName: 'Traveller Name',
    travellerPhone: 'Traveller Mobile Number',
    confirmBooking: 'Confirm Booking',
    confirming: 'Confirming Booking...',
    retry: 'Retry',
    editLocations: 'Edit Locations'
  },
  status: {
    upcoming: 'Upcoming',
    active: 'Active',
    findingCaptain: 'Finding Ride Match...',
    finding: 'Finding Ride Match...',
    captainAssigned: 'Captain Assigned',
    assigned: 'Captain Assigned',
    captainArriving: 'Captain Arriving',
    arriving: 'Captain Arriving',
    reachedPickup: 'Captain Reached Pickup',
    arrived: 'Captain Reached Pickup',
    liveTracking: 'Live Tracking',
    rideStarted: 'Ride Started',
    started: 'Ride Started',
    rideCompleted: 'Ride Completed',
    completed: 'Ride Completed',
    cancelled: 'Ride Cancelled'
  },
  voice: {
    listening: 'Listening... Speak your destination clearly',
    speakDestination: 'Speak your destination',
    recognized: 'Destination recognised',
    tryExample: 'Try saying: "I want to go to New Delhi Railway Station"',
    manualSearchFallback: 'Type Manually',
    cancelVoice: 'Cancel',
    unsupported: 'Speech recognition is unavailable on this browser or device. Use manual search.',
    micDenied: 'Microphone permission denied. Please enable mic access or search manually.',
    noSpeech: 'No speech detected. Please tap the mic and speak clearly.',
    networkError: 'Speech service network error. Please try manual search.',
    recognisedPrefix: 'Recognised:',
    confirmSpoken: 'Search this place',
    ttsDisabled: 'Voice guidance is currently turned off in settings.',
    ttsUnsupported: 'Voice playback is unavailable for this language on this device.',
    homeInstructions: 'Welcome to RideMesh. Tap Where to, or tap Speak Destination, choose Bike, Auto or Cab, and find the best matching ride.',
    fareAnnouncement: 'Estimated fare for {{vehicle}} is {{fare}} rupees.'
  },
  captain: {
    dashboardTitle: 'Captain Dashboard',
    goOnline: 'Online',
    goOffline: 'Offline',
    offline: 'Offline',
    createRide: 'Create a Ride',
    publishRide: 'Publish Ride',
    createListing: 'Create Ride Listing',
    requests: 'Ride Requests',
    incomingRequests: 'Incoming Requests',
    earnings: 'Earnings'
  },
  languageScreen: {
    title: 'Choose your language',
    subtitle: 'अपनी भाषा चुनें • Select your preferred app language',
    reviewNote: 'Community translation (human review recommended for full accuracy)',
    appliedToast: 'Language updated across RideMesh'
  }
};

const hi = {
  brand: {
    name: 'RideMesh',
    tagline: 'स्मार्ट सफ़र। बेहतर जुड़ाव।',
    footerIntro: 'भारतीय शहरों के लिए मार्ग-आधारित साझा सवारी और बहु-वाहन मोबिलिटी प्लेटफ़ॉर्म।',
    footerClosing1: 'लोगों को जोड़ना। सफ़र को आसान बनाना।',
    footerClosing2: 'भारत में स्मार्ट मोबिलिटी के लिए निर्मित।'
  },
  nav: {
    home: 'होम',
    services: 'सेवाएँ',
    activity: 'गतिविधि',
    account: 'खाता',
    rides: 'राइड्स',
    listings: 'लिस्टिंग',
    earnings: 'कमाई'
  },
  auth: {
    welcomeBack: 'वापसी पर स्वागत है',
    signInSub: 'अपनी RideMesh यात्रा जारी रखने के लिए साइन इन करें',
    loginSubtitle: 'अपनी RideMesh यात्रा जारी रखने के लिए साइन इन करें',
    signupSubtitle: 'मार्ग-आधारित साझा सवारी के लिए RideMesh से जुड़ें।',
    login: 'लॉगिन',
    loginBtn: 'लॉगिन',
    createAccount: 'नया खाता बनाएँ',
    getStarted: 'शुरू करें',
    forgotPassword: 'पासवर्ड भूल गए?',
    emailOrPhone: 'ईमेल या फ़ोन',
    email: 'ईमेल पता',
    password: 'पासवर्ड',
    fullName: 'पूरा नाम',
    phone: 'फ़ोन नंबर',
    confirmPassword: 'पासवर्ड की पुष्टि करें',
    rememberMe: 'मुझे याद रखें',
    continueGoogle: 'Google से जारी रखें',
    newHere: 'RideMesh पर नए हैं?',
    alreadyAccount: 'पहले से खाता है?',
    chooseLanguage: 'अपनी भाषा चुनें',
    chooseRoleHeading: 'आप RideMesh का उपयोग कैसे करेंगे?',
    passenger: 'यात्री',
    passengerRole: 'यात्री',
    captain: 'कैप्टन',
    captainRole: 'कैप्टन',
    continueRole: 'आगे बढ़ें',
    logout: 'लॉगआउट'
  },
  home: {
    greeting: 'नमस्ते, {{name}}',
    greetingMorning: 'सुप्रभात',
    greetingAfternoon: 'नमस्कार',
    greetingEvening: 'शुभ संध्या',
    subGreeting: 'आज आप कहाँ जाना चाहते हैं?',
    currentLocation: 'वर्तमान स्थान',
    whereTo: 'कहाँ जाना है?',
    schedule: 'शेड्यूल',
    rideNow: 'अभी सवारी करें',
    speak: 'बोलें',
    voiceInput: 'बोलकर खोजें',
    listenInstructions: 'निर्देश सुनें',
    language: 'भाषा',
    notifications: 'सूचनाएँ',
    easyMode: 'आसान मोड',
    voiceGuide: 'आवाज़ सहायता',
    servicesTitle: 'आपके लिए सेवाएँ',
    rideYourWayTitle: 'अपने अनुसार सफ़र करें',
    commuteSmarterTitle: 'समझदारी से सफ़र करें',
    whyTitle: 'RideMesh ही क्यों?',
    howItWorksTitle: 'RideMesh कैसे काम करता है',
    recentSavedTitle: 'हाल की और सहेजी गई जगहें',
    noRecentYet: 'अभी कोई हाल की सवारी या सहेजी गई जगह नहीं है।',
    savedHome: 'घर',
    savedWork: 'काम',
    recentTrips: 'हाल की सवारी',
    recentSearches: 'हाल के गंतव्य',
    banners: {
      b1Title: 'साथ में स्मार्ट सफ़र करें',
      b1Desc: 'पिकअप, मार्ग और समय के आधार पर उपयुक्त सवारी खोजें।',
      b1Cta: 'राइड खोजें',
      b2Title: 'सवारी और खर्च साझा करें',
      b2Desc: 'नज़दीकी उपलब्ध सीटों वाली SmartShare कारपूल देखें।',
      b2Cta: 'SmartShare देखें',
      b3Title: 'आपकी सवारी, आपका समय',
      b3Desc: 'अभी बुक करें या बाद के लिए यात्रा शेड्यूल करें।',
      b3Cta: 'राइड शेड्यूल करें',
      b4Title: 'सबके लिए सरल',
      b4Desc: 'अपनी भाषा और वॉइस सहायता के साथ आसानी से बुकिंग करें।',
      b4Cta: 'भाषा चुनें'
    },
    services: {
      bike: 'बाइक',
      auto: 'ऑटो',
      cab: 'कैब गो',
      cabXl: 'कैब XL',
      smartshare: 'स्मार्टशेयर',
      reserve: 'रिज़र्व',
      rideForOthers: 'दूसरों के लिए',
      myTrips: 'मेरी यात्राएँ'
    },
    rideYourWay: {
      bikeTitle: 'तेज़ बाइक सवारी',
      bikeDesc: 'शहर की व्यस्त सड़कों पर अकेले त्वरित यात्रा।',
      autoTitle: 'सुविधाजनक ऑटो सवारी',
      autoDesc: 'आसपास और मेट्रो तक रोज़मर्रा के सफ़र के लिए।',
      cabTitle: 'आरामदायक कैब सवारी',
      cabDesc: 'दैनिक मार्ग पर वातानुकूलित 4-सीटर कार।',
      xlTitle: 'परिवार व समूह के लिए Cab XL',
      xlDesc: 'ज़्यादा सीटों और सामान के लिए बड़ी कार।'
    },
    commute: {
      officeTitle: 'दैनिक ऑफिस यात्रा',
      officeDesc: 'रोज़ के समय पर एक ही मार्ग के कैप्टन से जुड़ें।',
      collegeTitle: 'कॉलेज और विश्वविद्यालय यात्रा',
      collegeDesc: 'हॉस्टल, कैंपस और मेट्रो के बीच आसान जुड़ाव।',
      sharedTitle: 'साझा सवारी',
      sharedDesc: 'अपने मार्ग पर खाली सीटों वाली साझा सवारी देखें।',
      scheduledTitle: 'नियोजित यात्रा',
      scheduledDesc: 'सुबह या शाम की सवारी पहले से तय समय पर बुक करें।',
      familyTitle: 'परिवार और समूह यात्रा',
      familyDesc: 'Cab XL चुनें या किसी अन्य व्यक्ति के लिए बुक करें।'
    },
    why: {
      f1Title: 'स्मार्ट राइड मिलान',
      f1Desc: 'पिकअप, गंतव्य, मार्ग और समय के अनुसार उपयुक्त मिलान।',
      f2Title: 'स्मार्ट कारपूलिंग',
      f2Desc: 'रास्ते में उपलब्ध सीटों वाली साझा सवारी खोजें।',
      f3Title: 'पारदर्शी अनुमानित किराया',
      f3Desc: 'वास्तविक दूरी और किराया सूत्र से अनुमानित किराया देखें।',
      f4Title: 'अनुकूलित पिकअप पॉइंट',
      f4Desc: 'मार्ग गणना उपलब्ध होने पर सुविधाजनक पिकअप बिंदु सुझाता है।',
      f5Title: 'लचीला समय',
      f5Desc: 'तुरंत सवारी लें या बाद के लिए समय चुनें।',
      f6Title: 'कई वाहन विकल्प',
      f6Desc: 'बाइक, ऑटो, कैब गो या कैब XL में से चुनें।',
      f7Title: 'सबके लिए बना',
      f7Desc: '10 भारतीय भाषाओं, आसान मोड और बोलकर खोजने की सुविधा।',
      f8Title: 'यात्रा खर्च में बचत',
      f8Desc: 'एक ही मार्ग पर सवारी साझा करने से ईंधन व टोल खर्च बँट सकता है।'
    },
    steps: {
      s1: 'चरण 1: अपना पिकअप और गंतव्य चुनें।',
      s2: 'चरण 2: अपनी पसंद का वाहन चुनें।',
      s3: 'चरण 3: उपयुक्त कैप्टन और साझा सवारी देखें।',
      s4: 'चरण 4: बुकिंग की पुष्टि करें और सफ़र शुरू करें।'
    },
    accessibilityBanner: {
      title: 'आपकी भाषा। आपकी सवारी।',
      desc: 'अपनी पसंदीदा भाषा चुनें या बोलकर गंतव्य खोजें।',
      changeLang: 'भाषा बदलें',
      speakDest: 'बोलकर खोजें',
      listenHelp: 'निर्देश सुनें',
      easyModeOn: 'आसान मोड: चालू',
      easyModeOff: 'आसान मोड: बंद',
      ttsOn: 'आवाज़ सहायता: चालू',
      ttsOff: 'आवाज़ सहायता: बंद'
    },
    footer: {
      about: 'RideMesh के बारे में',
      howItWorks: 'यह कैसे काम करता है',
      help: 'सहायता',
      safety: 'सुरक्षा',
      privacy: 'गोपनीयता',
      terms: 'नियम',
      language: 'भाषा',
      version: 'संस्करण'
    }
  },
  booking: {
    planRide: 'अपनी सवारी तय करें',
    planYourRide: 'पिकअप और गंतव्य चुनें',
    pickup: 'पिकअप स्थान',
    pickupLabel: 'पिकअप स्थान',
    enterPickup: 'पिकअप स्थान दर्ज करें',
    pickupPlaceholder: 'पिकअप स्थान दर्ज करें',
    destination: 'गंतव्य',
    destinationLabel: 'गंतव्य',
    destinationPlaceholder: 'कहाँ जाना है?',
    useCurrentGps: 'वर्तमान GPS स्थान उपयोग करें',
    useGps: 'वर्तमान GPS स्थान उपयोग करें',
    useGpsDesc: 'डिवाइस के लाइव स्थान से पिकअप चुनें',
    setOnMap: 'मैप पर चुनें',
    swap: 'पिकअप और गंतव्य बदलें',
    sameLocationErr: 'पिकअप और गंतव्य एक ही नहीं हो सकते।',
    chooseRide: 'वाहन चुनें',
    editRoute: 'रूट बदलें',
    estFare: 'अनुमानित किराया',
    min: 'मिनट',
    loading: 'लोड हो रहा है...',
    calculatingFare: 'मार्ग और अनुमानित किराया निकाला जा रहा है...',
    calculatingRoute: 'मार्ग और अनुमानित किराया निकाला जा रहा है...',
    estimatedLabel: 'अनुमानित',
    continue: 'आगे बढ़ें',
    findBestRide: 'सर्वोत्तम राइड खोजें',
    rideNow: 'अभी सवारी करें',
    scheduleLater: 'बाद के लिए शेड्यूल करें',
    rideForTitle: 'किसके लिए सवारी?',
    myself: 'मेरे लिए',
    someoneElse: 'किसी और के लिए',
    travellerName: 'यात्री का नाम',
    travellerPhone: 'यात्री का मोबाइल नंबर',
    confirmBooking: 'बुकिंग की पुष्टि करें',
    confirming: 'बुकिंग की जा रही है...',
    retry: 'पुनः प्रयास करें',
    editLocations: 'स्थान बदलें'
  },
  status: {
    upcoming: 'आगामी',
    active: 'सक्रिय',
    findingCaptain: 'उपयुक्त सवारी खोजी जा रही है...',
    finding: 'उपयुक्त सवारी खोजी जा रही है...',
    captainAssigned: 'कैप्टन तय हो गया',
    assigned: 'कैप्टन तय हो गया',
    captainArriving: 'कैप्टन आ रहा है',
    arriving: 'कैप्टन आ रहा है',
    reachedPickup: 'कैप्टन पिकअप पर पहुँचा',
    arrived: 'कैप्टन पिकअप पर पहुँचा',
    liveTracking: 'लाइव ट्रैकिंग',
    rideStarted: 'यात्रा शुरू हुई',
    started: 'यात्रा शुरू हुई',
    rideCompleted: 'यात्रा पूर्ण हुई',
    completed: 'यात्रा पूर्ण हुई',
    cancelled: 'सवारी रद्द हुई'
  },
  voice: {
    listening: 'सुन रहा है... कृपया अपना गंतव्य बोलें',
    speakDestination: 'अपना गंतव्य बोलें',
    recognized: 'गंतव्य पहचाना गया',
    tryExample: 'बोलकर देखें: "मुझे नई दिल्ली रेलवे स्टेशन जाना है"',
    manualSearchFallback: 'टाइप करके खोजें',
    cancelVoice: 'रद्द करें',
    unsupported: 'इस डिवाइस या ब्राउज़र पर वॉइस पहचान उपलब्ध नहीं है। कृपया टाइप करके खोजें।',
    micDenied: 'माइक्रोफ़ोन अनुमति अस्वीकृत है। कृपया अनुमति दें या टाइप करें।',
    noSpeech: 'कोई आवाज़ नहीं सुनाई दी। कृपया माइक दबाकर स्पष्ट बोलें।',
    networkError: 'वॉइस सेवा नेटवर्क त्रुटि। कृपया मैन्युअल खोज उपयोग करें।',
    recognisedPrefix: 'पहचाना गया:',
    confirmSpoken: 'यह स्थान खोजें',
    ttsDisabled: 'आवाज़ सहायता अभी बंद है।',
    ttsUnsupported: 'इस डिवाइस पर इस भाषा की आवाज़ उपलब्ध नहीं है।',
    homeInstructions: 'RideMesh में स्वागत है। अपनी यात्रा के लिए कहाँ जाना है चुनें, बाइक, ऑटो या कैब चुनें और सर्वोत्तम सवारी खोजें।',
    fareAnnouncement: '{{vehicle}} का अनुमानित किराया {{fare}} रुपये है।'
  },
  captain: {
    dashboardTitle: 'कैप्टन डैशबोर्ड',
    goOnline: 'ऑनलाइन',
    goOffline: 'ऑफ़लाइन',
    offline: 'ऑफ़लाइन',
    createRide: 'नई सवारी बनाएँ',
    publishRide: 'राइड प्रकाशित करें',
    createListing: 'नई सवारी लिस्ट करें',
    requests: 'राइड अनुरोध',
    incomingRequests: 'आने वाले अनुरोध',
    earnings: 'कमाई'
  },
  languageScreen: {
    title: 'अपनी भाषा चुनें',
    subtitle: 'Choose your preferred language',
    reviewNote: 'समुदाय अनुवाद',
    appliedToast: 'भाषा पूरे ऐप में लागू हो गई'
  }
};

// Concise, structured overrides merged cleanly onto English defaults for all other 8 languages
const buildPack = (overrides) => {
  const merge = (base, patch) => {
    const out = { ...base };
    for (const k of Object.keys(patch || {})) {
      if (patch[k] && typeof patch[k] === 'object' && !Array.isArray(patch[k])) {
        out[k] = merge(base[k] || {}, patch[k]);
      } else {
        out[k] = patch[k];
      }
    }
    return out;
  };
  return merge(en, overrides);
};

export const resources = {
  en: { translation: en },
  hi: { translation: hi },
  bn: {
    translation: buildPack({
      nav: { home: 'হোম', services: 'সেবা', activity: 'কার্যকলাপ', account: 'অ্যাকাউন্ট', rides: 'রাইড' },
      auth: { welcomeBack: 'স্বাগতম', login: 'লগইন', createAccount: 'অ্যাকাউন্ট তৈরি করুন', getStarted: 'শুরু করুন', chooseLanguage: 'আপনার ভাষা নির্বাচন করুন', passenger: 'যাত্রী', captain: 'ক্যাপ্টেন', logout: 'লগআউট' },
      home: {
        greetingMorning: 'সুপ্রভাত', greetingAfternoon: 'শুভ অপরাহ্ন', greetingEvening: 'শুভ সন্ধ্যা',
        subGreeting: 'আজ আপনি কোথায় যেতে চান?', currentLocation: 'বর্তমান অবস্থান', whereTo: 'কোথায় যাবেন?', schedule: 'শিডিউল', speak: 'বলুন',
        servicesTitle: 'আপনার জন্য সেবা', rideYourWayTitle: 'নিজের মতো যাত্রা করুন', commuteSmarterTitle: 'স্মার্ট যাতায়াত',
        whyTitle: 'কেন RideMesh?', howItWorksTitle: 'RideMesh কীভাবে কাজ করে', recentSavedTitle: 'সাম্প্রতিক ও সংরক্ষিত স্থান',
        services: { bike: 'বাইক', auto: 'অটো', cab: 'ক্যাব গো', cabXl: 'ক্যাব XL', smartshare: 'স্মার্টশেয়ার', reserve: 'রিজার্ভ', rideForOthers: 'অন্যের জন্য', myTrips: 'আমার ট্রিপ' },
        accessibilityBanner: { title: 'আপনার ভাষা। আপনার যাত্রা।', desc: 'আপনার পছন্দের ভাষা বেছে নিন বা কথা বলে গন্তব্য খুঁজুন।', changeLang: 'ভাষা পরিবর্তন', speakDest: 'গন্তব্য বলুন', listenHelp: 'নির্দেশনা শুনুন' }
      },
      booking: { planYourRide: 'পিকআপ ও গন্তব্য বাছুন', pickupLabel: 'পিকআপ স্থান', destinationLabel: 'গন্তব্য', destinationPlaceholder: 'কোথায় যাবেন?', chooseRide: 'যানবাহন বাছুন', findBestRide: 'সেরা রাইড খুঁজুন', confirmBooking: 'বুকিং নিশ্চিত করুন', sameLocationErr: 'পিকআপ এবং গন্তব্য এক হতে পারে না।' },
      languageScreen: { title: 'আপনার ভাষা বেছে নিন', subtitle: 'Choose your language' }
    })
  },
  ur: {
    translation: buildPack({
      nav: { home: 'ہوم', services: 'سروسز', activity: 'سرگرمی', account: 'اکاؤنٹ', rides: 'سفر' },
      auth: { welcomeBack: 'خوش آمدید', login: 'لاگ ان', createAccount: 'اکاؤنٹ بنائیں', getStarted: 'شروع کریں', chooseLanguage: 'اپنی زبان منتخب کریں', passenger: 'مسافر', captain: 'کیپٹن', logout: 'لاگ آؤٹ' },
      home: {
        greetingMorning: 'صبح بخیر', greetingAfternoon: 'آداب', greetingEvening: 'شام بخیر',
        subGreeting: 'آج آپ کہاں جانا چاہیں گے؟', currentLocation: 'موجودہ مقام', whereTo: 'کہاں جانا ہے؟', schedule: 'شیڈول', speak: 'آواز',
        servicesTitle: 'آپ کے لیے سروسز', rideYourWayTitle: 'اپنے انداز میں سفر کریں', commuteSmarterTitle: 'سمجھدار سفر',
        whyTitle: 'RideMesh کیوں؟', howItWorksTitle: 'RideMesh کیسے کام کرتا ہے', recentSavedTitle: 'حالیہ اور محفوظ مقامات',
        services: { bike: 'بائیک', auto: 'آٹو', cab: 'کیب گو', cabXl: 'کیب XL', smartshare: 'سمارٹ شیئر', reserve: 'ریزرو', rideForOthers: 'دوسروں کے لیے', myTrips: 'میرے سفر' },
        accessibilityBanner: { title: 'آپ کی زبان۔ آپ کا سفر۔', desc: 'اپنی پسندیدہ زبان منتخب کریں یا بول کر منزل تلاش کریں۔', changeLang: 'زبان تبدیل کریں', speakDest: 'منزل بولیں', listenHelp: 'ہدایات سنیں' }
      },
      booking: { planYourRide: 'پک اپ اور منزل منتخب کریں', pickupLabel: 'پک اپ مقام', destinationLabel: 'منزل', destinationPlaceholder: 'کہاں جانا ہے؟', chooseRide: 'سواری منتخب کریں', findBestRide: 'بہترین رائیڈ تلاش کریں', confirmBooking: 'بکنگ کی تصدیق کریں', sameLocationErr: 'پک اپ اور منزل ایک نہیں ہو سکتے۔' },
      languageScreen: { title: 'اپنی زبان منتخب کریں', subtitle: 'Choose your language' }
    })
  },
  ta: {
    translation: buildPack({
      nav: { home: 'முகப்பு', services: 'சேவைகள்', activity: 'செயல்பாடு', account: 'கணக்கு', rides: 'பயணங்கள்' },
      auth: { welcomeBack: 'மீண்டும் வருக', login: 'உள்நுழைக', createAccount: 'கணக்கு உருவாக்க', getStarted: 'தொடங்கவும்', chooseLanguage: 'உங்கள் மொழியைத் தேர்ந்தெடுக்கவும்', passenger: 'பயணி', captain: 'கேப்டன்', logout: 'வெளியேறு' },
      home: {
        greetingMorning: 'காலை வணக்கம்', greetingAfternoon: 'மதிய வணக்கம்', greetingEvening: 'மாலை வணக்கம்',
        subGreeting: 'இன்று நீங்கள் எங்கே செல்ல விரும்புகிறீர்கள்?', currentLocation: 'தற்போதைய இடம்', whereTo: 'எங்கே செல்ல வேண்டும்?', schedule: 'திட்டமிடு', speak: 'பேசு',
        servicesTitle: 'உங்களுக்கான சேவைகள்', rideYourWayTitle: 'உங்கள் விருப்பப் பயணம்', commuteSmarterTitle: 'ஸ்மார்ட் பயணம்',
        whyTitle: 'ஏன் RideMesh?', howItWorksTitle: 'RideMesh எப்படி இயங்குகிறது', recentSavedTitle: 'சமீபத்திய & சேமித்த இடங்கள்',
        services: { bike: 'பைக்', auto: 'ஆட்டோ', cab: 'கேப் கோ', cabXl: 'கேப் XL', smartshare: 'ஸ்மார்ட்ஷேர்', reserve: 'முன்பதிவு', rideForOthers: 'மற்றவர்களுக்கு', myTrips: 'என் பயணங்கள்' },
        accessibilityBanner: { title: 'உங்கள் மொழி. உங்கள் பயணம்.', desc: 'உங்கள் விருப்ப மொழியைத் தேர்வுசெய்யவும் அல்லது குரல் மூலம் தேடவும்.', changeLang: 'மொழி மாற்று', speakDest: 'இடத்தைச் சொல்லுங்கள்', listenHelp: 'வழிகாட்டுதலைக் கேளுங்கள்' }
      },
      booking: { planYourRide: 'பிக்கப் & சேருமிடம் தேர்வு', pickupLabel: 'பிக்கப் இடம்', destinationLabel: 'சேருமிடம்', destinationPlaceholder: 'எங்கே செல்ல வேண்டும்?', chooseRide: 'வாகனத்தைத் தேர்ந்தெடுக்கவும்', findBestRide: 'சிறந்த சவாரி தேடு', confirmBooking: 'முன்பதிவை உறுதிப்படுத்து', sameLocationErr: 'பிக்கப் மற்றும் சேருமிடம் ஒன்றாக இருக்க முடியாது.' },
      languageScreen: { title: 'உங்கள் மொழியைத் தேர்ந்தெடுக்கவும்', subtitle: 'Choose your language' }
    })
  },
  te: {
    translation: buildPack({
      nav: { home: 'హోమ్', services: 'సేవలు', activity: 'కార్యకలాపాలు', account: 'ఖాతా', rides: 'ప్రయాణాలు' },
      auth: { welcomeBack: 'తిరిగి స్వాగతం', login: 'లాగిన్', createAccount: 'ఖాతా తెరవండి', getStarted: 'ప్రారంభించండి', chooseLanguage: 'మీ భాషను ఎంచుకోండి', passenger: 'ప్రయాణికుడు', captain: 'కెప్టెన్', logout: 'లాగ్ అవుట్' },
      home: {
        greetingMorning: 'శుభోదయం', greetingAfternoon: 'శుభ మధ్యాహ్నం', greetingEvening: 'శుభ సాయంత్రం',
        subGreeting: 'ఈరోజు మీరు ఎక్కడికి వెళ్లాలనుకుంటున్నారు?', currentLocation: 'ప్రస్తుత స్థానం', whereTo: 'ఎక్కడికి వెళ్లాలి?', schedule: 'షెడ్యూల్', speak: 'మాట్లాడండి',
        servicesTitle: 'మీ కోసం సేవలు', rideYourWayTitle: 'మీ మార్గంలో ప్రయాణించండి', commuteSmarterTitle: 'స్మార్ట్ ప్రయాణం',
        whyTitle: 'RideMesh ఎందుకు?', howItWorksTitle: 'RideMesh ఎలా పనిచేస్తుంది', recentSavedTitle: 'ఇటీవలి & సేవ్ చేసిన ప్రదేశాలు',
        services: { bike: 'బైక్', auto: 'ఆటో', cab: 'క్యాబ్ గో', cabXl: 'క్యాబ్ XL', smartshare: 'స్మార్ట్‌షేర్', reserve: 'రిజర్వ్', rideForOthers: 'ఇతరుల కోసం', myTrips: 'నా ప్రయాణాలు' },
        accessibilityBanner: { title: 'మీ భాష. మీ ప్రయాణం.', desc: 'మీకు నచ్చిన భాషను ఎంచుకోండి లేదా వాయిస్ ద్వారా వెతకండి.', changeLang: 'భాష మార్చండి', speakDest: 'గమ్యం చెప్పండి', listenHelp: 'సూచనలు వినండి' }
      },
      booking: { planYourRide: 'పికప్ & గమ్యాన్ని ఎంచుకోండి', pickupLabel: 'పికప్ స్థానం', destinationLabel: 'గమ్యం', destinationPlaceholder: 'ఎక్కడికి వెళ్లాలి?', chooseRide: 'వాహనాన్ని ఎంచుకోండి', findBestRide: 'ఉత్తమ రైడ్ కనుగొనండి', confirmBooking: 'బుకింగ్ నిర్ధారించండి', sameLocationErr: 'పికప్ మరియు గమ్యం ఒకేలా ఉండకూడదు.' },
      languageScreen: { title: 'మీ భాషను ఎంచుకోండి', subtitle: 'Choose your language' }
    })
  },
  mr: {
    translation: buildPack({
      nav: { home: 'होम', services: 'सेवा', activity: 'उपक्रम', account: 'खाते', rides: 'प्रवास' },
      auth: { welcomeBack: 'पुन्हा स्वागत आहे', login: 'लॉगिन', createAccount: 'नवीन खाते तयार करा', getStarted: 'सुरू करा', chooseLanguage: 'तुमची भाषा निवडा', passenger: 'प्रवासी', captain: 'कॅप्टन', logout: 'लॉगआउट' },
      home: {
        greetingMorning: 'सुप्रभात', greetingAfternoon: 'शुभ दुपार', greetingEvening: 'शुभ संध्या',
        subGreeting: 'आज तुम्हाला कुठे जायचे आहे?', currentLocation: 'सध्याचे ठिकाण', whereTo: 'कुठे जायचे आहे?', schedule: 'शेड्यूल', speak: 'बोला',
        servicesTitle: 'तुमच्यासाठी सेवा', rideYourWayTitle: 'तुमच्या पद्धतीने प्रवास करा', commuteSmarterTitle: 'स्मार्ट प्रवास',
        whyTitle: 'RideMesh का?', howItWorksTitle: 'RideMesh कसे काम करते', recentSavedTitle: 'अलीकडील व जतन केलेली ठिकाणे',
        services: { bike: 'बाईक', auto: 'ऑटो', cab: 'कॅब गो', cabXl: 'कॅब XL', smartshare: 'स्मार्टशेअर', reserve: 'रिझर्व्ह', rideForOthers: 'इतरांसाठी', myTrips: 'माझे प्रवास' },
        accessibilityBanner: { title: 'तुमची भाषा. तुमचा प्रवास.', desc: 'तुमची आवडती भाषा निवडा किंवा बोलून ठिकाण शोधा.', changeLang: 'भाषा बदला', speakDest: 'ठिकाण बोला', listenHelp: 'सूचना ऐका' }
      },
      booking: { planYourRide: 'पिकअप आणि गंतव्य निवडा', pickupLabel: 'पिकअप ठिकाण', destinationLabel: 'गंतव्य', destinationPlaceholder: 'कुठे जायचे आहे?', chooseRide: 'वाहन निवडा', findBestRide: 'सर्वोत्तम राइड शोधा', confirmBooking: 'बुकिंग निश्चित करा', sameLocationErr: 'पिकअप आणि गंतव्य एकच असू शकत नाहीत.' },
      languageScreen: { title: 'तुमची भाषा निवडा', subtitle: 'Choose your language' }
    })
  },
  gu: {
    translation: buildPack({
      nav: { home: 'હોમ', services: 'સેવાઓ', activity: 'પ્રવૃત્તિ', account: 'ખાતું', rides: 'રાઇડ્સ' },
      auth: { welcomeBack: 'ફરી સ્વાગત છે', login: 'લૉગિન', createAccount: 'ખાતું બનાવો', getStarted: 'શરૂ કરો', chooseLanguage: 'તમારી ભાષા પસંદ કરો', passenger: 'મુસાફર', captain: 'કેપ્ટન', logout: 'લૉગઆઉટ' },
      home: {
        greetingMorning: 'સુપ્રભાત', greetingAfternoon: 'નમસ્તે', greetingEvening: 'શુભ સાંજ',
        subGreeting: 'આજે તમે ક્યાં જવા માંગો છો?', currentLocation: 'હાલનું સ્થાન', whereTo: 'ક્યાં જવું છે?', schedule: 'શેડ્યૂલ', speak: 'બોલો',
        servicesTitle: 'તમારા માટે સેવાઓ', rideYourWayTitle: 'તમારી રીતે મુસાફરી કરો', commuteSmarterTitle: 'સ્માર્ટ મુસાફરી',
        whyTitle: 'RideMesh કેમ?', howItWorksTitle: 'RideMesh કેવી રીતે કામ કરે છે', recentSavedTitle: 'તાજેતરના અને સાચવેલા સ્થળો',
        services: { bike: 'બાઇક', auto: 'ઑટો', cab: 'કેબ ગો', cabXl: 'કેબ XL', smartshare: 'સ્માર્ટશેર', reserve: 'રિઝર્વ', rideForOthers: 'બીજા માટે', myTrips: 'મારી મુસાફરી' },
        accessibilityBanner: { title: 'તમારી ભાષા. તમારી સવારી.', desc: 'તમારી પસંદગીની ભાષા પસંદ કરો અથવા બોલીને સ્થળ શોધો.', changeLang: 'ભાષા બદલો', speakDest: 'સ્થળ બોલો', listenHelp: 'સૂચનાઓ સાંભળો' }
      },
      booking: { planYourRide: 'પિકઅપ અને ગંતવ્ય પસંદ કરો', pickupLabel: 'પિકઅપ સ્થાન', destinationLabel: 'ગંતવ્ય', destinationPlaceholder: 'ક્યાં જવું છે?', chooseRide: 'વાહન પસંદ કરો', findBestRide: 'શ્રેષ્ઠ રાઇડ શોધો', confirmBooking: 'બુકિંગ કન્ફર્મ કરો', sameLocationErr: 'પિકઅપ અને ગંતવ્ય એક સરખા ન હોઈ શકે.' },
      languageScreen: { title: 'તમારી ભાષા પસંદ કરો', subtitle: 'Choose your language' }
    })
  },
  pa: {
    translation: buildPack({
      nav: { home: 'ਹੋਮ', services: 'ਸੇਵਾਵਾਂ', activity: 'ਗਤੀਵਿਧੀ', account: 'ਖਾਤਾ', rides: 'ਸਫ਼ਰ' },
      auth: { welcomeBack: 'ਜੀ ਆਇਆਂ ਨੂੰ', login: 'ਲੌਗਇਨ', createAccount: 'ਖਾਤਾ ਬਣਾਓ', getStarted: 'ਸ਼ੁਰੂ ਕਰੋ', chooseLanguage: 'ਆਪਣੀ ਭਾਸ਼ਾ ਚੁਣੋ', passenger: 'ਯਾਤਰੀ', captain: 'ਕੈਪਟਨ', logout: 'ਲੌਗਆਉਟ' },
      home: {
        greetingMorning: 'ਸ਼ੁਭ ਸਵੇਰ', greetingAfternoon: 'ਸਤ ਸ੍ਰੀ ਅਕਾਲ', greetingEvening: 'ਸ਼ੁਭ ਸ਼ਾਮ',
        subGreeting: 'ਅੱਜ ਤੁਸੀਂ ਕਿੱਥੇ ਜਾਣਾ ਚਾਹੁੰਦੇ ਹੋ?', currentLocation: 'ਮੌਜੂਦਾ ਟਿਕਾਣਾ', whereTo: 'ਕਿੱਥੇ ਜਾਣਾ ਹੈ?', schedule: 'ਸ਼ਡਿਊਲ', speak: 'ਬੋਲੋ',
        servicesTitle: 'ਤੁਹਾਡੇ ਲਈ ਸੇਵਾਵਾਂ', rideYourWayTitle: 'ਆਪਣੇ ਤਰੀਕੇ ਨਾਲ ਸਫ਼ਰ ਕਰੋ', commuteSmarterTitle: 'ਸਮਾਰਟ ਸਫ਼ਰ',
        whyTitle: 'RideMesh ਕਿਉਂ?', howItWorksTitle: 'RideMesh ਕਿਵੇਂ ਕੰਮ ਕਰਦਾ ਹੈ', recentSavedTitle: 'ਹਾਲੀਆ ਅਤੇ ਸੰਭਾਲੇ ਟਿਕਾਣੇ',
        services: { bike: 'ਬਾਈਕ', auto: 'ਆਟੋ', cab: 'ਕੈਬ ਗੋ', cabXl: 'ਕੈਬ XL', smartshare: 'ਸਮਾਰਟਸ਼ੇਅਰ', reserve: 'ਰਿਜ਼ਰਵ', rideForOthers: 'ਹੋਰਾਂ ਲਈ', myTrips: 'ਮੇਰੇ ਸਫ਼ਰ' },
        accessibilityBanner: { title: 'ਤੁਹਾਡੀ ਭਾਸ਼ਾ। ਤੁਹਾਡਾ ਸਫ਼ਰ।', desc: 'ਆਪਣੀ ਮਨਪਸੰਦ ਭਾਸ਼ਾ ਚੁਣੋ ਜਾਂ ਬੋਲ ਕੇ ਟਿਕਾਣਾ ਲੱਭੋ।', changeLang: 'ਭਾਸ਼ਾ ਬਦਲੋ', speakDest: 'ਟਿਕਾਣਾ ਬੋਲੋ', listenHelp: 'ਹਦਾਇਤਾਂ ਸੁਣੋ' }
      },
      booking: { planYourRide: 'ਪਿਕਅਪ ਅਤੇ ਮੰਜ਼ਿਲ ਚੁਣੋ', pickupLabel: 'ਪਿਕਅਪ ਟਿਕਾਣਾ', destinationLabel: 'ਮੰਜ਼ਿਲ', destinationPlaceholder: 'ਕਿੱਥੇ ਜਾਣਾ ਹੈ?', chooseRide: 'ਵਾਹਨ ਚੁਣੋ', findBestRide: 'ਵਧੀਆ ਰਾਈਡ ਲੱਭੋ', confirmBooking: 'ਬੁਕਿੰਗ ਪੱਕੀ ਕਰੋ', sameLocationErr: 'ਪਿਕਅਪ ਅਤੇ ਮੰਜ਼ਿਲ ਇੱਕੋ ਨਹੀਂ ਹੋ ਸਕਦੇ।' },
      languageScreen: { title: 'ਆਪਣੀ ਭਾਸ਼ਾ ਚੁਣੋ', subtitle: 'Choose your language' }
    })
  },
  bho: {
    translation: buildPack({
      nav: { home: 'होम', services: 'सेवा', activity: 'गतिविधि', account: 'खाता', rides: 'सवारी' },
      auth: { welcomeBack: 'फेर से स्वागत बा', login: 'लॉगिन', createAccount: 'नया खाता बनाईं', getStarted: 'शुरू करीं', chooseLanguage: 'आपना भाषा चुनीं', passenger: 'यात्री', captain: 'कैप्टन', logout: 'लॉगआउट' },
      home: {
        greetingMorning: 'सुप्रभात', greetingAfternoon: 'नमस्कार', greetingEvening: 'शुभ संध्या',
        subGreeting: 'आज रउआ कहाँ जाए के बा?', currentLocation: 'अभी के जगह', whereTo: 'कहाँ जाए के बा?', schedule: 'समय तय करीं', speak: 'बोलीं',
        servicesTitle: 'रउआ खातिर सेवा', rideYourWayTitle: 'आपने हिसाब से सफ़र करीं', commuteSmarterTitle: 'समझदार सफ़र',
        whyTitle: 'RideMesh काहे?', howItWorksTitle: 'RideMesh कइसे काम करेला', recentSavedTitle: 'हाल के अउरी सहेजल जगह',
        services: { bike: 'बाइक', auto: 'ऑटो', cab: 'कैब गो', cabXl: 'कैब XL', smartshare: 'स्मार्टशेयर', reserve: 'रिज़र्व', rideForOthers: 'दोसरा खातिर', myTrips: 'हमर सफ़र' },
        accessibilityBanner: { title: 'रउआ के भाषा। रउआ के सवारी।', desc: 'आपना मनपसंद भाषा चुनीं भा बोल के जगह खोजीं।', changeLang: 'भाषा बदलीं', speakDest: 'बोल के खोजीं', listenHelp: 'निर्देश सुनीं' }
      },
      booking: { planYourRide: 'पिकअप अउरी जाए के जगह चुनीं', pickupLabel: 'पिकअप जगह', destinationLabel: 'जाए के जगह', destinationPlaceholder: 'कहाँ जाए के बा?', chooseRide: 'गाड़ी चुनीं', findBestRide: 'सबसे बढ़िया सवारी खोजीं', confirmBooking: 'बुकिंग पक्का करीं', sameLocationErr: 'पिकअप अउरी जाए के जगह एक ना हो सके।' },
      languageScreen: { title: 'आपना भाषा चुनीं', subtitle: 'Choose your language' }
    })
  }
};
